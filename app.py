#!/usr/bin/env python3
"""Window-owned local server. UI and CLI use the same Store."""
from __future__ import annotations

import argparse
import html
import ipaddress
import re
import webbrowser
from datetime import datetime
from zoneinfo import ZoneInfo
from http.cookies import SimpleCookie
import json
import os
from pathlib import Path
import secrets
import signal
import socket
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, unquote, urlsplit

from core.store import Store, decode_json
from core.sources import Sources
from core.views import journal_view
from core.review import ReviewStore, review_summary
from core.notes import NotesStore
from core.references import ReferencesStore
from core.name_sorting import title_sort_key
from core.preferences import Preferences
from core.settings import load_config
from core.runtime_state import ActivityClock

ROOT = Path(__file__).resolve().parent
from shared_ui import appearance as shared_appearance


def open_link(uri):
    """Open a validated document locally, never execute apps or commands."""
    if not isinstance(uri, str) or not uri or len(uri) > 8192 or any(ord(c) < 32 for c in uri):
        raise ValueError('Invalid link.')
    parsed = urlsplit(uri)
    if parsed.scheme in ('http', 'https'):
        if not parsed.hostname:
            raise ValueError('Web link needs a host.')
        if not webbrowser.open(uri):
            raise ValueError('The browser could not open this link.')
        return {'opened': True}
    if parsed.scheme == 'file' and parsed.netloc not in ('', 'localhost'):
        raise ValueError('Remote file locations cannot be opened.')
    raw = unquote(parsed.path) if parsed.scheme == 'file' else uri
    if os.name == 'nt' and re.match(r'^/[A-Za-z]:/', raw):
        raw = raw[1:]
    if raw.startswith(('\\\\', '//')):
        raise ValueError('Remote file locations cannot be opened.')
    path = Path(raw).expanduser()
    if not path.is_absolute() or not path.is_file() or path.suffix.casefold() not in {'.md', '.txt', '.pdf', '.docx', '.xlsx', '.pptx', '.png', '.jpg', '.jpeg', '.webp', '.mp3', '.m4a', '.wav', '.mp4', '.mov', '.json', '.epub'}:
        raise ValueError('Choose an existing local document or media file.')
    try:
        if os.name == 'nt':
            os.startfile(str(path.resolve()))
        else:
            subprocess.run(['open' if sys.platform == 'darwin' else 'xdg-open', str(path.resolve())], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=3, check=True)
    except (OSError, subprocess.SubprocessError) as exc:
        raise ValueError('The system could not open this file.') from exc
    return {'opened': True}


class AtlasHTTPServer(HTTPServer):
    def get_request(self):
        connection, address = super().get_request()
        # Bound both HTTP header reads and optional TLS handshakes. An idle
        # connection must never prevent the inactivity deadline from running.
        connection.settimeout(2)
        context = getattr(self, 'tls_context', None)
        if context is not None:
            try:
                connection = context.wrap_socket(connection, server_side=True)
            except Exception:
                connection.close()
                raise
        return connection, address


