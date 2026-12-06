"""Fictional examples exercise real progress/reference wiring in isolated data."""
from pathlib import Path
import tempfile
import unittest
from core.store import Store
from core.notes import NotesStore
from core.references import ReferencesStore
from scripts.create_demo import seed_demo

ROOT=Path(__file__).resolve().parents[1]
class DemoTests(unittest.TestCase):
    def test_bilingual_examples_have_verified_metadata_and_consistent_activity(self):
        for language in ('en','zh'):
            with self.subTest(language=language),tempfile.TemporaryDirectory() as temp:
                data=Path(temp);meta=seed_demo(data,language,'2026-12-06');store=Store(ROOT,data_dir=data)
                book=store.get('collection',meta['ids']['book'])['item'];album=store.get('collection',meta['ids']['album'])['item'];journal=store.get('journal',meta['ids']['reading'])['item']
                self.assertEqual({'current':48,'total':432,'unit':'page','label':None},book['progress'])
                self.assertIn('Edward W. Said',book['notes']);self.assertIn('9780141187426',book['notes']);self.assertEqual('petal · Ariana Grande',album['title']);self.assertEqual('completed',album['status'])
                self.assertEqual(book['id'],journal['collectionId']);self.assertEqual(35,journal['durationMinutes']);self.assertEqual(24,journal['activity']['before']['progress']['current']);self.assertEqual(48,journal['activity']['after']['progress']['current'])
                refs=ReferencesStore(ROOT,data_dir=data,config_path=meta['config']);edge=refs.list(note_id=meta['ids']['readingNote'])['items'][0];self.assertEqual(journal['id'],edge['journalId']);self.assertEqual(2,len(NotesStore(ROOT,data_dir=data).list()['items']))
                before={p.name:p.read_bytes() for p in data.iterdir() if p.is_file()}
                with self.assertRaisesRegex(ValueError,'empty data directory'):seed_demo(data,language)
                self.assertEqual(before,{p.name:p.read_bytes() for p in data.iterdir() if p.is_file()})
