"""Independent note-store checks. Every data/CLI operation is temporary."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import os
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import uuid

from core.notes import MAX_CONTENT, NotesStore, markdown_item
from core.store import Conflict, NotFound, ValidationError, digest


class NotesTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        self.store = NotesStore(self.root, data_dir=self.root / "private")
        self.empty = digest(b"")

    def add(self, **values):
        return self.store.add({"domains": ["日常"], "title": "小想法", "content": "一段 **Markdown**", "tags": ["文学"], **values}, self.store.list()["revision"])

    def test_read_does_not_initialize_any_data_and_honours_data_dir(self):
        self.assertEqual(self.store.list(), {"items": [], "revision": self.empty})
        with self.assertRaises(NotFound):
            self.store.get(str(uuid.uuid4()))
        self.assertFalse(self.store.data_dir.exists())
        with patch.dict(os.environ, {"ATLAS_DATA_DIR": str(self.root / "env")}):
            self.assertEqual(NotesStore(self.root).data_dir, self.root / "env")
            self.assertEqual(NotesStore(self.root, self.root / "explicit").data_dir, self.root / "explicit")

    def test_crud_revision_noop_timestamp_and_backup(self):
        first = self.add()
        item = first["item"]
        self.assertEqual(set(item), {"id", "title", "content", "domains", "tags", "updated_at"})
        self.assertTrue(item["updated_at"].endswith("Z"))
        unchanged = self.store.update(item["id"], {"title": " 小想法 "}, first["revision"])
        self.assertEqual(unchanged, first)
        self.assertFalse((self.store.data_dir / "backups").exists())
        changed = self.store.update(item["id"], {"content": "# 新内容\n\n再思考", "tags": ["文学", "文学", "随笔"]}, first["revision"])
        self.assertNotEqual(changed["revision"], first["revision"])
        self.assertEqual(changed["item"]["tags"], ["文学", "随笔"])
        backups = list((self.store.data_dir / "backups/notes").glob("*.json"))
        self.assertEqual(len(backups), 1)
        self.assertEqual(json.loads(backups[0].read_text(encoding="utf-8"))["items"][0], item)
        with self.assertRaises(Conflict):
            self.store.update(item["id"], {"title": "过时版本"}, first["revision"])
        with self.assertRaises(Conflict):
            self.store.delete(item["id"], first["revision"])
        deleted = self.store.delete(item["id"], changed["revision"])
        self.assertEqual(deleted["deleted"], item["id"])
        self.assertEqual(self.store.list()["items"], [])
        self.assertEqual(len(list((self.store.data_dir / "backups/notes").glob("*.json"))), 2)

    def test_blank_title_body_rules_validation_and_no_unknown_relationships(self):
        self.assertEqual(self.add(title="", content="只有正文")["item"]["title"], "")
        self.assertEqual(self.add(title="只有标题", content="")["item"]["content"], "")
        for item in [
            {"title": "", "content": " \n "},
            {"title": True},
            {"title": "x", "content": "\ud800"},
            {"title": "x", "content": "x" * (MAX_CONTENT + 1)},
            {"title": "x", "tags": ["bad\nsplit"]},
            {"title": "x", "collectionId": str(uuid.uuid4())},
            {"title": "x", "date": "2026-12-02"},
            {"title": "x", "updated_at": "2000-01-01T00:00:00Z"},
        ]:
            before = self.store.path.read_bytes()
            with self.assertRaises(ValidationError):
                self.store.add(item, self.store.list()["revision"])
            self.assertEqual(self.store.path.read_bytes(), before)
        result = self.add()
        for changes in [{"id": str(uuid.uuid4())}, {"updated_at": "2000-01-01T00:00:00Z"}, {"activity": {}}, {"tags": None}]:
            with self.assertRaises(ValidationError):
                self.store.update(result["item"]["id"], changes, result["revision"])

    def test_isolated_from_all_existing_atlas_records(self):
        self.store.data_dir.mkdir()
        others = {"atlas.json": b'{"sentinel":"journal-and-collection"}', "reviews.json": b'{"sentinel":"review"}', "exports.json": b'{"sentinel":"sources"}'}
        for name, raw in others.items():
            (self.store.data_dir / name).write_bytes(raw)
        self.add()
        for name, raw in others.items():
            self.assertEqual((self.store.data_dir / name).read_bytes(), raw)

    def test_search_all_tags_and_edited_time_sorting(self):
        with patch("core.notes.now", return_value="2026-12-01T10:00:00.000000Z"):
            a = self.add(title="灵感", content="A QUIET thought", tags=["文学", "随笔"])["item"]
        with patch("core.notes.now", return_value="2026-12-02T10:00:00.000000Z"):
            b = self.add(title="另外", content="B", tags=["文学"])["item"]
        self.assertEqual([item["id"] for item in self.store.list()["items"]], [b["id"], a["id"]])
        self.assertEqual([item["id"] for item in self.store.list(order="asc")["items"]], [a["id"], b["id"]])
        self.assertEqual([item["id"] for item in self.store.list(q="quiet")["items"]], [a["id"]])
        self.assertEqual([item["id"] for item in self.store.list(tags=["文学", "随笔"])["items"]], [a["id"]])
        self.assertEqual(len(self.store.list(q="文学")["items"]), 2)
        with self.assertRaises(ValidationError):
            self.store.list(order="random")
        returned = self.store.get(a["id"])
        returned["item"]["content"] = "not saved"
        self.assertEqual(self.store.get(a["id"])["item"]["content"], "A QUIET thought")

    def test_concurrent_writers_have_one_winner_and_no_lost_update(self):
        first = self.add()
        identifier, revision = first["item"]["id"], first["revision"]
        def change(value):
            try:
                return self.store.update(identifier, {"content": value}, revision)["item"]["content"]
            except Conflict:
                return "conflict"
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(change, ["writer one", "writer two"]))
        self.assertEqual(results.count("conflict"), 1)
        self.assertIn(self.store.get(identifier)["item"]["content"], ["writer one", "writer two"])

    def test_markdown_import_preserves_body_unknown_metadata_and_roundtrip(self):
        identifier = str(uuid.uuid4())
        raw = "---\ntitle: 思考标题\ntags: [文学, 随笔]\nid: " + identifier + "\ncustom: keep me\n---\n# Body heading\n\nText <script>alert(1)</script>\n"
        before = self.store.list()["revision"]
        imported = self.store.import_markdown([{"name": "upload.md", "text": raw}], before, domains=["日常"])
        item = imported["items"][0]
        self.assertEqual(item["id"], identifier)
        self.assertEqual(item["title"], "思考标题")
        self.assertEqual(item["tags"], ["文学", "随笔"])
        self.assertIn("custom: keep me", item["content"])
        self.assertTrue(item["content"].endswith("# Body heading\n\nText <script>alert(1)</script>\n"))
        self.assertNotIn("id: " + identifier, item["content"])
        exported = self.store.export_markdown(identifier)
        parsed = markdown_item({"name": "roundtrip.md", "text": exported["markdown"]}, default_domains=["日常"])
        self.assertEqual(parsed, {field: item[field] for field in ["id", "title", "content", "domains", "tags"]})
        repeated = self.store.import_markdown([{"name": "roundtrip.md", "text": exported["markdown"]}], exported["revision"], domains=["日常"])
        self.assertEqual(repeated["imported"], 0)
        self.assertEqual(repeated["revision"], exported["revision"])

    def test_markdown_date_typed_frontmatter_never_spoofs_edit_time(self):
        raw = "---\nupdated_at: 2000-01-01T00:00:00Z\ntags: [文学]\n---\n# New idea"
        with patch("core.notes.now", return_value="2026-12-02T10:00:00.000000Z"):
            result = self.store.import_markdown([{"name": "idea.md", "text": raw}], self.empty, domains=["日常"])
        self.assertEqual(result["items"][0]["updated_at"], "2026-12-02T10:00:00.000000Z")
        self.assertEqual(result["items"][0]["content"], "# New idea")

    def test_full_size_content_exports_and_reimports_with_metadata_overhead(self):
        item = self.add(content="x" * MAX_CONTENT)["item"]
        exported = self.store.export_markdown(item["id"])["markdown"]
        self.assertGreater(len(exported), MAX_CONTENT)
        imported = self.store.import_markdown([{"name": "roundtrip.md", "text": exported}], self.store.list()["revision"], domains=["日常"])
        self.assertEqual(imported["imported"], 0)
        parsed = markdown_item({"name": "roundtrip.md", "text": exported}, default_domains=["日常"])
        self.assertEqual(parsed["content"], item["content"])
        # Escaped metadata can exceed 32K characters while the body is valid.
        heavy = self.add(title="T" * 500, content="z" * MAX_CONTENT,
                         tags=[str(i) + "\x01" * 195 for i in range(100)])["item"]
        raw = self.store.export_markdown(heavy["id"])["markdown"]
        parsed = markdown_item({"name": "metadata.md", "text": raw}, default_domains=["日常"])
        self.assertEqual(parsed["content"], heavy["content"])
        self.assertEqual(parsed["tags"], heavy["tags"])
        with self.assertRaises(ValidationError):
            markdown_item({"name": "oversized-body.md", "text": "---\ntitle: valid\n---\n" + "x" * (MAX_CONTENT + 1)}, default_domains=["日常"])
        with self.assertRaises(ValidationError):
            markdown_item({"name": "oversized-source.md", "text": "x" * 200_001}, default_domains=["日常"])

    def test_false_zero_and_empty_list_frontmatter_are_rejected_atomically(self):
        before = self.store.list()["revision"]
        for value in ["false", "0", "[]"]:
            with self.assertRaises(ValidationError):
                self.store.import_markdown([
                    {"name": "valid.md", "text": "# Valid"},
                    {"name": "invalid.md", "text": "---\n" + value + "\n---\nA body"},
                ], before, domains=["日常"])
            self.assertFalse(self.store.path.exists())
        # An explicitly empty YAML document is still a normal empty mapping.
        value = markdown_item({"name": "empty-header.md", "text": "---\n---\n# Body"}, default_domains=["日常"])
        self.assertEqual(value["content"], "# Body")

    def test_import_title_fallback_duplicate_skip_and_atomic_validation(self):
        files = [{"name": "filename.md", "text": "# Chosen heading\n\nBody"}, {"name": "Second.txt", "text": "No heading"}]
        imported = self.store.import_markdown(files, self.empty, domains=["日常"])
        self.assertEqual([item["title"] for item in imported["items"]], ["Chosen heading", "Second"])
        repeated = self.store.import_markdown(files, imported["revision"], domains=["日常"])
        self.assertEqual(repeated["imported"], 0)
        self.assertEqual(repeated["revision"], imported["revision"])
        self.assertEqual([item["id"] for item in repeated["skipped"]], [item["id"] for item in imported["items"]])
        before = self.store.path.read_bytes()
        for invalid in [
            [{"name": "good.md", "text": "good"}, {"name": "bad.md", "text": "---\ntitle: [\n---\ntext"}],
            [{"name": "bad.exe", "text": "text"}],
            [{"name": "a.md", "text": "---\nx: &a wow\ny: *a\n---\ntext"}],
            [{"name": "a.md", "text": "---\ntitle: one\ntitle: two\n---\ntext"}],
            [{"name": "a.md", "text": "x", "path": "/etc/passwd"}],
        ]:
            with self.assertRaises(ValidationError):
                self.store.import_markdown(invalid, imported["revision"], domains=["日常"])
            self.assertEqual(self.store.path.read_bytes(), before)
        identity = str(uuid.uuid4())
        duplicate_ids = [{"name": name + ".md", "text": "---\nid: " + identity + "\n---\n" + name} for name in ["a", "b"]]
        with self.assertRaises(ValidationError):
            self.store.import_markdown(duplicate_ids, imported["revision"], domains=["日常"])

    def test_import_limits_are_atomic_before_any_data_creation(self):
        for files in [
            [{"name": "a.md", "text": "one"}] * 51,
            [{"name": str(i) + ".md", "text": "x" * 100_000} for i in range(11)],
            [{"name": "good.md", "text": "good"}, {"name": "bad.md", "text": True}],
        ]:
            with self.assertRaises(ValidationError):
                self.store.import_markdown(files, self.empty, domains=["日常"])
            self.assertFalse(self.store.data_dir.exists())

    def test_corrupt_file_and_symlink_are_preserved(self):
        self.store.data_dir.mkdir()
        for raw in [b"not json", b'{"schema":"wrong","items":[]}', b'{"schema":"atlas-notes/v1","items":[{}]}']:
            self.store.path.write_bytes(raw)
            with self.assertRaises(ValidationError):
                self.store.list()
            self.assertEqual(self.store.path.read_bytes(), raw)
        target = self.root / "elsewhere"
        target.write_text("private", encoding="utf-8")
        self.store.path.unlink()
        try:
            self.store.path.symlink_to(target)
        except OSError as exc:
            if getattr(exc, 'winerror', None) == 1314: self.skipTest('Windows account lacks symlink creation privilege')
            raise
        with self.assertRaises(ValidationError):
            self.store.list()
        self.assertEqual(target.read_text(encoding="utf-8"), "private")

    def test_uuid_collision_and_wrong_revision_do_not_replace(self):
        first = self.add()
        with self.assertRaises(Conflict):
            self.store.add({"domains": ["日常"], "id": first["item"]["id"], "title": "replace"}, first["revision"])
        self.assertEqual(self.store.get(first["item"]["id"])["item"], first["item"])
        with self.assertRaises(ValidationError):
            self.store.add({"domains": ["日常"], "title": "bad revision"}, "invalid")

    def test_export_literal_frontmatter_like_content_is_lossless(self):
        raw = "---\ninvalid: [\n---\nLiteral Markdown"
        item = self.add(content=raw)["item"]
        exported = self.store.export_markdown(item["id"])
        self.assertTrue(exported["markdown"].endswith(raw))

    def test_export_does_not_overwrite_literal_reserved_frontmatter_in_body(self):
        raw = "---\ntitle: Literal example\ntags: [inside-body]\n---\nA thought"
        item = self.add(title="Actual note title", content=raw)["item"]
        exported = self.store.export_markdown(item["id"])
        self.assertTrue(exported["markdown"].endswith(raw))
        parsed = markdown_item({"name": "export.md", "text": exported["markdown"]}, default_domains=["日常"])
        self.assertEqual(parsed["title"], "Actual note title")
        self.assertEqual(parsed["content"], raw)

    def test_cli_notes_crud_import_export_and_error_codes(self):
        cli = Path(__file__).resolve().parents[1] / "cli.py"
        def call(*args, input=None):
            result = subprocess.run([sys.executable, str(cli), "--data-dir", str(self.root / "cli"), *args], input=input, text=True, capture_output=True, timeout=5, encoding="utf-8")
            return result.returncode, json.loads(result.stdout)
        code, empty = call("--entity", "note", "list")
        self.assertEqual(code, 0)
        payload = json.dumps({"domains": ["日常"], "title": "CLI note", "content": "**content**", "tags": ["文学"]})
        code, added = call("--entity", "note", "add", "--revision", empty["revision"], input=payload)
        self.assertEqual(code, 0)
        identifier = added["item"]["id"]
        self.assertEqual(call("--entity", "note", "get", "--id", identifier)[1]["item"]["title"], "CLI note")
        self.assertEqual(call("--entity", "note", "list", "--tag", "文学", "--order", "asc")[1]["items"][0]["id"], identifier)
        self.assertIn("**content**", call("note-export", "--id", identifier)[1]["markdown"])
        self.assertEqual(call("--entity", "note", "delete", "--id", identifier, "--revision", empty["revision"])[0], 3)
        md = self.root / "Kept original.md"
        md.write_text("# Imported CLI\n\nraw", encoding="utf-8")
        code, imported = call("notes-import", "--file", str(md), "--domain", "general", "--revision", added["revision"])
        self.assertEqual(code, 0)
        self.assertEqual(imported["imported"], 1)
        self.assertEqual(md.read_text(encoding="utf-8"), "# Imported CLI\n\nraw")
        self.assertEqual(call("--entity", "note", "list", "--include-sources")[0], 2)
        self.assertEqual(call("--entity", "note", "import-preview", "--file", str(md))[0], 2)
        code, deleted = call("--entity", "note", "delete", "--id", identifier, "--revision", imported["revision"])
        self.assertEqual(code, 0)
        self.assertEqual(call("--entity", "note", "get", "--id", identifier)[0], 4)


if __name__ == "__main__":
    unittest.main()
