"""UI preferences are durable without touching collection, journal or reviews."""
import json
from pathlib import Path
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor

from core.preferences import Preferences
from core.store import ValidationError


class PreferencesTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="atlas-preferences-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.data = self.root / "isolated-data"
        self.preferences = Preferences(self.root, self.data)

    def test_read_default_creates_nothing(self):
        self.assertEqual({"sidebarWidth": 305, "collectionColumnWidth": 260, "language": "zh"}, self.preferences.get())
        self.assertFalse(self.data.exists())

    def test_legacy_read_adds_default_without_writing(self):
        self.data.mkdir()
        raw = b'{"sidebarWidth": 325}\n'
        self.preferences.path.write_bytes(raw)
        modified = self.preferences.path.stat().st_mtime_ns
        self.assertEqual({"sidebarWidth": 325, "collectionColumnWidth": 260, "language": "zh"}, self.preferences.get())
        self.assertEqual(raw, self.preferences.path.read_bytes())
        self.assertEqual(modified, self.preferences.path.stat().st_mtime_ns)
        self.assertEqual(["ui-preferences.json"], [path.name for path in self.data.iterdir()])

    def test_partial_saves_preserve_other_field_and_upgrade_legacy(self):
        self.data.mkdir()
        self.preferences.path.write_text('{"sidebarWidth": 325}', encoding="utf-8")
        self.assertEqual({"sidebarWidth": 325, "collectionColumnWidth": 420, "language": "zh"}, self.preferences.save({"collectionColumnWidth": 420}))
        self.assertEqual({"sidebarWidth": 380, "collectionColumnWidth": 420, "language": "zh"}, self.preferences.save({"sidebarWidth": 380}))
        self.assertEqual({"sidebarWidth": 380, "collectionColumnWidth": 220, "language": "zh"}, self.preferences.save({"collectionColumnWidth": 220}))
        self.assertEqual({"sidebarWidth": 380, "collectionColumnWidth": 220, "language": "zh"}, json.loads(self.preferences.path.read_text(encoding="utf-8")))

    def test_both_widths_accept_boundaries(self):
        for value in ({"sidebarWidth": 220, "collectionColumnWidth": 220},
                      {"sidebarWidth": 440, "collectionColumnWidth": 520}):
            with self.subTest(value=value):
                self.assertEqual({**value, "language": "zh"}, self.preferences.save(value))
                self.assertEqual({**value, "language": "zh"}, self.preferences.get())

    def test_notes_view_persists_without_changing_widths_or_records(self):
        self.data.mkdir()
        originals = {name: (name + " original").encode() for name in ("atlas.json", "reviews.json", "notes.json")}
        for name, raw in originals.items():
            (self.data / name).write_bytes(raw)
        self.preferences.path.write_text('{"sidebarWidth": 325,"collectionColumnWidth": 420}', encoding="utf-8")
        expected = {"sidebarWidth": 325, "collectionColumnWidth": 420, "notesView": "list", "language": "zh"}
        self.assertEqual(expected, self.preferences.save({"notesView": "list"}))
        self.assertEqual(expected, Preferences(self.root, self.data).get())
        expected["sidebarWidth"] = 380
        self.assertEqual(expected, self.preferences.save({"sidebarWidth": 380}))
        expected["notesView"] = "grid"
        self.assertEqual(expected, self.preferences.save({"notesView": "grid"}))
        self.assertEqual(expected, Preferences(self.root, self.data).get())
        for name, raw in originals.items():
            self.assertEqual(raw, (self.data / name).read_bytes())
        self.assertEqual([], list(self.data.glob("*.tmp")))

    def test_invalid_notes_view_does_not_overwrite_existing_preferences(self):
        self.preferences.save({"notesView": "list"})
        original = self.preferences.path.read_bytes()
        for value in (None, True, False, 0, 1, [], {}, "", "GRID", "board", "list "):
            with self.subTest(value=value), self.assertRaises(ValidationError):
                self.preferences.save({"notesView": value, "sidebarWidth": 400})
            self.assertEqual(original, self.preferences.path.read_bytes())

    def test_save_survives_new_instance_and_leaves_records_untouched(self):
        self.data.mkdir()
        originals = {name: (name + " original").encode() for name in ("atlas.json", "reviews.json", "source.json")}
        for name, raw in originals.items():
            (self.data / name).write_bytes(raw)
        expected = {"sidebarWidth": 440, "collectionColumnWidth": 260, "language": "zh"}
        self.assertEqual(expected, self.preferences.save({"sidebarWidth": 440}))
        self.assertEqual(expected, Preferences(self.root, self.data).get())
        self.assertEqual(expected, json.loads(self.preferences.path.read_text(encoding="utf-8")))
        for name, raw in originals.items():
            self.assertEqual(raw, (self.data / name).read_bytes())
        self.assertFalse((self.root / "data").exists())
        self.assertEqual([], list(self.data.glob("*.tmp")))

    def test_strict_schema_rejects_invalid_values_before_creating_files(self):
        for value in ({}, {"sidebarWidth": 219}, {"sidebarWidth": 441}, {"sidebarWidth": True},
                      {"sidebarWidth": 300.0}, {"sidebarWidth": "300"},
                      {"sidebarWidth": 300, "selection": "x"},
                      {"collectionColumnWidth": 219}, {"collectionColumnWidth": 521},
                      {"collectionColumnWidth": True}, {"collectionColumnWidth": False},
                      {"collectionColumnWidth": 300.0}, {"collectionColumnWidth": "300"},
                      {"collectionColumnWidth": None}, {"collectionColumnWidth": 300, "extra": 1},
                      {"notesView": None}, {"notesView": True}, {"notesView": []}, {"notesView": "board"},
                      {"sidebarWidth": 305, "collectionColumnWidth": 521}, [], None):
            with self.subTest(value=value), self.assertRaises(ValidationError):
                self.preferences.save(value)
        self.assertFalse(self.data.exists())

    def test_invalid_existing_file_is_not_reset_even_on_save(self):
        self.data.mkdir()
        for raw in (b"{broken", b'{}', b'[]', b'null', b'{"sidebarWidth":0}',
                    b'{"sidebarWidth":300,"sidebarWidth":301}', b'{"sidebarWidth":300,"extra":1}',
                    b'{"collectionColumnWidth":300}', b'{"sidebarWidth":300,"collectionColumnWidth":false}',
                    b'{"sidebarWidth":300,"collectionColumnWidth":521}',
                    b'{"sidebarWidth":300,"notesView":"board"}', b'{"sidebarWidth":300,"notesView":true}',
                    b'{"notesView":"list"}',
                    b'{"sidebarWidth":300,"collectionColumnWidth":300,"collectionColumnWidth":301}'):
            self.preferences.path.write_bytes(raw)
            with self.subTest(raw=raw):
                with self.assertRaises(ValidationError):
                    self.preferences.get()
                with self.assertRaises(ValidationError):
                    self.preferences.save({"sidebarWidth": 305})
                with self.assertRaises(ValidationError):
                    self.preferences.save({"collectionColumnWidth": 260})
                self.assertEqual(raw, self.preferences.path.read_bytes())

    def test_concurrent_saves_produce_complete_valid_files(self):
        with ThreadPoolExecutor(max_workers=5) as pool:
            list(pool.map(lambda value: Preferences(self.root, self.data).save({"sidebarWidth": value}), range(250, 270)))
        self.assertIn(self.preferences.get()["sidebarWidth"], range(250, 270))
        self.assertEqual(260, self.preferences.get()["collectionColumnWidth"])
        self.assertEqual([], list(self.data.glob("*.tmp")))

    def test_concurrent_notes_view_and_width_saves_preserve_all_fields(self):
        start = threading.Barrier(3)

        def save(value):
            start.wait(timeout=3)
            return Preferences(self.root, self.data).save(value)

        with ThreadPoolExecutor(max_workers=3) as pool:
            futures = [pool.submit(save, value) for value in
                       ({"sidebarWidth": 330}, {"collectionColumnWidth": 470}, {"notesView": "list"})]
            for future in futures:
                future.result(timeout=3)
        self.assertEqual({"sidebarWidth": 330, "collectionColumnWidth": 470, "notesView": "list", "language": "zh"}, self.preferences.get())
        self.assertEqual([], list(self.data.glob("*.tmp")))

    def test_concurrent_saves_to_independent_fields_preserve_both(self):
        with ThreadPoolExecutor(max_workers=2) as pool:
            for index in range(12):
                start = threading.Barrier(2)

                def save(value):
                    start.wait(timeout=3)
                    return Preferences(self.root, self.data).save(value)

                expected = {"sidebarWidth": 310 + index, "collectionColumnWidth": 460 + index}
                futures = [pool.submit(save, {field: width}) for field, width in expected.items()]
                for future in futures:
                    future.result(timeout=3)
                self.assertEqual({**expected, "language": "zh"}, self.preferences.get())
        self.assertEqual([], list(self.data.glob("*.tmp")))


    def test_language_persists_across_instances_without_touching_records(self):
        self.data.mkdir()
        originals = {name: (name + " original").encode() for name in
                     ("atlas.json", "reviews.json", "notes.json", "references.json")}
        for name, raw in originals.items():
            (self.data / name).write_bytes(raw)
        saved = self.preferences.save({"language": "en"})
        self.assertEqual("en", saved["language"])
        self.preferences.save({"sidebarWidth": 390, "notesView": "list"})
        current = Preferences(self.root, self.data).get()
        self.assertEqual("en", current["language"])
        self.assertEqual(390, current["sidebarWidth"])
        self.assertEqual("list", current["notesView"])
        self.assertEqual("zh", self.preferences.save({"language": "zh"})["language"])
        for name, raw in originals.items():
            self.assertEqual(raw, (self.data / name).read_bytes())

    def test_invalid_language_never_overwrites_preferences(self):
        self.preferences.save({"language": "en"})
        raw = self.preferences.path.read_bytes()
        for language in (None, True, False, 1, [], {}, "", "EN", "en-GB", "zh-CN", "fr"):
            with self.subTest(language=language), self.assertRaises(ValidationError):
                self.preferences.save({"language": language, "sidebarWidth": 400})
            self.assertEqual(raw, self.preferences.path.read_bytes())

    def test_concurrent_language_and_layout_saves_merge(self):
        start = threading.Barrier(3)
        def save(value):
            start.wait(timeout=3)
            return Preferences(self.root, self.data).save(value)
        with ThreadPoolExecutor(max_workers=3) as pool:
            jobs = [pool.submit(save, value) for value in
                    ({"language": "en"}, {"sidebarWidth": 360}, {"notesView": "list"})]
            for job in jobs:
                job.result(timeout=3)
        self.assertEqual({"sidebarWidth": 360, "collectionColumnWidth": 260,
                          "notesView": "list", "language": "en"}, self.preferences.get())

if __name__ == "__main__":
    unittest.main()
