"""Portable runtime, LAN boundary and PWA behaviour on synthetic data only."""
import http.client
import json
import math
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

from app import make_server
from core.runtime_state import ActivityClock
from core.platform_io import fsync_directory
from core.settings import load_config
from core.store import Store
from core.sources import Sources
from core.views import journal_view

PROJECT = Path(__file__).resolve().parents[1]


class ClockTests(unittest.TestCase):
    def test_background_age_does_not_extend_real_activity(self):
        now = [0]
        clock = ActivityClock(600, clock=lambda:now[0])
        for value in (20,200,599):
            now[0]=value;clock.note(value)
        now[0]=600;self.assertTrue(clock.expired())
        clock.note(0);self.assertFalse(clock.expired())
        for value in (True,-1,float('nan'),float('inf')):
            with self.assertRaises(ValueError):clock.note(value)
        now[0]=1199;self.assertFalse(clock.expired());now[0]=1200;self.assertTrue(clock.expired())

    def test_directory_sync_is_optional_only_on_windows(self):
        with patch('core.platform_io.os.name','nt'), patch('core.platform_io.os.open') as opened:
            fsync_directory('.');opened.assert_not_called()

    def test_windows_sidecar_locks_the_first_byte_and_waits_for_a_conflict(self):
        from core.platform_io import lock_file
        from types import SimpleNamespace
        attempts=[]
        def locking(fd, mode, length):
            attempts.append((os.lseek(fd,0,os.SEEK_CUR),mode,length))
            if len(attempts)==1:raise OSError('locked')
        with tempfile.TemporaryFile('a+b') as handle:
            module=SimpleNamespace(locking=locking,LK_NBLCK=2)
            with patch('core.platform_io.os.name','nt'), patch.dict(sys.modules,{'msvcrt':module}), patch('core.platform_io.time.sleep'):
                lock_file(handle)
            self.assertEqual([(0,2,1),(0,2,1)],attempts)
            handle.seek(0);self.assertEqual(b'\0',handle.read())

    def test_timezone_and_new_default_are_explicit(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);self.assertEqual('UTC',load_config(root)['timezone'])
            (root/'config.json').write_text('{"timezone":"Asia/Tokyo","sources":[]}', encoding="utf-8")
            self.assertEqual('Asia/Tokyo',load_config(root)['timezone'])
            (root/'config.json').write_text('{"timezone":"not/a/zone"}', encoding="utf-8")
            with self.assertRaises(ValueError):load_config(root)

    def test_generic_activity_zero_and_unknown_are_not_a_private_five_minute_rule(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);exports=root/'exports';exports.mkdir()
            config=root/'config.json';config.write_text(json.dumps({'sources':[{'id':'timer','root':str(exports),'enabled':True,'format':'json_export','adapter':'activity_export'}]}), encoding="utf-8")
            payload={'schema':'atlas-activity-export/v1','activities':[{'id':'zero','title':'A moment','date':'2026-12-01','durationMinutes':0},{'id':'unknown','title':'Untimed','date':'2026-12-01','durationMinutes':None},{'id':'short','title':'Practice','date':'2026-12-01','durationMinutes':2}]}
            file=exports/'activities.json';file.write_text(json.dumps(payload), encoding="utf-8");before=file.read_bytes()
            items=journal_view(Store(root),Sources(root))['items']
            self.assertEqual(3,len(items));self.assertEqual({None,0,120000},{item['duration_ms'] for item in items});self.assertEqual(before,file.read_bytes());self.assertFalse((root/'data').exists())


class TLSDeadlineTests(unittest.TestCase):
    def test_stalled_tls_handshake_is_bounded_before_handler_setup(self):
        import socket
        import time
        entered=threading.Event();timeouts=[]
        class HeldHandshake:
            def wrap_socket(self, connection, server_side):
                timeouts.append(connection.gettimeout());entered.set()
                connection.recv(1)  # Stand in for a peer that never begins TLS.
                raise AssertionError('The held socket should time out.')
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);config=root/'config.json';config.write_text('{"sources":[]}', encoding="utf-8")
            server=make_server(PROJECT,data_dir=root/'data',config_path=config,tls_context=HeldHandshake(),scheme='https')
            thread=threading.Thread(target=server.serve_forever,kwargs={'poll_interval':.01},daemon=True);thread.start()
            peer=socket.create_connection(('127.0.0.1',server.server_port),timeout=2)
            try:
                self.assertTrue(entered.wait(1));started=time.monotonic()
                server.shutdown();thread.join(timeout=3)
                self.assertFalse(thread.is_alive());self.assertLess(time.monotonic()-started,3)
                self.assertEqual([2],timeouts);self.assertFalse((root/'data').exists())
            finally:
                peer.close();server.server_close()


class RuntimeHTTPTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup);self.root=Path(self.temp.name);self.config=self.root/'config.json';self.config.write_text('{"timezone":"Asia/Tokyo","sources":[]}', encoding="utf-8")
        self.now=[0];self.clock=ActivityClock(600,clock=lambda:self.now[0])
        self.server=make_server(PROJECT,data_dir=self.root/'data',config_path=self.config,lan=True,allowed_hosts={'atlas.test'},pairing_key='a-test-only-pairing-code',activity_clock=self.clock)
        self.server.RequestHandlerClass.remote_client=lambda self:True
        self.thread=threading.Thread(target=self.server.serve_forever,kwargs={'poll_interval':.01},daemon=True);self.thread.start();self.addCleanup(self.close);self.cookie=''
    def close(self):
        self.server.shutdown();self.server.server_close();self.thread.join(timeout=3);self.assertFalse(self.thread.is_alive())
    def request(self,path,method='GET',body=None,headers=None):
        connection=http.client.HTTPConnection('127.0.0.1',self.server.server_port,timeout=3)
        try:
            extra={'Host':f'atlas.test:{self.server.server_port}'}
            if self.cookie:extra['Cookie']=self.cookie
            extra.update(headers or {})
            connection.request(method,path,json.dumps(body) if body is not None else None,extra);response=connection.getresponse();raw=response.read();return response.status,raw,dict(response.getheaders())
        finally:connection.close()
    def pair(self):
        status,raw,headers=self.request('/pair?key=a-test-only-pairing-code');self.assertEqual(303,status);self.cookie=headers['Set-Cookie'].split(';')[0];self.assertIn('HttpOnly',headers['Set-Cookie']);self.assertIn('SameSite=Strict',headers['Set-Cookie']);return self.request('/api/session')
    def test_pairing_cookie_host_origin_csrf_and_no_remote_local_file_open(self):
        self.assertEqual(401,self.request('/api/journal')[0]);status,body,_=self.request('/');self.assertEqual(401,status);self.assertIn(b'Pair this device',body)
        self.assertEqual(403,self.request('/pair?key=wrong')[0]);status,raw,_=self.pair();self.assertEqual(200,status);token=json.loads(raw)['token'];origin=f'http://atlas.test:{self.server.server_port}'
        self.assertEqual(403,self.request('/api/journal',headers={'Host':'evil.test:123'})[0])
        auth={'Origin':origin,'Content-Type':'application/json','X-Atlas-Token':token}
        self.assertEqual(403,self.request('/api/preferences','PUT',{'language':'en'},{**auth,'Origin':'https://evil.test'})[0])
        self.assertEqual(403,self.request('/api/preferences','PUT',{'language':'en'},{**auth,'X-Atlas-Token':'wrong'})[0])
        self.assertEqual(200,self.request('/api/preferences','PUT',{'language':'en'},auth)[0])
        self.assertEqual(400,self.request('/api/open-link','POST',{'uri':'https://example.org'},auth)[0]);self.assertFalse((self.root/'data/atlas.json').exists())
    def test_pwa_assets_are_public_but_private_api_never_cached_or_exposed(self):
        status,raw,headers=self.request('/manifest.webmanifest');self.assertEqual(200,status);manifest=json.loads(raw);self.assertEqual('standalone',manifest['display']);self.assertEqual('/',manifest['start_url']);self.assertNotIn('key',raw.decode())
        for path in ['/icons/icon-192.png','/icons/icon-512.png','/icons/apple-touch-icon.png']:
            status,raw,_=self.request(path);self.assertEqual(200,status);self.assertTrue(raw.startswith(b'\x89PNG'))
        status,raw,_=self.request('/service-worker.js');self.assertEqual(200,status);self.assertNotIn(b'caches.open',raw);self.assertNotIn(b'cache.put',raw)
        self.assertEqual(401,self.request('/api/session')[0]);self.pair();status,raw,headers=self.request('/api/journal');self.assertEqual(200,status);self.assertEqual('no-store',headers['Cache-Control'])
        status,raw,_=self.request('/');self.assertIn(b'content="Asia/Tokyo"',raw);self.assertIn(b'name="atlas-mode" content="lan"',raw)
    def test_polling_does_not_keep_process_active(self):
        self.pair();self.now[0]=100;self.request('/api/journal',headers={'X-Atlas-Activity-Age':'100'});self.now[0]=600;self.assertTrue(self.clock.expired())
        token=json.loads(self.request('/api/session')[1])['token'];origin=f'http://atlas.test:{self.server.server_port}'
        self.assertEqual(200,self.request('/api/runtime/activity','POST',{'age':0},{'Origin':origin,'X-Atlas-Token':token})[0]);self.assertFalse(self.clock.expired())


if __name__=='__main__':unittest.main()
