"""Public taxonomy contracts. Every record below is a disposable synthetic fixture."""
from copy import deepcopy
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import uuid

from core.migration import migrate_taxonomy
from core.notes import NotesStore, markdown_item
from core.references import ReferencesStore
from core.review import review_summary
from core.sources import Sources
from core.store import Conflict, Store, ValidationError, digest
from core.taxonomy import DEFAULT_DOMAINS, canonical_domain

PROJECT = Path(__file__).resolve().parents[1]


class TaxonomyContracts(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory(prefix='atlas-public-taxonomy-')
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name).resolve()
        self.data = self.root / 'data'
        self.store, self.notes = Store(self.root), NotesStore(self.root)
        (self.root / 'config.json').write_text('{"sources":[]}', encoding='utf-8')

    def create(self, entity, **values):
        if entity == 'note':
            return self.notes.add(values, self.notes.list()['revision'])['item']
        return self.store.add(entity, values, self.store.snapshot()['revision'])['item']

    def test_domains_required_on_all_three_entities_and_cannot_be_cleared(self):
        for entity, values in [('collection', {'title':'Example'}), ('journal', {'date':'2026-01-07','text':'Example'}), ('note', {'content':'Example'})]:
            for invalid in [None, [], [' '], ['reading', None], 'reading', [False]]:
                supplied = {**values, **({'domains': invalid} if invalid is not None else {})}
                with self.subTest(entity=entity, invalid=invalid), self.assertRaises(ValidationError):
                    self.create(entity, **supplied)
            item = self.create(entity, **values, domains=['reading'])
            path = self.notes.path if entity == 'note' else self.store.path
            before = path.read_bytes()
            with self.assertRaises(ValidationError):
                if entity == 'note':
                    self.notes.update(item['id'], {'domains':[]}, self.notes.list()['revision'])
                else:
                    self.store.update(entity, item['id'], {'domains':[]}, self.store.snapshot()['revision'])
            self.assertEqual(before, path.read_bytes())

    def test_bilingual_builtin_aliases_have_stable_ids_but_topics_stay_content(self):
        self.assertEqual(list(DEFAULT_DOMAINS), [canonical_domain(label) for label in ['日常','技术','阅读','研究','音乐','语言','艺术']])
        entry = self.create('journal', date='2026-01-07', text='Example', domains=['memory','词汇学习','Language','Research'], tags=['Vocabulary','vocabulary','Listening'])
        self.assertEqual(['language','research'], entry['domains'])
        self.assertEqual(['Vocabulary','Listening'], entry['tags'])
        self.assertNotIn('domain', entry)
        note = self.create('note', content='Example', domain='艺术', tags=['心理','心理学'])
        self.assertEqual(['arts'], note['domains'])
        self.assertEqual(['心理','心理学'], note['tags'])
        custom = self.create('collection', title='Example', domains=['vocabulary'], tags=['Practice'])
        self.assertEqual(['vocabulary'], custom['domains'])
        for label in ['Reading','研究','Music']:
            with self.subTest(label=label), self.assertRaises(ValidationError):
                self.create('collection', title='Example', domains=['technology'], tags=[label])
        with self.assertRaises(ValidationError):
            self.create('note', content='Example', domains=['Gardening'], tags=['gardening'])

    def test_domains_or_and_topics_and_on_every_store_and_cli(self):
        for entity in ['collection','journal','note']:
            ids = []
            for domains, tags in [(['reading','arts'], ['Essays','History']), (['language'], ['Essays']), (['technology'], ['History'])]:
                values = {'domains':domains,'tags':tags}
                if entity == 'collection': values['title'] = 'Example'
                elif entity == 'journal': values.update(date='2026-01-07', text='Example')
                else: values['content'] = 'Example'
                ids.append(self.create(entity, **values)['id'])
            result = self.notes.list(domains=['reading','language'], tags=['Essays','History']) if entity == 'note' else self.store.list(entity, domain=['reading','language'], tag=['Essays','History'])
            self.assertEqual([ids[0]], [row['id'] for row in result['items']])
            completed = subprocess.run([sys.executable, str(PROJECT/'cli.py'), '--data-dir', str(self.data), '--entity', entity, 'list', '--domain', 'reading', '--domain', 'language', '--tag', 'Essays'], capture_output=True, text=True, encoding='utf-8', timeout=5)
            self.assertEqual(0, completed.returncode, completed.stdout + completed.stderr)
            self.assertEqual(set(ids[:2]), {row['id'] for row in json.loads(completed.stdout)['items']})

    def test_note_upload_needs_explicit_fallback_and_own_frontmatter_takes_priority(self):
        with self.assertRaises(ValidationError):
            self.notes.import_markdown([{'name':'plain.md','text':'# Example'}], self.notes.list()['revision'])
        self.assertFalse(self.notes.path.exists())
        files = [{'name':'own.md','text':'---\ndomains: [arts, technology]\ntags: [Composition]\n---\n# Example\n'}, {'name':'plain.md','text':'# Another example\n'}]
        saved = self.notes.import_markdown(files, self.notes.list()['revision'], domains=['reading'])
        self.assertEqual([['arts','technology'],['reading']], [row['domains'] for row in saved['items']])
        exported = self.notes.export_markdown(saved['items'][0]['id'])
        parsed = markdown_item({'name':'export.md','text':exported['markdown']})
        self.assertEqual({key:saved['items'][0][key] for key in parsed}, parsed)
        before = self.notes.path.read_bytes()
        with self.assertRaises(ValidationError):
            self.notes.import_markdown([{'name':'invalid.md','text':'---\ndomains: []\n---\nExample'}], saved['revision'], domains=['reading'])
        self.assertEqual(before, self.notes.path.read_bytes())
        with self.assertRaisesRegex(ValidationError, '不同时'):
            self.notes.import_markdown([{'name':'ambiguous.md','text':'---\ndomains: [reading]\ndomain: music\n---\nExample'}], saved['revision'], domains=['reading'])
        self.assertEqual(before, self.notes.path.read_bytes())

    def test_overlap_is_full_domain_attribution_with_unique_period_and_day_totals(self):
        self.create('journal', date='2026-01-07', text='Example A', durationMinutes=20, domains=['arts','technology'])
        self.create('journal', date='2026-01-07', text='Example B', durationMinutes=10, domains=['arts'])
        self.create('journal', date='2026-01-07', text='Untimed example', domains=['technology','research'])
        before = self.store.path.read_bytes()
        result = review_summary(self.store, Sources(self.root), 'week', '2026-01-07')
        self.assertEqual('overlap', result['domainTimeAllocation'])
        self.assertEqual((3,30,2), tuple(result['stats'][key] for key in ('activityCount','recordedMinutes','knownDurationCount')))
        buckets = {row['domain']: row for row in result['domains']}
        self.assertEqual((30,20,0), tuple(buckets[domain]['minutes'] for domain in ('arts','technology','research')))
        day = next(row for row in result['days'] if row['date']=='2026-01-07')
        self.assertEqual((3,30), (day['count'],day['minutes']))
        self.assertEqual(buckets, {row['domain']:row for row in day['domains']})
        self.assertEqual(before, self.store.path.read_bytes())

    def test_taxonomy_command_lists_no_forced_personal_topic_vocabulary(self):
        self.create('journal', date='2026-01-07', text='Example', domain='memory', tags=['Vocabulary'])
        self.create('note', content='Example', domains=['arts'], tags=['Photography'])
        completed = subprocess.run([sys.executable, str(PROJECT/'cli.py'), '--data-dir', str(self.data), 'taxonomy'], capture_output=True, text=True, encoding='utf-8', timeout=5)
        self.assertEqual(0, completed.returncode, completed.stdout + completed.stderr)
        result = json.loads(completed.stdout)
        self.assertEqual(list(DEFAULT_DOMAINS), result['domains'])
        self.assertEqual(['Photography','Vocabulary'], result['tags'])
        self.assertEqual({}, result['tagAliases'])
        self.assertNotIn('vocabulary', result['domainAliases'])
        self.assertEqual('language', result['domainAliases']['memory'])

    def test_external_metadata_domains_override_source_without_mutating_tags_or_files(self):
        folder = self.root/'exports'; folder.mkdir()
        config = self.root/'config.json'
        config.write_text(json.dumps({'sources':[{'id':'timer','root':str(folder),'enabled':True,'format':'json_export','adapter':'activity_export','domains':['technology']}]}), encoding='utf-8')
        raw = {'schema':'atlas-activity-export/v1','activities':[{'id':'a','title':'Example A','date':'2026-01-07','durationMinutes':0,'domains':['Reading','艺术'],'tags':['Reading','Topic']}, {'id':'b','title':'Example B','date':'2026-01-07','durationMinutes':None,'domain':'memory'}, {'id':'c','title':'Example C','date':'2026-01-07','durationMinutes':2}]}
        path = folder/'activities.json'; path.write_text(json.dumps(raw), encoding='utf-8'); before = path.read_bytes()
        sources = Sources(self.root); result = sources.scan()
        self.assertEqual([], result['warnings'])
        self.assertEqual([['reading','arts'], ['language'], ['technology']], [row['domains'] for row in result['records']])
        self.assertEqual(['Reading','Topic'], result['records'][0]['tags'])
        self.assertEqual(['a','b'], [row['id'] for row in sources.scan({'domain':['arts','language']})['records']])
        self.assertEqual(3, len(sources.journal_activities(result)))
        self.assertEqual(before, path.read_bytes()); self.assertFalse(self.data.exists())


