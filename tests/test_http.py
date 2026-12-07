"""Local HTTP integration checks with temporary Store and source exports."""
from __future__ import annotations
from external_fixture import activity_export

import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest
from urllib.parse import quote, urlencode

from app import make_server


PROJECT = Path(__file__).resolve().parents[1]


class HTTPTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="atlas-http-tests-")
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name).resolve()
        self.data_dir = self.root / "data"
        self.config = self.root / "config.json"
        self.config.write_text(json.dumps({"timezone": "Europe/London", "sources": []}), encoding="utf-8")
        self.server = make_server(project=PROJECT, port=0, data_dir=self.data_dir, config_path=self.config)
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True)
        self.thread.start()
        self.addCleanup(self.close_server)
        self.port = self.server.server_port
        self.origin = "http://127.0.0.1:" + str(self.port)
        status, session = self.request("GET", "/api/session", auth=False)
        self.assertEqual(200, status)
        self.token = session["token"]

    def close_server(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=3)
        self.assertFalse(self.thread.is_alive())

    def request(self, method, path, payload=None, *, headers=None, auth=True, raw=None):
        request_headers = {"Content-Type": "application/json"}
        if auth and method != "GET":
            request_headers.update({"X-Atlas-Token": self.token, "Origin": self.origin})
        request_headers.update(headers or {})
        body = raw if raw is not None else json.dumps(payload, ensure_ascii=False).encode() if payload is not None else None
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=4)
        try:
            connection.request(method, path, body=body, headers=request_headers)
            response = connection.getresponse()
            data = response.read()
            self.assertEqual("no-store", response.getheader("Cache-Control"))
            self.assertIn("application/json", response.getheader("Content-Type"))
            return response.status, json.loads(data)
        finally:
            connection.close()

    def listing(self, entity="collection"):
        status, result = self.request("GET", "/api/" + entity)
        self.assertEqual(200, status)
        return result

    def test_collection_and_journal_crud_share_one_revision(self):
        empty = self.listing()
        self.assertFalse(self.data_dir.exists())
        status, added = self.request("POST", "/api/collection", {
            "revision": empty["revision"], "item": {"domains": ["日常"], "title": "测试探索", "kind": "自定义类别", "tags": ["主题"]},
        })
        self.assertEqual(200, status)
        identifier = added["item"]["id"]
        status, journal = self.request("POST", "/api/journal", {
            "revision": added["revision"], "item": {"date": "2026-11-30", "text": "这次探索的记录", "domain": "自定义领域"},
        })
        self.assertEqual(200, status)
        status, fetched = self.request("GET", "/api/collection/" + identifier)
        self.assertEqual(200, status)
        self.assertEqual("测试探索", fetched["item"]["title"])
        self.assertEqual(journal["revision"], fetched["revision"])
        status, changed = self.request("PATCH", "/api/collection/" + identifier, {
            "revision": journal["revision"], "changes": {"status": "in_progress", "progress": {"current": 3, "unit": "chapter"}},
        })
        self.assertEqual(200, status)
        self.assertEqual(3, changed["item"]["progress"]["current"])
        status, journal_changed = self.request("PATCH", "/api/journal/" + journal["item"]["id"], {
            "revision": changed["revision"], "changes": {"text": "补充思考", "tags": ["日志标签"]},
        })
        self.assertEqual(200, status)
        status, deleted = self.request("DELETE", "/api/collection/" + identifier, {"revision": journal_changed["revision"]})
        self.assertEqual(200, status)
        self.assertEqual(identifier, deleted["deleted"])
        self.assertEqual([], self.listing()["items"])
        status, journal_deleted = self.request("DELETE", "/api/journal/" + journal["item"]["id"], {"revision": deleted["revision"]})
        self.assertEqual(200, status)
        self.assertEqual([], self.listing("journal")["items"])
        self.assertEqual(journal_deleted["revision"], self.listing()["revision"])
        status, missing = self.request("GET", "/api/collection/" + identifier)
        self.assertEqual(404, status)
        self.assertIn("error", missing)

    def test_missing_token_wrong_token_host_and_origin_cannot_write(self):
        revision = self.listing()["revision"]
        payload = {"revision": revision, "item": {"title": "不可写入"}}
        for headers, auth in (({}, False), ({"X-Atlas-Token": "wrong"}, True),
                              ({"Host": "evil.example"}, True), ({"Origin": "https://evil.example"}, True)):
            with self.subTest(headers=headers, auth=auth):
                status, error = self.request("POST", "/api/collection", payload, headers=headers, auth=auth)
                self.assertEqual(403, status)
                self.assertIn("error", error)
                self.assertEqual([], self.listing()["items"])
        self.assertFalse((self.data_dir / "atlas.json").exists())
        status, _ = self.request("GET", "/api/collection", headers={"Host": "evil.example"})
        self.assertEqual(403, status)

    def test_stale_revision_returns_409_without_overwriting_other_entity(self):
        revision = self.listing()["revision"]
        status, added = self.request("POST", "/api/journal", {
            "revision": revision, "item": {"domains": ["日常"], "date": "2026-11-30", "text": "保存原稿"},
        })
        self.assertEqual(200, status)
        original = (self.data_dir / "atlas.json").read_bytes()
        attempts = [
            ("POST", "/api/collection", {"revision": revision, "item": {"title": "过期", "domains": ["日常"]}}),
            ("PATCH", "/api/journal/" + added["item"]["id"], {"revision": revision, "changes": {"text": "覆盖"}}),
            ("DELETE", "/api/journal/" + added["item"]["id"], {"revision": revision}),
        ]
        for method, path, payload in attempts:
            with self.subTest(method=method):
                status, error = self.request(method, path, payload)
                self.assertEqual(409, status)
                self.assertIn("conflict", error["type"])
                self.assertEqual(original, (self.data_dir / "atlas.json").read_bytes())

    def test_journal_duration_http_add_patch_and_validation(self):
        status, added = self.request('POST', '/api/journal', {
            'revision': self.listing('journal')['revision'],
            'item': {"domains": ["日常"], 'date': '2026-11-30', 'text': '临时日志', 'durationMinutes': 90},
        })
        self.assertEqual(200, status)
        self.assertEqual(90, added['item']['durationMinutes'])
        status, saved = self.request('PATCH', '/api/journal/' + added['item']['id'], {
            'revision': added['revision'], 'changes': {'durationMinutes': 420},
        })
        self.assertEqual(200, status)
        self.assertEqual(420, saved['item']['durationMinutes'])
        original = (self.data_dir / 'atlas.json').read_bytes()
        status, _ = self.request('PATCH', '/api/journal/' + added['item']['id'], {
            'revision': saved['revision'], 'changes': {'durationMinutes': True},
        })
        self.assertEqual(400, status)
        self.assertEqual(original, (self.data_dir / 'atlas.json').read_bytes())

    def test_invalid_json_and_payloads_return_400_without_data_file(self):
        for raw in (b"{broken", b"[]", b"null", b"{}", b""):
            with self.subTest(raw=raw):
                status, error = self.request("POST", "/api/collection", raw=raw)
                self.assertEqual(400, status)
                self.assertIn("error", error)
                self.assertFalse((self.data_dir / "atlas.json").exists())

    def test_taxonomy_get_aggregates_own_kinds_tags_and_domains(self):
        revision = self.listing()["revision"]
        status, collection = self.request("POST", "/api/collection", {
            "revision": revision, "item": {"domains": ["日常"], "title": "测试", "kind": "声音艺术", "tags": ["共同", "收藏"]},
        })
        self.assertEqual(200, status)
        status, _ = self.request("POST", "/api/journal", {
            "revision": collection["revision"], "item": {"date": "2026-11-30", "text": "日志", "domain": "烹饪", "tags": ["共同", "日志"]},
        })
        self.assertEqual(200, status)
        status, taxonomy = self.request("GET", "/api/taxonomy")
        self.assertEqual(200, status)
        self.assertEqual(["声音艺术"], taxonomy["kinds"])
        self.assertEqual({"共同", "收藏", "日志"}, set(taxonomy["tags"]))
        self.assertTrue({"general", "烹饪"} <= set(taxonomy["domains"]))
        status, sources = self.request("GET", "/api/sources")
        self.assertEqual(200, status)
        self.assertEqual([], sources["records"])

    def test_repeated_tag_query_matches_all_for_collection_journal_and_sources(self):
        exports = self.root / 'exports'
        exports.mkdir()
        export = exports / 'activities.json'
        export.write_text(json.dumps(activity_export([
            {'id': mode, 'activity': mode, 'duration_ms': 400000,
             'started_at': '2026-11-30T10:00:00Z', 'status': 'paused'}
            for mode in ('listen', 'review')
        ])), encoding="utf-8")
        self.config.write_text(json.dumps({'sources': [{
            'id': 'memory', 'domain': 'memory', 'format': 'json_export', 'root': str(exports),
            'glob': '*.json', 'enabled': True, 'schema_version': 'atlas-activity-export/v1', 'adapter': 'activity_export', 'minimum_minutes': 5.000001,
        }]}), encoding="utf-8")
        both = ['词汇', '随身听']
        for entity, items in (
            ('collection', [{'title': '两个标签', 'tags': both}, {'title': '仅词汇', 'tags': ['词汇']}]),
            ('journal', [{'date': '2026-11-30', 'text': '两个标签', 'tags': both},
                         {'date': '2026-11-30', 'text': '仅词汇', 'tags': ['词汇']}]),
        ):
            for item in items:
                item['domains'] = ['语言']
                status, result = self.request('POST', '/api/' + entity, {
                    'revision': self.listing(entity)['revision'], 'item': item,
                })
                self.assertEqual(200, status)
        original_data = (self.data_dir / 'atlas.json').read_bytes()
        original_export = export.read_bytes()
        query = urlencode([('tag', tag) for tag in both])
        status, collection = self.request('GET', '/api/collection?' + query)
        self.assertEqual(200, status)
        self.assertEqual(['两个标签'], [item['title'] for item in collection['items']])
        status, journal = self.request('GET', '/api/journal?' + query)
        self.assertEqual(200, status)
        self.assertEqual(2, len(journal['items']))
        self.assertEqual({'两个标签', 'Listening practice'}, {item['text'] for item in journal['items']})
        status, sources = self.request('GET', '/api/sources?' + query)
        self.assertEqual(200, status)
        self.assertEqual(['memory:listen'], [item['sourceRef'] for item in sources['records']])
        status, single = self.request('GET', '/api/collection?' + urlencode({'tag': '词汇'}))
        self.assertEqual(200, status)
        self.assertEqual(2, len(single['items']))
        impossible = urlencode([('tag', '随身听'), ('tag', '词汇复习')])
        for endpoint, key in (('collection', 'items'), ('journal', 'items'), ('sources', 'records')):
            status, result = self.request('GET', '/api/' + endpoint + '?' + impossible)
            self.assertEqual(200, status)
            self.assertEqual([], result[key])
        self.assertEqual(original_data, (self.data_dir / 'atlas.json').read_bytes())
        self.assertEqual(original_export, export.read_bytes())

    def test_external_memory_projection_over_five_minutes_is_readonly_and_not_copied(self):
        exports = self.root / "exports"
        exports.mkdir()
        export = exports / "atlas-activity.json"
        sessions = [{"id": identifier, "activity": "listen", "duration_ms": duration,
                     "started_at": "2026-11-30T10:00:00Z", "last_seen_at": "2026-11-30T10:10:00Z", "status": "active"}
                    for identifier, duration in (("active-session", 300001), ("exactly-five", 300000), ("short", 120000))]
        export.write_text(json.dumps(activity_export(sessions)), encoding="utf-8")
        self.config.write_text(json.dumps({"timezone": "Europe/London", "sources": [{
            "id": "test-memory", "domain": "memory", "format": "json_export", "root": str(exports),
            "glob": "atlas-activity.json", "enabled": True, "schema_version": "atlas-activity-export/v1", "adapter": "activity_export", "minimum_minutes": 5.000001,
        }]}), encoding="utf-8")
        original = export.read_bytes()
        projected = self.listing("journal")
        self.assertEqual(1, len(projected["items"]))
        item = projected["items"][0]
        self.assertEqual("test-memory:active-session", item["id"])
        self.assertTrue(item["readonly"])
        self.assertEqual(300001, item["duration_ms"])
        self.assertEqual(["language"], item["domains"])
        self.assertFalse((self.data_dir / "atlas.json").exists())

        status, fetched = self.request("GET", "/api/journal/" + quote(item["id"], safe=""))
        self.assertEqual(200, status)
        self.assertEqual(item["id"], fetched["item"]["id"])
        self.assertTrue(fetched["item"]["readonly"])
        self.assertEqual([], self.listing("collection")["items"])

        for method, payload in (("PATCH", {"revision": projected["revision"], "changes": {"text": "不可覆盖", "durationMinutes": 90}}),
                                ("DELETE", {"revision": projected["revision"]})):
            with self.subTest(method=method):
                status, error = self.request(method, "/api/journal/" + quote(item["id"], safe=""), payload)
                self.assertEqual(400, status)
                self.assertIn("只读", error["error"])
        self.assertFalse((self.data_dir / "atlas.json").exists())
        self.assertEqual(original, export.read_bytes())

        sessions[0]["duration_ms"] = 400000
        export.write_text(json.dumps(activity_export(sessions)), encoding="utf-8")
        refreshed = self.listing("journal")
        self.assertEqual([item["id"]], [entry["id"] for entry in refreshed["items"]])
        self.assertEqual(400000, refreshed["items"][0]["duration_ms"])
        self.assertEqual(projected["revision"], refreshed["revision"])
        self.assertFalse((self.data_dir / "atlas.json").exists())


if __name__ == "__main__":
    unittest.main()
