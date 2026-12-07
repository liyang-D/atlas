"""JSON storage and CLI checks, always using disposable local directories."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest import mock
import uuid

from core.store import Conflict, NotFound, Store, ValidationError, digest


PROJECT = Path(__file__).resolve().parents[1]


class StoreTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="atlas-store-tests-")
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name).resolve()
        self.store = Store(self.root, data_dir=self.root / "data")

    def revision(self):
        return self.store.snapshot()["revision"]

    def add(self, entity="collection", **payload):
        payload = payload or {"title": "测试对象"}
        if "domain" not in payload: payload.setdefault("domains", ["日常"])
        return self.store.add(entity, payload, self.revision())

    def backups(self):
        return sorted((self.store.data_dir / "backups").glob("*.json"))

    def cli(self, *arguments, input=None):
        environment = {**os.environ, "PYTHONPYCACHEPREFIX": str(self.root / "cache")}
        return subprocess.run(
            [sys.executable, str(PROJECT / "cli.py"), "--data-dir", str(self.store.data_dir), *arguments],
            input=input, capture_output=True, text=True, timeout=15, env=environment,
            encoding="utf-8",
        )

    def test_missing_read_returns_empty_without_creating_directories(self):
        self.assertEqual({"collection": [], "journal": [], "revision": digest(b"")}, self.store.snapshot())
        self.assertEqual({"items": [], "revision": digest(b"")}, self.store.list("collection"))
        with self.assertRaises(NotFound):
            self.store.get("journal", str(uuid.uuid4()))
        self.assertFalse(self.store.data_dir.exists())

    def test_explicit_data_directory_overrides_environment_and_default(self):
        with mock.patch.dict(os.environ, {"ATLAS_DATA_DIR": str(self.root / "env")}):
            self.assertEqual(self.root / "env", Store(self.root).data_dir)
            self.assertEqual(self.root / "explicit", Store(self.root, data_dir=self.root / "explicit").data_dir)
        self.assertFalse((self.root / "env").exists())

    def test_collection_defaults_do_not_guess_progress_dates_or_completion(self):
        result = self.add(title="一次探索", status="completed")
        item = result["item"]
        self.assertEqual(str(uuid.UUID(item["id"])), item["id"])
        self.assertIsNone(item["completed_at"])
        self.assertEqual({"current": None, "total": None, "unit": "custom", "label": None}, item["progress"])
        self.assertEqual("unknown", item["reviewed"])
        self.assertFalse(item["favourite"])
        self.assertEqual([], item["sourceRefs"])
        self.assertEqual(item["created_at"], item["updated_at"])
        self.assertTrue(item["created_at"].endswith("Z"))
        self.assertEqual(digest(self.store.path.read_bytes()), result["revision"])
        self.assertEqual(result, self.store.get("collection", item["id"]))
        self.assertEqual([], self.backups())

    def test_patch_merges_progress_and_preserves_unmentioned_fields(self):
        added = self.add(title="播客", kind="声音专题", tags=[" 历史 ", "历史", "Audio", "audio", ""],
                         notes="原文\n不改", progress={"total": 12, "unit": "episode"},
                         sourceRefs=["resources:abc", "resources:abc"])
        before = added["item"]
        old_bytes = self.store.path.read_bytes()
        updated = self.store.update("collection", before["id"], {
            "progress": {"current": 3}, "favourite": True,
        }, added["revision"])
        after = updated["item"]
        self.assertEqual({"current": 3, "total": 12, "unit": "episode", "label": None}, after["progress"])
        self.assertEqual(["历史", "Audio"], after["tags"])
        self.assertEqual(["resources:abc"], after["sourceRefs"])
        self.assertEqual(before["created_at"], after["created_at"])
        self.assertEqual(before["id"], after["id"])
        self.assertEqual(before["notes"], after["notes"])
        self.assertEqual("wishlist", after["status"])
        self.assertIsNone(after["completed_at"])
        self.assertEqual(old_bytes, self.backups()[0].read_bytes())

    def test_journal_requires_explicit_date_and_text_but_allows_custom_domain(self):
        for payload in ({"text": "没有日期"}, {"date": "2026-11-29"}, {"date": "2026-11-29", "text": " "}):
            with self.subTest(payload=payload), self.assertRaises(ValidationError):
                self.store.add("journal", payload, self.revision())
        added = self.add("journal", date="2026-11-29", text="这次试做的观察。", domain="烹饪", title=None)
        item = added["item"]
        self.assertEqual(["烹饪"], item["domains"])
        self.assertIsNone(item["title"])
        self.assertNotIn("status", item)
        default = self.add("journal", date="2026-11-28", text="随记")
        self.assertEqual(["general"], default["item"]["domains"])

    def test_legacy_journal_without_duration_reads_as_unknown_without_writing(self):
        added = self.add('journal', date='2026-11-30', text='旧日志')
        legacy = json.loads(self.store.path.read_bytes())
        legacy['journal'][0].pop('durationMinutes')
        original = (json.dumps(legacy, ensure_ascii=False, separators=(',', ':')) + '\n').encode()
        self.store.path.write_bytes(original)
        restarted = Store(self.root, data_dir=self.store.data_dir)
        self.assertIsNone(restarted.get('journal', added['item']['id'])['item']['durationMinutes'])
        self.assertIsNone(restarted.list('journal')['items'][0]['durationMinutes'])
        self.assertIsNone(restarted.snapshot()['journal'][0]['durationMinutes'])
        self.assertEqual(digest(original), restarted.snapshot()['revision'])
        self.assertEqual(original, self.store.path.read_bytes())
        self.assertEqual([], self.backups())
        # A different entry's write also does not migrate this untouched old record.
        self.store.add('collection', {"domains": ["日常"], 'title': '独立探索'}, digest(original))
        self.assertNotIn('durationMinutes', json.loads(self.store.path.read_bytes())['journal'][0])
        updated = self.store.update('journal', added['item']['id'], {'durationMinutes': 90}, self.revision())
        self.assertEqual(90, updated['item']['durationMinutes'])
        self.assertEqual('旧日志', updated['item']['text'])

    def test_journal_duration_accepts_unknown_zero_fractional_and_minute_values(self):
        default = self.add('journal', date='2026-11-30', text='未填时长')
        self.assertIsNone(default['item']['durationMinutes'])
        for minutes in (None, 0, 0.5, 90, 420):
            with self.subTest(minutes=minutes):
                added = self.add('journal', date='2026-11-30', text='临时用时', durationMinutes=minutes)
                self.assertEqual(minutes, added['item']['durationMinutes'])
                self.assertEqual(minutes, self.store.get('journal', added['item']['id'])['item']['durationMinutes'])
        before = self.store.path.read_bytes()
        updated = self.store.update('journal', default['item']['id'], {'durationMinutes': 90}, self.revision())
        self.assertEqual(90, updated['item']['durationMinutes'])
        self.assertEqual('2026-11-30', updated['item']['date'])
        self.assertEqual(default['item']['created_at'], updated['item']['created_at'])
        self.assertIn(before, [path.read_bytes() for path in self.backups()])
        retained = self.store.update('journal', default['item']['id'], {'text': '补充正文'}, updated['revision'])
        self.assertEqual(90, retained['item']['durationMinutes'])
        cleared = self.store.update('journal', default['item']['id'], {'durationMinutes': None}, retained['revision'])
        self.assertIsNone(cleared['item']['durationMinutes'])

    def test_invalid_journal_duration_is_rejected_without_writing(self):
        added = self.add('journal', date='2026-11-30', text='原文', durationMinutes=90)
        original = self.store.path.read_bytes()
        for value in (True, False, '90', '', -1, float('inf'), float('-inf'), float('nan'), [], {}):
            with self.subTest(value=value):
                with self.assertRaises(ValidationError):
                    self.store.update('journal', added['item']['id'], {'durationMinutes': value}, added['revision'])
                with self.assertRaises(ValidationError):
                    self.store.add('journal', {"domains": ["日常"], 'date': '2026-11-30', 'text': '无效', 'durationMinutes': value}, added['revision'])
                self.assertEqual(original, self.store.path.read_bytes())
        with self.assertRaises(ValidationError):
            self.store.add('collection', {"domains": ["日常"], 'title': '收藏无时长字段', 'durationMinutes': 90}, added['revision'])
        self.assertEqual([], self.backups())

    def test_cli_journal_duration_uses_shared_validation_and_updates(self):
        added = self.cli('--entity', 'journal', 'add', '--revision', self.revision(),
                         input=json.dumps({"domains": ["日常"], 'date': '2026-11-30', 'text': '临时日志', 'durationMinutes': 90}))
        self.assertEqual(0, added.returncode, added.stdout)
        result = json.loads(added.stdout)
        updated = self.cli('--entity', 'journal', 'update', '--id', result['item']['id'], '--revision', result['revision'],
                           input=json.dumps({'durationMinutes': 420}))
        self.assertEqual(0, updated.returncode, updated.stdout)
        current = json.loads(updated.stdout)
        self.assertEqual(420, current['item']['durationMinutes'])
        original = self.store.path.read_bytes()
        rejected = self.cli('--entity', 'journal', 'update', '--id', result['item']['id'], '--revision', current['revision'],
                            input=json.dumps({'durationMinutes': '420'}))
        self.assertEqual(2, rejected.returncode)
        self.assertEqual('validation', json.loads(rejected.stdout)['type'])
        self.assertEqual(original, self.store.path.read_bytes())

    def test_filters_are_exact_and_query_is_case_insensitive(self):
        self.add(title="Audio history", kind="播客", tags=["历史"], status="in_progress", favourite=True)
        self.add(title="Audio workshop", kind="播客现场", tags=["历史专题"], favourite=False)
        self.add(title="另一项", kind="播客", tags=["历史"], status="paused", favourite=False)
        filtered = self.store.list("collection", q="aUDIo", kind="播客", status="in_progress", tag="历史", favourite=True)
        self.assertEqual(["Audio history"], [item["title"] for item in filtered["items"]])
        self.assertEqual(2, len(self.store.list("collection", tag="历史")["items"]))
        self.assertEqual([], self.store.list("collection", kind="播")["items"])
        self.assertEqual(2, len(self.store.list("collection", favourite=False)["items"]))

    def test_links_keep_web_and_absolute_local_targets_without_reading_them(self):
        links = [
            {"label": "官方", "uri": "https://example.com/work?q=1", "relation": "reference"},
            {"label": "本地", "uri": "/nonexistent/旅行/复盘.md", "relation": "note"},
            {"label": "Windows", "uri": "C:\\nonexistent\\阅读\\note.md", "relation": "note"},
            {"label": "文件URL", "uri": "file:///nonexistent/cooking.md", "relation": "note"},
        ]
        item = self.add(title="链接", links=links)["item"]
        self.assertEqual(links, item["links"])

    def test_invalid_values_unknown_fields_and_immutable_fields_never_write(self):
        added = self.add(title="保留原始")
        original = self.store.path.read_bytes()
        item_id = added["item"]["id"]
        payloads = [
            {"titel": "拼错"}, {"id": str(uuid.uuid4())}, {"created_at": "2026-11-29T00:00:00Z"},
            {"updated_at": "2026-11-29T00:00:00Z"}, {"title": " "}, {"kind": None},
            {"status": "done"}, {"status": []}, {"favourite": 1}, {"reviewed": True},
            {"reviewed": []}, {"completed_at": "2026-02-30"}, {"completed_at": "20261129"},
            {"tags": "tag"}, {"tags": [2]}, {"sourceRefs": [None]},
            {"progress": {"current": -1}}, {"progress": {"current": True}},
            {"progress": {"total": float("inf")}}, {"progress": {"total": float("nan")}},
            {"progress": {"unit": "season"}}, {"progress": {"unit": []}},
            {"progress": {"typo": 2}}, {"progress": {"label": 3}},
            {"links": [{"label": "危险", "uri": "javascript:alert(1)", "relation": "note"}]},
            {"links": [{"label": "相对", "uri": "../outside.md", "relation": "note"}]},
            {"links": [{"label": "缺主机", "uri": "https:///no-host", "relation": "note"}]},
            {"links": [{"label": "字段拼错", "uri": "https://example.com", "rel": "note"}]},
        ]
        for changes in payloads:
            with self.subTest(changes=changes), self.assertRaises(ValidationError):
                self.store.update("collection", item_id, changes, added["revision"])
            self.assertEqual(original, self.store.path.read_bytes())
        for payload in ({"title": "测试", "typo": 1}, {"title": "测试", "created_at": "bad"}, {"title": "测试", "id": "not-a-uuid"}):
            with self.subTest(payload=payload), self.assertRaises(ValidationError):
                self.store.add("collection", payload, added["revision"])
        self.assertEqual([], self.backups())

    def test_explicit_uuid_is_accepted_but_duplicate_is_rejected_across_entities(self):
        explicit = str(uuid.uuid4())
        added = self.add(title="稳定ID", id=explicit)
        self.assertEqual(explicit, added["item"]["id"])
        original = self.store.path.read_bytes()
        for entity, payload in (("collection", {"title": "重复", "id": explicit}),
                                ("journal", {"date": "2026-11-29", "text": "重复", "id": explicit})):
            with self.subTest(entity=entity), self.assertRaises(ValidationError):
                self.store.add(entity, payload, added["revision"])
            self.assertEqual(original, self.store.path.read_bytes())

    def test_all_mutations_require_shared_current_revision(self):
        first = self.add(title="原对象")
        journal = self.add("journal", date="2026-11-29", text="跨实体更改")
        original = self.store.path.read_bytes()
        calls = [
            lambda: self.store.add("collection", {"domains": ["日常"], "title": "过期新增"}, first["revision"]),
            lambda: self.store.update("collection", first["item"]["id"], {"notes": "过期"}, first["revision"]),
            lambda: self.store.delete("collection", first["item"]["id"], first["revision"]),
        ]
        for call in calls:
            with self.assertRaises(Conflict):
                call()
            self.assertEqual(original, self.store.path.read_bytes())
        self.assertEqual(journal["revision"], self.store.list("collection")["revision"])
        for revision in (None, "", "stale"):
            with self.assertRaises(ValidationError):
                self.store.add("collection", {"domains": ["日常"], "title": "无版本"}, revision)

    def test_delete_keeps_recoverable_previous_document_and_other_entity(self):
        first = self.add(title="可删除")
        journal = self.add("journal", date="2026-11-29", text="保留日志")
        previous = self.store.path.read_bytes()
        deleted = self.store.delete("collection", first["item"]["id"], journal["revision"])
        self.assertEqual(first["item"]["id"], deleted["deleted"])
        self.assertEqual([], self.store.list("collection")["items"])
        self.assertEqual(1, len(self.store.list("journal")["items"]))
        self.assertIn(previous, [path.read_bytes() for path in self.backups()])
        with self.assertRaises(NotFound):
            self.store.get("collection", first["item"]["id"])

    def test_corrupt_unknown_schema_and_duplicate_documents_are_never_overwritten(self):
        self.add(title="原对象")
        valid = json.loads(self.store.path.read_bytes())
        corruptions = [b"{broken", b'{"schema":"atlas/v9","collection":[],"journal":[]}',
                       b'{"schema":"atlas/v1","schema":"atlas/v1","collection":[],"journal":[]}',
                       b'{"schema":"atlas/v1","collection":[],"journal":[],"extra":1}',
                       b'{"schema":"atlas/v1","collection":NaN,"journal":[]}']
        duplicate = deepcopy(valid)
        duplicate["collection"].append(deepcopy(duplicate["collection"][0]))
        corruptions.append(json.dumps(duplicate).encode())
        for raw in corruptions:
            self.store.path.write_bytes(raw)
            with self.subTest(raw=raw[:100]):
                with self.assertRaises(ValidationError):
                    self.store.snapshot()
                with self.assertRaises(ValidationError):
                    self.store.add("collection", {"domains": ["日常"], "title": "不可覆盖"}, digest(raw))
                self.assertEqual(raw, self.store.path.read_bytes())
        self.assertEqual([], self.backups())

    def test_failed_atomic_replace_leaves_original_and_no_partial_file(self):
        added = self.add(title="原文")
        original = self.store.path.read_bytes()
        with mock.patch("core.store.os.replace", side_effect=OSError("simulated interruption")):
            with self.assertRaises(OSError):
                self.store.update("collection", added["item"]["id"], {"title": "新文"}, added["revision"])
        self.assertEqual(original, self.store.path.read_bytes())
        self.assertEqual([], list(self.store.data_dir.glob(".atlas-*.tmp")))
        self.assertEqual(original, self.backups()[0].read_bytes())

    def test_unknown_entity_and_missing_items_do_not_change_document(self):
        added = self.add(title="保留")
        original = self.store.path.read_bytes()
        for operation in (
            lambda: self.store.list("unknown"),
            lambda: self.store.add("unknown", {"domains": ["日常"], "title": "bad"}, added["revision"]),
        ):
            with self.assertRaises(ValidationError):
                operation()
        for operation in (
            lambda: self.store.update("journal", str(uuid.uuid4()), {"text": "missing"}, added["revision"]),
            lambda: self.store.delete("collection", str(uuid.uuid4()), added["revision"]),
        ):
            with self.assertRaises(NotFound):
                operation()
        self.assertEqual(original, self.store.path.read_bytes())
        self.assertEqual([], self.backups())

    def test_cli_stdin_file_and_json_errors(self):
        help_result = self.cli("--help")
        self.assertEqual(0, help_result.returncode)
        self.assertIn("help", json.loads(help_result.stdout))
        listing = self.cli("list")
        self.assertEqual(0, listing.returncode, listing.stderr)
        revision = json.loads(listing.stdout)["revision"]
        added = self.cli("add", "--revision", revision, input='{"domains":["日常"],"title":"CLI新增"}')
        self.assertEqual(0, added.returncode, added.stdout + added.stderr)
        result = json.loads(added.stdout)
        item_id = result["item"]["id"]
        patch = self.root / "patch.json"
        patch.write_text('{"notes":"从文件更新"}', encoding="utf-8")
        updated = self.cli("update", "--id", item_id, "--revision", result["revision"], "--file", str(patch))
        self.assertEqual(0, updated.returncode, updated.stdout)
        self.assertEqual("从文件更新", json.loads(updated.stdout)["item"]["notes"])
        conflict = self.cli("delete", "--id", item_id, "--revision", result["revision"])
        self.assertEqual(3, conflict.returncode)
        self.assertEqual("conflict", json.loads(conflict.stdout)["type"])
        invalid = self.cli("add", input='{"title":"缺版本"}')
        self.assertEqual(2, invalid.returncode)
        self.assertEqual("validation", json.loads(invalid.stdout)["type"])
        missing = self.cli("get", "--id", str(uuid.uuid4()))
        self.assertEqual(4, missing.returncode)
        self.assertEqual("not_found", json.loads(missing.stdout)["type"])

    def test_concurrent_cli_writers_with_same_revision_have_one_winner(self):
        revision = self.revision()
        with ThreadPoolExecutor(max_workers=5) as pool:
            results = list(pool.map(lambda number: self.cli(
                "add", "--revision", revision,
                input=json.dumps({"domains": ["日常"], "title": f"writer {number}"}),
            ), range(5)))
        self.assertEqual(1, sum(result.returncode == 0 for result in results), [r.stdout + r.stderr for r in results])
        self.assertEqual(4, sum(result.returncode == 3 for result in results))
        self.assertEqual(1, len(self.store.list("collection")["items"]))
        for result in results:
            json.loads(result.stdout)

    def test_cli_json_and_reflection_pipes_are_utf8_under_ansi_stdio(self):
        environment = {**os.environ, "PYTHONIOENCODING": "cp1252", "PYTHONUTF8": "0"}

        def request(*args, content=None, code=0):
            result = subprocess.run(
                [sys.executable, str(PROJECT / "cli.py"), "--data-dir", str(self.store.data_dir), *args],
                input=content.encode("utf-8") if content is not None else None,
                capture_output=True, timeout=15, env=environment,
            )
            self.assertEqual(code, result.returncode, result.stderr.decode("utf-8", errors="replace"))
            self.assertEqual(b"", result.stderr)
            return json.loads(result.stdout.decode("utf-8"))

        added = request("add", "--revision", self.revision(), content='{"title":"中文记录","domains":["general"]}')
        self.assertEqual("中文记录", added["item"]["title"])
        missing = request("get", "--id", str(uuid.uuid4()), code=4)
        self.assertIn("条目不存在", missing["error"])
        reflection = request("review-get", "--anchor", "2026-12-01")
        saved = request("review-save", "--anchor", "2026-12-01", "--revision", reflection["revision"], content="中文复盘\n第二行")
        self.assertEqual("中文复盘\n第二行", saved["item"]["text"])
        replaced = request("review-save", "--anchor", "2026-12-01", "--revision", saved["revision"], content="中文复盘\r\n第二行\r末行")
        self.assertEqual("中文复盘\n第二行\n末行", replaced["item"]["text"])


if __name__ == "__main__":
    unittest.main()