def make_server(project=ROOT, port=0, data_dir=None, config_path=None, appearance_path=None, preview=False, *, host='127.0.0.1', allowed_hosts=None, lan=False, pairing_key=None, activity_clock=None, scheme='http', timezone_name=None, tls_context=None):
    project = Path(project)
    store, sources = Store(project, data_dir=data_dir), Sources(project, config_path)
    reviews = ReviewStore(project, data_dir=data_dir, config_path=config_path)
    notes = NotesStore(project, data_dir=data_dir)
    references = ReferencesStore(project, data_dir=data_dir, config_path=config_path, store=store, notes=notes, sources=sources)
    preferences = Preferences(project, data_dir=data_dir)
    token = secrets.token_urlsafe(32)
    cookie_secret = secrets.token_urlsafe(32)
    pairing_key = pairing_key or secrets.token_urlsafe(24)
    activity_clock = activity_clock or ActivityClock()
    timezone_name = timezone_name or load_config(project, config_path)['timezone']
    ZoneInfo(timezone_name)
    appearance_path = Path(appearance_path) if appearance_path is not None else store.data_dir / 'appearance.json'
    hosts = {'127.0.0.1', 'localhost', '::1'} | set(allowed_hosts or [])
    if host not in ('0.0.0.0', '::'):
        hosts.add(host)


    class Handler(BaseHTTPRequestHandler):
        def setup(self):
            self.request.settimeout(1.0)
            super().setup()

        def log_message(self, *_):
            pass

        def reply(self, value, status=200, content_type='application/json; charset=utf-8'):
            raw = value if isinstance(value, bytes) else json.dumps(value, ensure_ascii=False, default=str, allow_nan=False).encode()
            self.send_response(status)
            self.send_header('Content-Type', content_type)
            self.send_header('Content-Length', str(len(raw)))
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
            self.send_header('Referrer-Policy', 'no-referrer')
            self.end_headers()
            self.wfile.write(raw)

        def authority(self):
            raw = self.headers.get('Host', '')
            try:
                parsed = urlsplit('//' + raw)
                if parsed.username or parsed.password or parsed.path or parsed.query or parsed.fragment or parsed.hostname not in hosts or parsed.port != self.server.server_port:
                    return None
            except ValueError:
                return None
            return raw

        def remote_client(self):
            try:
                return not ipaddress.ip_address(self.client_address[0]).is_loopback
            except ValueError:
                return True

        def trusted(self, mutation=False, pairing=False):
            authority = self.authority()
            if authority is None:
                self.reply({'error': 'Host is not registered for this local Atlas server.'}, 403)
                return False
            if lan and self.remote_client() and not pairing:
                cookies = SimpleCookie()
                try:
                    cookies.load(self.headers.get('Cookie', ''))
                except Exception:
                    pass
                supplied = cookies.get('atlas_session')
                if supplied is None or not secrets.compare_digest(supplied.value, cookie_secret):
                    if self.command == 'GET' and urlsplit(self.path).path in ('/', '/index.html'):
                        page = ('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Atlas</title><link rel="stylesheet" href="/static/pair.css"><body><main><h1>Atlas</h1><h2>Pair this device · 连接设备</h2><p>Enter the pairing code shown by the launcher.<br>输入启动器显示的配对码。</p><form action="/pair" method="get"><label>Pairing code <input name="key" required autocomplete="off" autocapitalize="off" spellcheck="false"></label><button type="submit">Connect · 连接</button></form></main></body></html>').encode('utf-8')
                        self.reply(page, 401, 'text/html; charset=utf-8')
                    else:
                        self.reply({'error': 'Open the pairing link shown by the Atlas launcher.'}, 401)
                    return False
            origin = self.headers.get('Origin')
            if origin and origin != scheme + '://' + authority:
                self.reply({'error': 'Request origin is not allowed.'}, 403)
                return False
            if mutation and self.headers.get('X-Atlas-Token') != token:
                self.reply({'error': 'Invalid session. Reopen Atlas and try again.'}, 403)
                return False
            if not pairing:
                age = self.headers.get('X-Atlas-Activity-Age')
                if age is not None:
                    try:
                        activity_clock.note(float(age))
                    except (ValueError, OverflowError):
                        pass
                elif mutation and not self.path.startswith('/api/runtime/'):
                    activity_clock.note()
            return True

        def error(self, exc):
            name = type(exc).__name__.casefold()
            status = 409 if 'conflict' in name else 404 if 'notfound' in name or isinstance(exc, FileNotFoundError) else 400
            self.reply({'error': str(exc), 'type': name}, status)

        def do_GET(self):
            uri = urlsplit(self.path)
            if uri.path == '/pair':
                if not self.trusted(pairing=True):
                    return
                supplied = parse_qs(uri.query).get('key', [''])[0]
                if not supplied or not secrets.compare_digest(supplied, pairing_key):
                    self.reply({'error': 'Invalid pairing link.'}, 403)
                    return
                self.send_response(303)
                self.send_header('Location', '/')
                self.send_header('Set-Cookie', 'atlas_session=' + cookie_secret + '; HttpOnly; SameSite=Strict; Path=/' + ('; Secure' if scheme == 'https' else ''))
                self.send_header('Cache-Control', 'no-store')
                self.send_header('Referrer-Policy', 'no-referrer')
                self.send_header('Content-Length', '0')
                self.end_headers()
                activity_clock.note()
                return
            if not self.trusted(pairing=uri.path in ('/manifest.webmanifest', '/service-worker.js', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png', '/static/pair.css')):
                return
            query = {key: values if key in ('tag', 'status', 'kind', 'domain') else values[0]
                     for key, values in parse_qs(uri.query).items()}
            try:
                if uri.path == '/api/runtime':
                    self.reply({'isLAN': bool(lan), 'idleTimeout': activity_clock.timeout, 'timezone': timezone_name, 'secure': scheme == 'https'})
                elif uri.path == '/manifest.webmanifest':
                    self.reply({'name':'Atlas', 'short_name':'Atlas', 'id':'/', 'start_url':'/', 'scope':'/', 'display':'standalone', 'background_color':'#f7f5ed', 'theme_color':'#f7f5ed', 'icons':[{'src':'/icons/icon-192.png','sizes':'192x192','type':'image/png','purpose':'any maskable'},{'src':'/icons/icon-512.png','sizes':'512x512','type':'image/png','purpose':'any maskable'}]}, content_type='application/manifest+json; charset=utf-8')
                elif uri.path == '/service-worker.js':
                    self.reply((project/'static/service-worker.js').read_bytes(), content_type='text/javascript; charset=utf-8')
                elif uri.path in ('/icons/icon-192.png','/icons/icon-512.png','/icons/apple-touch-icon.png'):
                    self.reply((project/'static'/uri.path.lstrip('/')).read_bytes(), content_type='image/png')
                elif uri.path == '/api/session':
                    self.reply({'token': token})
                elif uri.path == '/api/preferences':
                    self.reply(preferences.get())
                elif uri.path == '/api/appearance':
                    self.reply({'ok': True, 'settings': shared_appearance.read_settings(path=appearance_path)})
                elif uri.path in ('/shared-ui/appearance.js', '/shared-ui/appearance.css', '/shared-ui/tag-input.js', '/shared-ui/tag-input.css', '/shared-ui/search.js'):
                    name = uri.path.rsplit('/', 1)[-1]
                    self.reply(shared_appearance.asset(name), content_type=shared_appearance.ASSET_MIME[name])
                elif uri.path == '/api/references':
                    if set(query) - {'journal_id', 'note_id'}:
                        raise ValueError('引用筛选仅支持 journal_id、note_id。')
                    self.reply(references.list(journal_id=query.get('journal_id'), note_id=query.get('note_id')))
                elif uri.path == '/api/notes':
                    self.reply(notes.list(q=query.get('q', ''), tags=query.get('tag', []), order=query.get('order', 'desc')))
                elif uri.path.startswith('/api/notes/'):
                    parts = uri.path.strip('/').split('/')
                    if len(parts) == 4 and parts[3] == 'export':
                        result = notes.export_markdown(unquote(parts[2]))
                        self.reply(result['markdown'].encode('utf-8'), content_type='text/markdown; charset=utf-8')
                    elif len(parts) == 3:
                        self.reply(notes.get(unquote(parts[2])))
                    else:
                        raise FileNotFoundError('便签入口不存在。')
                elif uri.path == '/api/sources':
                    self.reply(sources.scan(query))
                elif uri.path == '/api/import/schema':
                    self.reply((project / 'docs/atlas-import.schema.json').read_bytes(), content_type='application/schema+json; charset=utf-8')
                elif uri.path == '/api/activity/schema':
                    self.reply((project / 'docs/atlas-activity.schema.json').read_bytes(), content_type='application/schema+json; charset=utf-8')
                elif uri.path == '/api/review/summary':
                    self.reply(review_summary(store, sources, query.get('period', 'week'), query.get('anchor') or datetime.now(ZoneInfo(timezone_name)).date().isoformat()))
                elif uri.path == '/api/review/reflection':
                    self.reply(reviews.get(query.get('period', 'week'), query.get('anchor') or datetime.now(ZoneInfo(timezone_name)).date().isoformat()))
                elif uri.path == '/api/taxonomy':
                    data = store.snapshot()
                    items = data['collection'] + data['journal'] + notes.list()['items']
                    self.reply({'kinds': sorted({item['kind'] for item in data['collection']}),
                                'tags': sorted({tag for item in items for tag in item['tags']}),
                                'domains': sorted({'general'} | {item['domain'] for item in data['journal']})})
                elif uri.path in ('/api/collection', '/api/journal'):
                    entity = uri.path.split('/')[-1]
                    if entity == 'journal':
                        self.reply(journal_view(store, sources, query))
                        return
                    filters = {key: query[key] for key in ('q', 'status', 'kind', 'tag') if key in query}
                    if 'favourite' in query:
                        filters['favourite'] = query['favourite'] == 'true'
                    result = store.list(entity, **filters)
                    result['titleSortKeys'] = {
                        item['id']: {'title': item['title'], 'key': title_sort_key(item['title'])}
                        for item in result['items']
                    }
                    self.reply(result)
                elif uri.path.startswith('/api/collection/') and uri.path.endswith('/activities'):
                    parts = uri.path.strip('/').split('/')
                    if len(parts) != 4:
                        raise ValueError('不存在的清单活动入口。')
                    self.reply(store.collection_activities(unquote(parts[2])))
                elif uri.path.startswith(('/api/collection/', '/api/journal/')):
                    _, _, entity, identifier = uri.path.split('/', 3)
                    identifier = unquote(identifier)
                    if entity == 'journal' and ':' in identifier:
                        result = journal_view(store, sources)
                        item = next((item for item in result['items'] if item['id'] == identifier), None)
                        if item is None:
                            raise FileNotFoundError('来源活动暂不可用。')
                        self.reply({'item': item, 'revision': result['revision']})
                    else:
                        self.reply(store.get(entity, identifier))
                elif uri.path in ('/', '/index.html'):
                    activity_clock.note()
                    page = (project / 'templates/index.html').read_bytes()
                    runtime_meta = ('<meta name="atlas-timezone" content="' + html.escape(timezone_name, quote=True) + '"><meta name="atlas-mode" content="' + ('lan' if lan else 'local') + '">').encode('utf-8')
                    page = page.replace(b'</head>', runtime_meta + b'</head>', 1)
                    try:
                        language = preferences.get().get('language', 'zh')
                    except (ValueError, OSError):
                        # Keep the UI accessible; the preferences API still reports
                        # the invalid file and refuses to overwrite it.
                        language = 'zh'
                    if language == 'en':
                        page = page.replace(b'<html lang="zh-CN">', b'<html lang="en">', 1)
                    if preview:
                        page = page.replace(b'<title>Atlas</title>', b'<title>Atlas Preview</title>').replace(
                            b'<h1>Atlas</h1>', b'<h1>Atlas <span class="pill">Preview</span></h1>')
                    self.reply(page, content_type='text/html; charset=utf-8')
                elif uri.path in ('/static/pair.css', '/static/pwa.js', '/static/lan-client.js', '/static/i18n.js', '/static/i18n.css', '/static/app.js', '/static/style.css', '/static/pane-layout.js', '/static/pane-layout.css', '/static/collection-layout.js', '/static/collection-layout.css', '/static/date-controls.js', '/static/date-controls.css', '/static/lan-client.js', '/static/mobile.css', '/static/notes.js', '/static/notes.css', '/static/references.js', '/static/references.css'):
                    self.reply((project / uri.path.lstrip('/')).read_bytes(), content_type='text/javascript; charset=utf-8' if uri.path.endswith('.js') else 'text/css; charset=utf-8')
                else:
                    self.reply({'error': '页面不存在。'}, 404)
            except (ValueError, OSError, KeyError, TypeError) as exc:
                self.error(exc)
            except Exception as exc:
                self.error(exc)

        def mutate(self):
            if not self.trusted(True):
                return
            try:
                length = int(self.headers.get('Content-Length', '0'))
                if not 0 < length <= 2_000_000:
                    raise ValueError('请求大小无效。')
                data = decode_json(self.rfile.read(length))
                if not isinstance(data, dict):
                    raise ValueError('请求格式无效。')
                uri = urlsplit(self.path)
                if uri.path == '/api/runtime/activity' and self.command == 'POST':
                    if set(data) != {'age'}:
                        raise ValueError('Activity report only accepts age.')
                    activity_clock.note(data['age'])
                    self.reply({'ok':True})
                    return
                if uri.path == '/api/references' and self.command in ('POST', 'DELETE'):
                    if set(data) != {'journalId', 'noteId', 'revision'}:
                        raise ValueError('引用操作需要 journalId、noteId 和 revision。')
                    action = references.link if self.command == 'POST' else references.unlink
                    self.reply(action(data['journalId'], data['noteId'], data['revision']))
                    return
                if uri.path == '/api/notes/import' and self.command == 'POST':
                    if set(data) != {'files', 'revision'}:
                        raise ValueError('上传便签需要 files 和 revision。')
                    self.reply(notes.import_markdown(data['files'], data['revision']))
                    return
                if uri.path == '/api/notes' and self.command == 'POST':
                    if set(data) != {'item', 'revision'}:
                        raise ValueError('新增便签需要 item 和 revision。')
                    self.reply(notes.add(data['item'], data['revision']))
                    return
                if uri.path.startswith('/api/notes/'):
                    parts = uri.path.strip('/').split('/')
                    if len(parts) != 3:
                        raise ValueError('不存在的便签操作。')
                    identifier = unquote(parts[2])
                    if self.command == 'PATCH' and set(data) == {'changes', 'revision'}:
                        self.reply(notes.update(identifier, data['changes'], data['revision']))
                    elif self.command == 'DELETE' and set(data) == {'revision'}:
                        self.reply(notes.delete(identifier, data['revision']))
                    else:
                        raise ValueError('便签修改需要 changes 和 revision；删除需要 revision。')
                    return
                if self.path == '/api/preferences' and self.command == 'PUT':
                    self.reply(preferences.save(data))
                    return
                if self.path == '/api/appearance' and self.command == 'PUT':
                    self.reply({'ok': True, 'settings': shared_appearance.update_settings(data, path=appearance_path)})
                    return
                if self.path == '/api/open-link' and self.command == 'POST':
                    if self.remote_client():
                        raise ValueError('Local files can only be opened on the computer running Atlas.')
                    self.reply(open_link(data.get('uri')))
                    return
                if self.path == '/api/activity' and self.command == 'POST':
                    if set(data) != {'document', 'revision'}:
                        raise ValueError('关联活动需要 document 和 revision。')
                    self.reply(store.record_activity(data['document'], data['revision']))
                    return
                if self.path.startswith('/api/activity/') and self.path.endswith('/undo') and self.command == 'POST':
                    parts = self.path.strip('/').split('/')
                    if len(parts) != 4 or set(data) != {'revision'}:
                        raise ValueError('撤销活动需要活动 ID 和 revision。')
                    self.reply(store.undo_activity(unquote(parts[2]), data['revision']))
                    return
                if self.path in ('/api/import/preview', '/api/import') and self.command == 'POST':
                    allowed = {'document', 'entity'} if self.path.endswith('/preview') else {'document', 'entity', 'revision'}
                    if set(data) - allowed or 'document' not in data:
                        raise ValueError('请提交导入文档及相应版本。')
                    result = (store.preview_import(data['document'], entity=data.get('entity')) if self.path.endswith('/preview')
                              else store.import_batch(data['document'], data.get('revision'), entity=data.get('entity')))
                    self.reply(result)
                    return
                if self.path == '/api/review/reflection' and self.command == 'PUT':
                    if set(data) - {'period', 'anchor', 'text', 'revision'} or 'text' not in data:
                        raise ValueError('请提交复盘正文、周期和版本。')
                    self.reply(reviews.save(data.get('period', 'week'), data.get('anchor') or datetime.now(ZoneInfo(timezone_name)).date().isoformat(), data['text'], data.get('revision')))
                    return
                parts = self.path.strip('/').split('/')
                if len(parts) not in (2, 3) or parts[0] != 'api' or parts[1] not in ('collection', 'journal'):
                    raise ValueError('不存在的操作。')
                entity = parts[1]
                if len(parts) == 3 and ':' in unquote(parts[2]):
                    raise ValueError('来源活动为只读，请在原应用中处理。')
                if len(parts) == 2 and self.command == 'POST':
                    result = store.add(entity, data.get('item'), data.get('revision'))
                elif len(parts) == 3 and self.command == 'PATCH':
                    result = store.update(entity, unquote(parts[2]), data.get('changes'), data.get('revision'))
                elif len(parts) == 3 and self.command == 'DELETE':
                    result = store.delete(entity, unquote(parts[2]), data.get('revision'))
                else:
                    raise ValueError('不支持的操作。')
                self.reply(result)
            except Exception as exc:
                self.error(exc)

        do_POST = mutate
        do_PUT = mutate
        do_PATCH = mutate
        do_DELETE = mutate

    server = AtlasHTTPServer((host, port), Handler)
    server.tls_context = tls_context
    server.activity_clock = activity_clock
    server.pairing_key = pairing_key
    server.atlas_timezone = timezone_name
    return server


def main():
    from runtime import main as run
    run()


if __name__ == '__main__':
    main()
