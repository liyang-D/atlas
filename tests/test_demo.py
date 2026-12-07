"""Fictional examples exercise real progress/reference wiring in isolated data."""
from pathlib import Path
import json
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
                snapshot=store.snapshot();notes=NotesStore(ROOT,data_dir=data).list()['items']
                all_items=snapshot['collection']+snapshot['journal']+notes
                self.assertTrue(all(item['domains'] and 'domain' not in item for item in all_items))
                self.assertEqual(['reading'],book['domains']);self.assertEqual(['music'],album['domains'])
                self.assertEqual(['reading'],journal['domains'])
                self.assertEqual(['music'],store.get('journal',meta['ids']['practice'])['item']['domains'])
                self.assertEqual(['arts'],next(item for item in notes if item['id']==meta['ids']['photoNote'])['domains'])
                self.assertTrue(all(not {'Music','Reading','音乐','阅读'} & set(item['tags']) for item in all_items))
                for item in snapshot['journal']:
                    if item.get('activity'):
                        self.assertEqual('atlas-activity-record/v2',item['activity']['schema'])
                self.assertEqual('atlas/v2',json.loads((data/'atlas.json').read_text(encoding='utf-8'))['schema'])
                self.assertEqual('atlas-notes/v2',json.loads((data/'notes.json').read_text(encoding='utf-8'))['schema'])
                before={p.name:p.read_bytes() for p in data.iterdir() if p.is_file()}
                with self.assertRaisesRegex(ValueError,'empty data directory'):seed_demo(data,language)
                self.assertEqual(before,{p.name:p.read_bytes() for p in data.iterdir() if p.is_file()})
