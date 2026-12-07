"""Real shared-matcher integration, with all records in disposable directories."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from core.notes import NotesStore
from core.search import matches
from core.sources import Sources
from core.store import Store
from core.views import journal_view


PROJECT = Path(__file__).resolve().parents[1]


class PinyinSearchTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="atlas-pinyin-")
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.store = Store(self.root, data_dir=self.root / "data")
        self.config = self.root / "config.json"
        self.config.write_text('{"sources": []}', encoding="utf-8")

    def add(self, entity="collection", **item):
        if "domain" not in item: item.setdefault("domains", ["日常"])
        return self.store.add(entity, item, self.store.snapshot()["revision"])["item"]

    def files(self):
        return {str(path.relative_to(self.root)): path.read_bytes() for path in self.root.rglob("*") if path.is_file()}

    def test_core_import_uses_real_shared_matcher_without_desktop_app(self):
        self.assertEqual(matches.__module__, "shared_ui.search")
        self.assertTrue(matches("红楼梦 Podcast", "hongloumengpodcast"))
        self.assertTrue(matches("红楼梦 Podcast", "hlmPodcast"))
        self.assertTrue(matches("紅樓夢：舞臺", "紅樓夢：舞臺"))

    def test_collection_query_searches_title_tags_and_preserves_exact_or_and_filters(self):
        first = self.add(title="红楼梦 Podcast", kind="播客", status="in_progress", tags=["文学", "电影"], favourite=True)
        second = self.add(title="红楼梦电影", kind="电影", status="completed", tags=["文学"])
        self.add(title="另一部作品", kind="书籍", tags=["历史"])
        before = self.files()
        for query in ("hongloumeng", "hlm"):
            self.assertEqual([first["id"], second["id"]], [item["id"] for item in self.store.list("collection", q=query)["items"]])
        for query in ("dianying", "dy"):
            self.assertEqual([first["id"], second["id"]], [item["id"] for item in self.store.list("collection", q=query)["items"]])
        filtered = self.store.list("collection", q="hlm", kind=["播客", "电影"], status=["in_progress", "completed"], tag=["文学", "电影"], favourite=True)
        self.assertEqual([first["id"]], [item["id"] for item in filtered["items"]])
        self.assertEqual([], self.store.list("collection", q="hlm", tag="dy")["items"], "exact filters are not transliterated")
        self.assertEqual(before, self.files())

    def test_journal_projection_keeps_business_dates_domain_filters_and_order(self):
        oldest = self.add("journal", date="2026-11-29", title="红楼梦", text="听播客", domain="阅读", tags=["文学"])
        newest = self.add("journal", date="2026-12-01", title="红楼梦", text="继续收听", domain="阅读", tags=["文学", "电影"])
        self.add("journal", date="2026-12-02", title="无关", text="散步", domain="日常", tags=[])
        sources = Sources(self.root)
        before = self.files()
        result = journal_view(self.store, sources, {"q": "hongloumeng", "date_from": "2026-11-29", "date_to": "2026-12-01", "domain": ["阅读", "音乐"], "tag": ["文学"]})
        self.assertEqual([newest["id"], oldest["id"]], [item["id"] for item in result["items"]])
        result = journal_view(self.store, sources, {"q": "hlm", "date_from": "2026-12-01", "date_to": "2026-12-01", "tag": ["文学", "电影"]})
        self.assertEqual([newest["id"]], [item["id"] for item in result["items"]])
        self.assertEqual(before, self.files())

    def test_note_title_body_tags_and_time_sort_use_the_same_matcher(self):
        store = NotesStore(self.root, data_dir=self.root / "notes")
        with patch("core.notes.now", return_value="2026-11-30T12:00:00.000000Z"):
            a = store.add({"domains": ["日常"], "title": "红楼梦 Podcast", "content": "閱讀想法", "tags": ["电影", "文学"]}, store.list()["revision"])["item"]
        with patch("core.notes.now", return_value="2026-12-01T12:00:00.000000Z"):
            b = store.add({"domains": ["日常"], "title": "另一个想法", "content": "紅樓夢：舞臺", "tags": ["电影"]}, store.list()["revision"])["item"]
        before = self.files()
        for query in ("hongloumeng", "hlm", "dianying", "dy"):
            self.assertEqual([b["id"], a["id"]], [item["id"] for item in store.list(q=query)["items"]])
        self.assertEqual([a["id"], b["id"]], [item["id"] for item in store.list(q="dy", order="asc")["items"]])
        self.assertEqual([a["id"]], [item["id"] for item in store.list(q="hlmPodcast", tags=["电影", "文学"])["items"]])
        self.assertEqual([b["id"]], [item["id"] for item in store.list(q="紅樓夢：舞臺")["items"]])
        self.assertEqual(before, self.files())

    def test_sources_search_is_read_only_and_keeps_exact_domain_tag_filters(self):
        notes = self.root / "source-notes"
        notes.mkdir()
        path = notes / "note.md"
        path.write_text("---\nschema: atlas-resource/v1\ntype: reflection\nid: source-1\ntitle: 红楼梦 Podcast\nrecorded_on: 2026-12-01\ntags: [电影, 文学]\n---\n# 红楼梦\n\n原文不改。\n", encoding="utf-8")
        self.config.write_text(json.dumps({"sources": [{"id": "reading", "domain": "reading", "format": "markdown", "root": str(notes), "glob": "*.md", "enabled": True, "schema_version": "atlas-resource/v1", "adapter": "structured_markdown"}]}), encoding="utf-8")
        sources = Sources(self.root)
        before = self.files()
        for query in ("hongloumeng", "hlm", "dianying", "dy", "hlmPodcast"):
            self.assertEqual(["source-1"], [item["id"] for item in sources.scan({"q": query, "domain": ["reading", "travel"], "tag": ["电影", "文学"]})["records"]])
        self.assertEqual([], sources.scan({"q": "hlm", "tag": ["dy"]})["records"])
        self.assertEqual(before, self.files())

    def test_cli_search_does_not_need_the_http_entrypoint_or_real_config(self):
        item = self.add(title="红楼梦", tags=["电影"])
        before = self.files()
        result = subprocess.run([sys.executable, str(PROJECT / "cli.py"), "--data-dir", str(self.store.data_dir), "--config", str(self.config), "--entity", "collection", "list", "--query", "hlm"],
                                capture_output=True, text=True, timeout=15, env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"}, encoding="utf-8")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual([item["id"]], [record["id"] for record in json.loads(result.stdout)["items"]])
        self.assertEqual(before, self.files())


if __name__ == "__main__":
    unittest.main()