class TaxonomyMigration(unittest.TestCase):
    setUp = TaxonomyContracts.setUp
    create = TaxonomyContracts.create
    def legacy_fixture(self):
        collection = self.create('collection', title='Example collection', domains=['reading'], progress={'current':1,'total':4,'unit':'minute'})
        request = {'schema':'atlas-activity/v1','id':str(uuid.uuid4()),'collectionId':collection['id'],'date':'2026-01-07','mode':'progress','progressTo':2,'text':'Example activity','domain':'Reading','tags':['Reading','Essays']}
        saved = self.store.record_activity({**request,'tags':['Essays']}, self.store.snapshot()['revision'])
        note = self.create('note', content='## Example note\n\nKeep this text.\n', domains=['arts'])
        # This is the original v1 canonical request shape, independent of the new matcher.
        canonical = {'id':request['id'],'collectionId':collection['id'],'date':request['date'],'text':request['text'],'title':'','domain':'Reading','durationMinutes':None,'tags':['Reading','Essays'],'links':[],'sourceRefs':[],'mode':'progress','durationProvided':False,'progressTo':2}
        old_hash = digest(json.dumps(canonical, sort_keys=True, ensure_ascii=False, separators=(',',':')).encode('utf-8'))
        raw = json.loads(self.store.path.read_bytes()); raw['schema']='atlas/v1'; raw['collection'][0].pop('domains')
        journal = raw['journal'][0]; journal.pop('domains'); journal.update(domain='Reading', tags=['Reading','Essays'])
        journal['activity']['schema']='atlas-activity-record/v1'; journal['activity'].pop('requestDomains'); journal['activity']['requestHash']=old_hash
        self.store.path.write_text(json.dumps(raw), encoding='utf-8')
        raw_notes=json.loads(self.notes.path.read_bytes()); raw_notes['schema']='atlas-notes/v1'; raw_notes['items'][0].pop('domains')
        self.notes.path.write_text(json.dumps(raw_notes), encoding='utf-8')
        refs=ReferencesStore(self.root); refs.link(request['id'],note['id'],refs.list()['revision'])
        choices={'collection':{collection['id']:{'domains':['music','arts'],'tags':['Instrument']}}, 'journal':{request['id']:{'domains':['research'],'tags':['Essays']}}, 'note':{note['id']:{'domains':['arts'],'tags':['Composition']}}}
        revisions={'atlas':digest(self.store.path.read_bytes()),'notes':digest(self.notes.path.read_bytes())}
        return request,choices,revisions,refs

    def test_legacy_reads_stay_read_only_and_migration_preserves_non_taxonomy_evidence(self):
        request,choices,revisions,refs=self.legacy_fixture()
        before={name:path.read_bytes() for name,path in [('atlas',self.store.path),('notes',self.notes.path),('references',refs.path)]}
        self.assertEqual(['reading'],self.store.get('journal',request['id'])['item']['domains'])
        self.assertEqual(before['atlas'],self.store.path.read_bytes()); self.assertEqual(before['notes'],self.notes.path.read_bytes())
        migrated=migrate_taxonomy(self.root,choices,revisions)
        for name in ('atlas','notes'):
            self.assertEqual(before[name],Path(migrated['backups'][name]).read_bytes())
        old,new=json.loads(before['atlas']),json.loads(self.store.path.read_bytes())
        for entity in ('collection','journal'):
            for left,right in zip(old[entity],new[entity]):
                strip=lambda row:{k:v for k,v in row.items() if k not in ('domain','domains','tags')}
                self.assertEqual(strip(left),strip(right))
        stable=self.store.path.read_bytes(); replay=self.store.record_activity(request,migrated['revisions']['atlas'])
        self.assertTrue(replay['replayed']); self.assertEqual(stable,self.store.path.read_bytes())
        with self.assertRaises(ValidationError): self.store.record_activity({**request,'progressTo':3},replay['revision'])
        undo=self.store.undo_activity(request['id'],replay['revision'])
        self.assertEqual(1,undo['collection']['progress']['current'])
        self.assertEqual(['music','arts'],undo['collection']['domains'])
        self.assertEqual(before['references'],refs.path.read_bytes())

    def test_cas_missing_ids_invalid_choices_and_non_taxonomy_changes_are_refused(self):
        _,choices,revisions,_=self.legacy_fixture(); before=self.store.path.read_bytes(),self.notes.path.read_bytes()
        bad=deepcopy(choices);bad['note']={}
        with self.assertRaises(ValidationError):migrate_taxonomy(self.root,bad,revisions)
        bad=deepcopy(choices);next(iter(bad['journal'].values()))['tags']=['Research']
        with self.assertRaises(ValidationError):migrate_taxonomy(self.root,bad,revisions)
        with self.assertRaises(Conflict):migrate_taxonomy(self.root,choices,{**revisions,'atlas':'0'*64})
        self.assertEqual(before,(self.store.path.read_bytes(),self.notes.path.read_bytes()))
        raw=json.loads(before[0]);raw['collection'][0]['title']='  Preserve whitespace  '
        self.store.path.write_text(json.dumps(raw), encoding='utf-8');revisions['atlas']=digest(self.store.path.read_bytes())
        before=self.store.path.read_bytes(),self.notes.path.read_bytes()
        with self.assertRaisesRegex(ValidationError,'非领域/标签'):migrate_taxonomy(self.root,choices,revisions)
        self.assertEqual(before,(self.store.path.read_bytes(),self.notes.path.read_bytes()))
        self.assertFalse((self.data/'backups'/'taxonomy').exists())

    def test_rename_then_directory_fsync_failure_restores_both_original_files(self):
        _,choices,revisions,_=self.legacy_fixture();before=self.store.path.read_bytes(),self.notes.path.read_bytes()
        sync=Store._fsync_directory;calls=[0]
        def fail_after_rename(path):
            if Path(path).resolve()==self.data:
                calls[0]+=1
                if calls[0]==2:raise OSError('Synthetic fsync failure after notes rename')
            return sync(path)
        with patch.object(Store,'_fsync_directory',side_effect=fail_after_rename),self.assertRaisesRegex(OSError,'Synthetic fsync'):
            migrate_taxonomy(self.root,choices,revisions)
        self.assertEqual(4,calls[0]);self.assertEqual(before,(self.store.path.read_bytes(),self.notes.path.read_bytes()))

    def test_v2_explicit_and_inherited_domains_replay_after_reclassification(self):
        for explicit in (False,True):
            collection=self.create('collection',title='Example',domains=['reading'],progress={'current':0,'total':3,'unit':'minute'})
            request={'schema':'atlas-activity/v2','id':str(uuid.uuid4()),'collectionId':collection['id'],'date':'2026-01-07','text':'Example','mode':'progress','progressTo':1}
            if explicit:request['domains']=['reading']
            saved=self.store.record_activity(request,self.store.snapshot()['revision'])
            self.assertEqual(['reading'],saved['journal']['activity']['requestDomains'])
            self.create('note',content='Example',domains=['reading'])
            snapshot=self.store.snapshot();notes=self.notes.list()
            choices={entity:{row['id']:{'domains':['arts'],'tags':row['tags']} for row in rows} for entity,rows in [('collection',snapshot['collection']),('journal',snapshot['journal']),('note',notes['items'])]}
            migrated=migrate_taxonomy(self.root,choices,{'atlas':snapshot['revision'],'notes':notes['revision']})
            before=self.store.path.read_bytes();replay=self.store.record_activity(request,migrated['revisions']['atlas'])
            self.assertTrue(replay['replayed']);self.assertEqual(before,self.store.path.read_bytes())
            self.assertEqual(saved['journal']['activity'],replay['journal']['activity'])


if __name__=='__main__':
    unittest.main()
