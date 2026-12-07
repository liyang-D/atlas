from copy import deepcopy
from pathlib import Path
import tempfile
import unittest
import uuid
from unittest.mock import patch

from core.store import Conflict, Store, ValidationError


def task(title="一件事", **fields):
    return {"domains": ["日常"], "id": str(uuid.uuid4()), "title": title, **fields}


def diary(**fields):
    return {"domains": ["日常"], "id": str(uuid.uuid4()), "date": "2026-11-29", "text": "实际做过的事情", **fields}


def document(items, entity="collection"):
    return {"schema": "atlas-import/v1", "entity": entity, "items": items}


class ImportTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.store = Store(self.root)

    def test_preview_normalises_defaults_without_side_effects(self):
        payload = document([task(progress={"current": 3, "total": 8, "unit": "episode"},
                                 tags=[" 历史 ", "历史", "改编"])])
        original = deepcopy(payload)
        result = self.store.preview_import(payload)
        self.assertTrue(result["canImport"])
        self.assertEqual(result["counts"], {"new": 1, "duplicate": 0, "error": 0})
        row = result["items"][0]
        self.assertEqual(row["item"]["progress"], {"current": 3, "total": 8, "unit": "episode", "label": None})
        self.assertEqual(row["item"]["tags"], ["历史", "改编"])
        self.assertNotIn("created_at", row["item"])
        self.assertNotIn("updated_at", row["item"])
        self.assertEqual(payload, original)
        self.assertFalse((self.root / "data").exists())

    def test_atomic_batch_uses_one_replacement_and_one_backup(self):
        first = self.store.add("collection", {"domains": ["日常"], "title": "原记录"}, self.store.snapshot()["revision"])
        before = self.store.path.read_bytes()
        payload = document([task("甲"), task("乙")])
        with patch("core.store.os.replace", wraps=__import__("os").replace) as replace:
            saved = self.store.import_batch(payload, first["revision"])
        self.assertEqual(replace.call_count, 1)
        self.assertEqual(saved["counts"], {"imported": 2, "skipped": 0})
        self.assertEqual(len(self.store.list("collection")["items"]), 3)
        backups = list((self.root / "data/backups").glob("*.json"))
        self.assertEqual(len(backups), 1)
        self.assertEqual(backups[0].read_bytes(), before)

    def test_bad_rows_reported_together_and_entire_batch_rejected(self):
        payload = document([task("合法"), {"title": "没有ID"}, task(status="made_up")])
        preview = self.store.preview_import(payload)
        self.assertFalse(preview["canImport"])
        self.assertEqual(preview["counts"]["error"], 2)
        self.assertTrue(preview["items"][1]["errors"])
        self.assertTrue(preview["items"][2]["errors"])
        with self.assertRaisesRegex(ValidationError, "第 2 条"):
            self.store.import_batch(payload, preview["revision"])
        self.assertFalse((self.root / "data").exists())

    def test_invalid_batch_does_not_touch_existing_file(self):
        added = self.store.add("journal", diary(), self.store.snapshot()["revision"])
        original = self.store.path.read_bytes()
        bad = document([task(), task(progress={"current": -2})])
        with self.assertRaises(ValidationError):
            self.store.import_batch(bad, added["revision"])
        self.assertEqual(self.store.path.read_bytes(), original)
        self.assertFalse((self.root / "data/backups").exists())

    def test_reimport_same_ids_skips_and_never_rewrites_or_overrides(self):
        payload = document([task("原内容")])
        first = self.store.import_batch(payload, self.store.snapshot()["revision"])
        original = self.store.path.read_bytes()
        payload["items"][0]["title"] = "不能覆盖原内容"
        preview = self.store.preview_import(payload)
        self.assertEqual(preview["counts"]["duplicate"], 1)
        self.assertFalse(preview["canImport"])
        with patch("core.store.os.replace") as replace:
            repeated = self.store.import_batch(payload, first["revision"])
        replace.assert_not_called()
        self.assertEqual(repeated["counts"], {"imported": 0, "skipped": 1})
        self.assertEqual(repeated["revision"], first["revision"])
        self.assertEqual(self.store.path.read_bytes(), original)
        self.assertFalse((self.root / "data/backups").exists())

    def test_mixed_new_and_existing_ids_and_cross_entity_duplicates(self):
        existing = task()
        added = self.store.add("collection", existing, self.store.snapshot()["revision"])
        payload = document([diary(id=existing["id"]), diary(title="新日记")], "journal")
        preview = self.store.preview_import(payload)
        self.assertEqual(preview["counts"], {"new": 1, "duplicate": 1, "error": 0})
        result = self.store.import_batch(payload, added["revision"])
        self.assertEqual(result["skipped"], [{"index": 1, "id": existing["id"]}])
        self.assertEqual(len(self.store.list("collection")["items"]), 1)
        self.assertEqual(len(self.store.list("journal")["items"]), 1)

    def test_batch_duplicate_ids_mark_every_occurrence_as_error(self):
        item = task()
        duplicate = {**item, "id": item["id"].upper()}
        payload = document([item, task(), duplicate])
        preview = self.store.preview_import(payload)
        self.assertEqual([row["status"] for row in preview["items"]], ["error", "new", "error"])
        with self.assertRaises(ValidationError):
            self.store.import_batch(payload, preview["revision"])
        self.assertFalse(self.store.path.exists())

    def test_stale_revision_fails_without_partial_write(self):
        payload = document([task()])
        preview = self.store.preview_import(payload)
        first = self.store.add("collection", {"domains": ["日常"], "title": "别处新增"}, preview["revision"])
        before = self.store.path.read_bytes()
        with self.assertRaises(Conflict):
            self.store.import_batch(payload, preview["revision"])
        self.assertEqual(self.store.path.read_bytes(), before)
        self.assertEqual(self.store.snapshot()["revision"], first["revision"])

    def test_top_level_and_page_entity_validation(self):
        good = document([task()])
        invalid = [None, [], {}, {**good, "schema": "atlas/v1"},
                   {**good, "extra": True}, {**good, "entity": "source"},
                   {**good, "items": []}, {**good, "items": {}},
                   {**good, "items": [task() for _ in range(501)]}]
        for payload in invalid:
            with self.subTest(payload_type=type(payload).__name__):
                with self.assertRaises(ValidationError):
                    self.store.preview_import(payload)
        with self.assertRaisesRegex(ValidationError, "当前页面"):
            self.store.preview_import(good, entity="journal")
        with self.assertRaises(ValidationError):
            self.store.import_batch(good, self.store.snapshot()["revision"], entity="sources")
        self.assertFalse((self.root / "data").exists())

    def test_byte_limit_and_non_json_inputs_rejected(self):
        with self.assertRaisesRegex(ValidationError, "1000000"):
            self.store.preview_import(document([task(notes="中" * 334000)]))
        with self.assertRaises(ValidationError):
            self.store.preview_import(document([task(notes={"not_json"})]))
        with self.assertRaises(ValidationError):
            self.store.preview_import(document([diary(durationMinutes=float("nan"))], "journal"))
        self.assertFalse((self.root / "data").exists())

    def test_rejects_system_unknown_and_external_only_fields(self):
        bad = [task(created_at="2026-11-29T00:00:00Z"), task(updated_at="2026-11-29T00:00:00Z"),
               task(readonly=True), task(unrecognised="x"), task(id="external:external"),
               {"id": str(uuid.uuid4())}, "not an object"]
        preview = self.store.preview_import(document(bad))
        self.assertEqual(preview["counts"]["error"], len(bad))
        with self.assertRaises(ValidationError):
            self.store.import_batch(document(bad), preview["revision"])
        self.assertFalse(self.store.path.exists())

    def test_journal_dates_durations_and_links_share_existing_validation(self):
        zero, unknown = diary(durationMinutes=0), diary(durationMinutes=None)
        zero["links"] = [{"label": "笔记", "uri": str(self.root / "note.md"), "relation": "reference"}]
        payload = document([zero, unknown], "journal")
        preview = self.store.preview_import(payload)
        result = self.store.import_batch({"schema": "atlas-import/v1", "entity": "journal",
                                          "items": [row["item"] for row in preview["items"]]}, preview["revision"])
        self.assertEqual([item["durationMinutes"] for item in result["imported"]], [0, None])
        self.assertEqual([item["date"] for item in result["imported"]], ["2026-11-29"] * 2)
        self.assertIn("created_at", result["imported"][0])
        invalid = document([diary(date="2026-02-30"), diary(durationMinutes=True), diary(durationMinutes="5")], "journal")
        self.assertEqual(self.store.preview_import(invalid)["counts"]["error"], 3)

    def test_save_failure_keeps_original_and_cleans_temporary(self):
        first = self.store.add("collection", {"domains": ["日常"], "title": "原记录"}, self.store.snapshot()["revision"])
        before = self.store.path.read_bytes()
        with patch("core.store.os.replace", side_effect=OSError("test failure")):
            with self.assertRaises(OSError):
                self.store.import_batch(document([task()]), first["revision"])
        self.assertEqual(self.store.path.read_bytes(), before)
        self.assertEqual(list((self.root / "data").glob(".atlas-*.tmp")), [])


if __name__ == "__main__":
    unittest.main()
