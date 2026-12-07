from external_fixture import activity_export
"""Reference joins are isolated from endpoints and activity statistics."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest import mock
import uuid
from core.notes import NotesStore
from core.references import ReferencesStore
from core.review import ReviewStore, review_summary
from core.sources import Sources
from core.store import Conflict, NotFound, Store, ValidationError, digest
PROJECT=Path(__file__).resolve().parents[1]

class ReferencesTests(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory(prefix='atlas-refs-test-');self.addCleanup(temp.cleanup)
        self.root=Path(temp.name);self.data=self.root/'data';self.config=self.root/'config.json';self.config.write_text('{"sources":[]}', encoding="utf-8")
        self.store=Store(PROJECT,data_dir=self.data);self.notes=NotesStore(PROJECT,data_dir=self.data)
        self.refs=ReferencesStore(PROJECT,data_dir=self.data,config_path=self.config)
    def journal(self,title='开发记录',duration=60):
        return self.store.add('journal',{"domains": ["日常"], 'date':'2026-12-03','text':'实际开发','title':title,'durationMinutes':duration},self.store.snapshot()['revision'])['item']
    def note(self,title='一个想法'):
        return self.notes.add({"domains": ["日常"], 'title':title,'content':'# 原文\n\n保持 Markdown。'},self.notes.list()['revision'])['item']
    def revision(self):return self.refs.list()['revision']
    def protected(self):
        return {n:(self.data/n).read_bytes() if (self.data/n).exists() else None for n in ['atlas.json','notes.json','reviews.json']}
    def test_empty_read_and_invalid_filters_never_create_files(self):
        self.assertEqual({'items':[],'revision':digest(b'')},self.refs.list())
        self.assertEqual([],self.refs.list(journal_id=str(uuid.uuid4()),note_id=str(uuid.uuid4()))['items'])
        for args in [{'journal_id':'bad'},{'note_id':'bad'}]:
            with self.assertRaises(ValidationError):self.refs.list(**args)
        self.assertFalse(self.data.exists())
    def test_many_to_many_directions_and_fresh_titles_without_endpoint_writes(self):
        j1,j2=self.journal('前端'),self.journal('后端');n1,n2=self.note('界面'),self.note('接口')
        ReviewStore(PROJECT,data_dir=self.data).save('day','2026-12-03','原始复盘',digest(b''))
        before=self.protected();stats=review_summary(self.store,Sources(self.root),'day','2026-12-03')
        with mock.patch.object(self.refs.sources,'scan',side_effect=AssertionError('own refs cannot scan sources')):
            for j,n in [(j1,n1),(j1,n2),(j2,n1)]:self.assertTrue(self.refs.link(j['id'],n['id'],self.revision())['changed'])
            self.assertEqual({n1['id'],n2['id']},{x['noteId'] for x in self.refs.list(journal_id=j1['id'])['items']})
            self.assertEqual({j1['id'],j2['id']},{x['journalId'] for x in self.refs.list(note_id=n1['id'])['items']})
        self.assertEqual(before,self.protected());self.assertEqual(stats,review_summary(self.store,Sources(self.root),'day','2026-12-03'))
        raw=json.loads(self.refs.path.read_text(encoding="utf-8"));self.assertEqual({'schema','items'},set(raw))
        self.assertTrue(all(set(x)=={'journalId','noteId','created_at'} for x in raw['items']))
        self.store.update('journal',j1['id'],{'title':'更名'},self.store.snapshot()['revision'])
        rev=self.revision();self.assertEqual('更名',self.refs.list(journal_id=j1['id'])['items'][0]['journal']['title']);self.assertEqual(rev,self.revision())
    def test_timeline_summary_keeps_actual_date_known_zero_and_unknown_duration(self):
        n=self.note();journals=[self.journal('精确时长',25+15/60),self.journal('零分钟',0),self.journal('未记录',None)]
        legacy=self.store.add('journal',{'domains':['general'],'date':'2026-11-29','text':'旧记录未写时长'},self.store.snapshot()['revision'])['item'];journals.append(legacy)
        before=self.protected()
        for journal in journals:self.refs.link(journal['id'],n['id'],self.revision())
        raw=self.refs.path.read_bytes();revision=self.revision()
        summaries={edge['journalId']:edge['journal'] for edge in self.refs.list(note_id=n['id'])['items']}
        for journal in journals:
            summary=summaries[journal['id']]
            self.assertEqual(journal['date'],summary['date'])
            self.assertEqual(journal.get('durationMinutes'),summary['durationMinutes'])
            self.assertNotIn('created_at',summary)
        self.assertEqual(before,self.protected());self.assertEqual(raw,self.refs.path.read_bytes());self.assertEqual(revision,self.revision())
        self.assertTrue(all(set(edge)=={'journalId','noteId','created_at'} for edge in json.loads(raw)['items']))
    def test_idempotency_stale_revision_and_backup_bytes(self):
        j,n=self.journal(),self.note();first=self.refs.link(j['id'],n['id'],self.revision())
        raw=self.refs.path.read_bytes();mtime=self.refs.path.stat().st_mtime_ns
        same=self.refs.link(j['id'],n['id'],first['revision']);self.assertFalse(same['changed']);self.assertEqual(first,same|{'changed':True})
        self.assertEqual(raw,self.refs.path.read_bytes());self.assertEqual(mtime,self.refs.path.stat().st_mtime_ns);self.assertFalse((self.data/'backups/references').exists())
        with self.assertRaises(Conflict):self.refs.link(j['id'],n['id'],digest(b''))
        removed=self.refs.unlink(j['id'],n['id'],same['revision']);self.assertTrue(removed['changed'])
        backups=list((self.data/'backups/references').glob('*.json'));self.assertEqual(1,len(backups));self.assertEqual(raw,backups[0].read_bytes())
        raw=self.refs.path.read_bytes();self.assertFalse(self.refs.unlink(j['id'],n['id'],removed['revision'])['changed']);self.assertEqual(raw,self.refs.path.read_bytes());self.assertEqual(1,len(list((self.data/'backups/references').glob('*.json'))))
    def test_invalid_or_missing_endpoints_do_not_make_edges(self):
        j,n=self.journal(),self.note();before=self.protected();rev=self.revision()
        for jid,nid in [(str(uuid.uuid4()),n['id']),(j['id'],str(uuid.uuid4())),('custom:missing',n['id'])]:
            with self.assertRaises(NotFound):self.refs.link(jid,nid,rev)
        for jid in [None,True,{},'', 'bad', ':bad', 'bad:', 'bad\x00:id', '\ud800:id']:
            with self.assertRaises(ValidationError):self.refs.link(jid,n['id'],rev)
        self.assertFalse(self.refs.path.exists());self.assertEqual(before,self.protected())
    def test_missing_endpoint_stubs_are_read_only_and_still_unlinkable(self):
        j,n=self.journal(),self.note();linked=self.refs.link(j['id'],n['id'],self.revision())
        self.store.delete('journal',j['id'],self.store.snapshot()['revision']);self.notes.delete(n['id'],self.notes.list()['revision'])
        before=self.protected();raw=self.refs.path.read_bytes();edge=self.refs.list(note_id=n['id'])['items'][0]
        self.assertEqual(['journal','note'],edge['missing']);self.assertTrue(edge['journal']['missing']);self.assertTrue(edge['note']['missing'])
        self.assertFalse(self.refs.link(j['id'],n['id'],linked['revision'])['changed']);self.assertEqual(raw,self.refs.path.read_bytes())
        self.refs.unlink(j['id'],n['id'],self.revision());self.assertEqual([],self.refs.list()['items']);self.assertEqual(before,self.protected())
    def test_external_readonly_activity_stable_id_and_five_minute_gate(self):
        exports=self.root/'exports';exports.mkdir()
        self.config.write_text(json.dumps({'sources':[{'id':'custom-memory','domain':'memory','format':'json_export','root':str(exports),'glob':'*.json','enabled':True,'adapter':'activity_export','minimum_minutes':5.000001,'schema_version':'atlas-activity-export/v1'}]}), encoding="utf-8")
        session=lambda id,ms:{'id':id,'activity':'review','started_at':'2026-12-03T10:00:00Z','date':'2026-12-03','duration_ms':ms,'status':'paused'}
        path=exports/'activities.json';path.write_text(json.dumps(activity_export([session('short',300000),session('valid',300001)])), encoding="utf-8")
        n=self.note();before=path.read_bytes();protected=self.protected()
        with self.assertRaises(NotFound):self.refs.link('custom-memory:short',n['id'],self.revision())
        edge=self.refs.link('custom-memory:valid',n['id'],self.revision())['item'];self.assertTrue(edge['journal']['readonly']);self.assertFalse(edge['journal']['missing'])
        self.assertEqual(300001/60000,edge['journal']['durationMinutes']);self.assertEqual('2026-12-03',edge['journal']['date'])
        self.assertEqual(protected,self.protected());self.assertEqual(before,path.read_bytes());self.assertFalse((self.data/'atlas.json').exists())
        path.unlink();self.assertEqual(['journal'],self.refs.list(note_id=n['id'])['items'][0]['missing']);self.refs.unlink('custom-memory:valid',n['id'],self.revision())
    def test_conflicting_writers_preserve_existing_edge(self):
        j=self.journal();notes=[self.note('一'),self.note('二')];rev=self.revision()
        def link(n):
            try:return self.refs.link(j['id'],n['id'],rev)
            except Conflict:return 'conflict'
        with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(link,notes))
        self.assertEqual(1,results.count('conflict'));self.assertEqual(1,len(self.refs.list()['items']))
        remaining=next(n for n in notes if n['id'] not in {x['noteId'] for x in self.refs.list()['items']});self.refs.link(j['id'],remaining['id'],self.revision());self.assertEqual(2,len(self.refs.list()['items']))
    def test_corruption_symlink_and_failed_replace_preserve_file(self):
        j,n=self.journal(),self.note();linked=self.refs.link(j['id'],n['id'],self.revision());raw=self.refs.path.read_bytes()
        with mock.patch('core.references.os.replace',side_effect=OSError('injected')):
            with self.assertRaises(OSError):self.refs.unlink(j['id'],n['id'],linked['revision'])
        self.assertEqual(raw,self.refs.path.read_bytes());self.assertFalse(list(self.data.glob('.references-*.tmp')))
        broken=json.loads(raw);broken['items'].append(broken['items'][0]);self.refs.path.write_text(json.dumps(broken), encoding="utf-8");bad=self.refs.path.read_bytes()
        with self.assertRaises(ValidationError):self.refs.list()
        self.assertEqual(bad,self.refs.path.read_bytes())
        self.refs.path.unlink()
        try:
            self.refs.path.symlink_to(self.root/'missing')
        except OSError as exc:
            if getattr(exc, 'winerror', None) == 1314: self.skipTest('Windows account lacks symlink creation privilege')
            raise
        with self.assertRaises(ValidationError):self.refs.list()
        self.assertTrue(self.refs.path.is_symlink())
    def test_limit_and_new_file_symlink_race_do_not_overwrite(self):
        j,n1,n2=self.journal(),self.note('一'),self.note('二')
        linked=self.refs.link(j['id'],n1['id'],self.revision());raw=self.refs.path.read_bytes()
        with mock.patch('core.references.MAX_REFERENCES',1):
            with self.assertRaises(ValidationError):self.refs.link(j['id'],n2['id'],linked['revision'])
        self.assertEqual(raw,self.refs.path.read_bytes())
        self.refs.path.unlink();before=self.protected()
        def appear():
            try:
                self.refs.path.symlink_to(self.root/'missing-target')
            except OSError as exc:
                if getattr(exc, 'winerror', None) == 1314: self.skipTest('Windows account lacks symlink creation privilege')
                raise
            return '2026-12-03T10:00:00.000000Z'
        with mock.patch('core.references.now',side_effect=appear):
            with self.assertRaises(Conflict):self.refs.link(j['id'],n1['id'],digest(b''))
        self.assertTrue(self.refs.path.is_symlink());self.assertFalse(list(self.data.glob('.references-*.tmp')))
        self.assertEqual(before,self.protected())
    def test_cli_contract_and_main_file_byte_guards(self):
        j,n=self.journal(),self.note();before=self.protected()
        def call(*args):
            r=subprocess.run([sys.executable,str(PROJECT/'cli.py'),'--data-dir',str(self.data),'--config',str(self.config),*args],capture_output=True,text=True,timeout=10, encoding="utf-8")
            self.assertEqual(0,r.returncode,r.stderr+r.stdout);return json.loads(r.stdout)
        first=call('references','--note-id',n['id']);linked=call('link-note','--journal-id',j['id'],'--note-id',n['id'],'--revision',first['revision'])
        self.assertEqual(j['id'],call('references','--note-id',n['id'])['items'][0]['journalId'])
        self.assertTrue(call('unlink-note','--journal-id',j['id'],'--note-id',n['id'],'--revision',linked['revision'])['changed']);self.assertEqual(before,self.protected())
if __name__=='__main__':unittest.main()
