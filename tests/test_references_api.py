"""HTTP reference writes share session/CSRF/revision rules and touch no endpoints."""
import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest
from urllib.parse import urlencode
import uuid
from app import make_server
from core.notes import NotesStore
from core.store import Store
PROJECT=Path(__file__).resolve().parents[1]

class ReferenceAPITests(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory(prefix='atlas-refs-http-');self.addCleanup(temp.cleanup)
        self.root=Path(temp.name);self.data=self.root/'data';config=self.root/'config.json';config.write_text('{"sources":[]}', encoding="utf-8")
        self.server=make_server(PROJECT,data_dir=self.data,config_path=config,appearance_path=self.root/'appearance.json')
        self.thread=threading.Thread(target=self.server.serve_forever,kwargs={'poll_interval':.01});self.thread.start();self.addCleanup(self.close)
        self.origin='http://127.0.0.1:'+str(self.server.server_port);self.token=self.request('GET','/api/session')[1]['token']
    def close(self):
        self.server.shutdown();self.server.server_close();self.thread.join(3);self.assertFalse(self.thread.is_alive())
    def request(self,method,path,payload=None,headers=None,auth=True):
        values={'Content-Type':'application/json'}
        if auth and method!='GET':values.update({'X-Atlas-Token':self.token,'Origin':self.origin})
        values.update(headers or {})
        conn=http.client.HTTPConnection('127.0.0.1',self.server.server_port,timeout=4)
        try:
            conn.request(method,path,body=json.dumps(payload).encode() if payload is not None else None,headers=values)
            res=conn.getresponse();raw=res.read();self.assertEqual('no-store',res.getheader('Cache-Control'));self.assertEqual('nosniff',res.getheader('X-Content-Type-Options'))
            return res.status,json.loads(raw)
        finally:conn.close()
    def seed(self):
        store=Store(PROJECT,data_dir=self.data);notes=NotesStore(PROJECT,data_dir=self.data)
        j=store.add('journal',{"domains": ["日常"], 'date':'2026-12-03','text':'开发','title':'日记'},store.snapshot()['revision'])['item']
        n=notes.add({"domains": ["日常"], 'content':'# 想法'},notes.list()['revision'])['item']
        return j,n
    def test_empty_read_and_bidirectional_mutations_keep_main_files_unchanged(self):
        status,empty=self.request('GET','/api/references');self.assertEqual(200,status);self.assertEqual([],empty['items']);self.assertFalse(self.data.exists())
        j,n=self.seed();before={name:(self.data/name).read_bytes() for name in ['atlas.json','notes.json']}
        body={'journalId':j['id'],'noteId':n['id'],'revision':empty['revision']}
        status,linked=self.request('POST','/api/references',body);self.assertEqual(200,status);self.assertTrue(linked['changed'])
        for key,value in [('journal_id',j['id']),('note_id',n['id'])]:
            status,listed=self.request('GET','/api/references?'+urlencode({key:value}));self.assertEqual(200,status);self.assertEqual(1,len(listed['items']));self.assertEqual([],listed['items'][0]['missing'])
            self.assertEqual(j['date'],listed['items'][0]['journal']['date']);self.assertIsNone(listed['items'][0]['journal']['durationMinutes'])
        body['revision']=linked['revision'];status,same=self.request('POST','/api/references',body);self.assertEqual(200,status);self.assertFalse(same['changed'])
        status,removed=self.request('DELETE','/api/references',body);self.assertEqual(200,status);self.assertTrue(removed['changed'])
        self.assertEqual([],self.request('GET','/api/references')[1]['items']);self.assertEqual(before,{name:(self.data/name).read_bytes() for name in before})
    def test_timeline_projection_returns_current_durations_without_writing_endpoints(self):
        j,n=self.seed();body={'journalId':j['id'],'noteId':n['id'],'revision':self.request('GET','/api/references')[1]['revision']}
        status,linked=self.request('POST','/api/references',body);self.assertEqual(200,status)
        raw=(self.data/'references.json').read_bytes();store=Store(PROJECT,data_dir=self.data)
        for duration in [25+15/60,0,None]:
            store.update('journal',j['id'],{'durationMinutes':duration},store.snapshot()['revision'])
            before={name:(self.data/name).read_bytes() for name in ['atlas.json','notes.json']}
            status,listed=self.request('GET','/api/references?'+urlencode({'note_id':n['id']}));self.assertEqual(200,status)
            self.assertEqual(duration,listed['items'][0]['journal']['durationMinutes']);self.assertEqual(linked['revision'],listed['revision'])
            self.assertEqual(before,{name:(self.data/name).read_bytes() for name in before});self.assertEqual(raw,(self.data/'references.json').read_bytes())
    def test_session_origin_shape_revision_and_endpoint_guards(self):
        j,n=self.seed();revision=self.request('GET','/api/references')[1]['revision'];body={'journalId':j['id'],'noteId':n['id'],'revision':revision}
        for headers,auth in [({},False),({'Origin':'https://evil.test'},True),({'X-Atlas-Token':'bad'},True)]:
            self.assertEqual(403,self.request('POST','/api/references',body,headers=headers,auth=auth)[0])
        self.assertEqual(403,self.request('GET','/api/references',headers={'Host':'evil.test'})[0])
        for bad in [{},dict(body,progress=3),dict(body,revision=1),dict(body,noteId='bad')]:
            self.assertEqual(400,self.request('POST','/api/references',bad)[0])
        self.assertEqual(400,self.request('GET','/api/references?q=unknown')[0])
        self.assertEqual(404,self.request('POST','/api/references',dict(body,noteId=str(uuid.uuid4())))[0])
        status,saved=self.request('POST','/api/references',body);self.assertEqual(200,status)
        self.assertEqual(409,self.request('DELETE','/api/references',body)[0])
        self.assertEqual(1,len(self.request('GET','/api/references')[1]['items']))
        self.assertFalse((self.data/'reviews.json').exists());self.assertFalse((self.root/'appearance.json').exists())

if __name__=='__main__':unittest.main()
