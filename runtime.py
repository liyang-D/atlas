"""Explicit local/LAN launcher. No services or scheduled background jobs."""
from __future__ import annotations
import argparse
from contextlib import ExitStack
from datetime import datetime
import json
import os
from pathlib import Path
import signal
import socket
import ssl
import tempfile
import threading
import webbrowser
from zoneinfo import ZoneInfo

from core.preferences import Preferences
from core.settings import load_config
from core.runtime_state import ActivityClock

ROOT = Path(__file__).resolve().parent


def default_data_dir():
    # CLI, HTTP and direct Store calls use the same explicit repository-local
    # directory. ATLAS_DATA_DIR / --data-dir can place it anywhere writable.
    return Path(os.environ.get('ATLAS_DATA_DIR') or ROOT / 'data').expanduser()


def local_addresses():
    names = {'127.0.0.1', 'localhost'}
    hostname = socket.gethostname()
    if hostname:
        names.add(hostname.lower())
    try:
        for entry in socket.getaddrinfo(hostname, None, socket.AF_INET):
            value = entry[4][0]
            if not value.startswith('127.'):
                names.add(value)
    except OSError:
        pass
    return names


def parser():
    result = argparse.ArgumentParser(description='Atlas local workspace')
    result.add_argument('--data-dir', type=Path, help='Persistent data directory; defaults to ./data beside the application')
    result.add_argument('--config', type=Path, help='Optional source/timezone configuration')
    result.add_argument('--port', type=int, default=8787, help='Preferred port, or 0 for a free port')
    result.add_argument('--lan', action='store_true', help='Allow paired devices on the local network')
    result.add_argument('--advertise-host', help='LAN IP or hostname printed in the pairing URL')
    result.add_argument('--cert', type=Path, help='Trusted TLS certificate for HTTPS / full LAN PWA support')
    result.add_argument('--key', type=Path, help='TLS private key; used only with --cert')
    result.add_argument('--no-browser', action='store_true', help='Print the URL without opening a browser')
    result.add_argument('--idle-timeout', type=float, default=600, help='Exit after this many seconds without real input (0 disables it)')
    result.add_argument('--demo', action='store_true', help='Use disposable sample data; never writes to the normal data directory')
    result.add_argument('--language', choices=('en', 'zh'), help='Interface language')
    result.add_argument('--timezone', help='IANA timezone, for example Europe/London')
    return result


def main(argv=None):
    args = parser().parse_args(argv)
    if not 0 <= args.port <= 65535:
        raise SystemExit('Port must be 0 through 65535.')
    if args.idle_timeout < 0 or not __import__('math').isfinite(args.idle_timeout):
        raise SystemExit('Idle timeout must be a finite non-negative number.')
    if bool(args.cert) != bool(args.key):
        raise SystemExit('Use --cert and --key together.')
    if args.demo and args.data_dir:
        raise SystemExit('--demo has its own temporary data directory; do not combine it with --data-dir.')
    with ExitStack() as stack:
        data_dir = args.data_dir or default_data_dir()
        config = args.config
        if args.demo:
            data_dir = Path(stack.enter_context(tempfile.TemporaryDirectory(prefix='atlas-demo-')))
            from scripts.create_demo import seed_demo
            zone = ZoneInfo(args.timezone or 'UTC')
            demo = seed_demo(data_dir, language=args.language or 'en', anchor=datetime.now(zone).date().isoformat())
            config = Path(demo['config'])
        configuration = load_config(ROOT, config)
        timezone_name = args.timezone or configuration['timezone']
        try:
            ZoneInfo(timezone_name)
        except (KeyError, ValueError) as exc:
            raise SystemExit('Unknown timezone: ' + str(timezone_name)) from exc
        if args.language:
            Preferences(ROOT, data_dir=data_dir).save({'language':args.language})
        elif args.demo:
            Preferences(ROOT, data_dir=data_dir).save({'language':'en'})
        names = local_addresses()
        if args.advertise_host:
            if not __import__('re').fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9.\-]{0,252}', args.advertise_host):
                raise SystemExit('Advertised host must be an IPv4 address or a hostname.')
            names.add(args.advertise_host.lower())
        advertise = args.advertise_host or next((name for name in sorted(names) if name[0].isdigit() and not name.startswith('127.')), socket.gethostname())
        from app import make_server
        activity = ActivityClock(args.idle_timeout)
        context = None
        if args.cert:
            context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            context.load_cert_chain(args.cert, args.key)
        options = dict(data_dir=data_dir, config_path=config, host='0.0.0.0' if args.lan else '127.0.0.1', allowed_hosts=names if args.lan else None, lan=args.lan, activity_clock=activity, scheme='https' if args.cert else 'http', timezone_name=timezone_name, tls_context=context)
        try:
            server = make_server(ROOT, port=args.port, **options)
        except OSError as exc:
            if not args.port or exc.errno not in {48,98,10048}:
                raise
            # A busy app is never killed or reused. Print the actual new URL.
            server = make_server(ROOT, port=0, **options)
        stack.callback(server.server_close)
        scheme = 'https' if args.cert else 'http'
        url_host = advertise if args.lan and args.cert else '127.0.0.1'
        url = f'{scheme}://{url_host}:{server.server_port}/'
        report = {'url':url, 'pid':os.getpid(), 'dataDir':str(data_dir), 'demo':args.demo, 'idleTimeout':args.idle_timeout}
        if args.lan:
            report['pairingUrl'] = f'{scheme}://{advertise}:{server.server_port}/pair?key={server.pairing_key}'
            report['pairingCode'] = server.pairing_key
            report['fullPWA'] = bool(args.cert)
        print(json.dumps(report), flush=True)
        if args.lan and not args.cert:
            print('LAN uses HTTP. Service workers require HTTPS with a certificate trusted by the phone.', flush=True)
        if not args.no_browser:
            webbrowser.open(report['pairingUrl'] if args.lan and args.cert else url)
        stopped = threading.Event()
        previous = {}
        if threading.current_thread() is threading.main_thread():
            for kind in (signal.SIGINT, signal.SIGTERM):
                previous[kind] = signal.signal(kind, lambda *_: stopped.set())
            stack.callback(lambda: [signal.signal(kind, handler) for kind,handler in previous.items()])
        server.timeout = .5
        try:
            while not stopped.is_set() and not activity.expired():
                server.handle_request()
        except KeyboardInterrupt:
            pass
        print('Atlas stopped.', flush=True)


if __name__ == '__main__':
    main()
