# Phone access and PWA

![Phone collection view with fictional demo records](images/phone-zh.jpg)

Atlas runs on the computer that holds your data. Keep that computer awake while using it from a phone. It does not upload records or set up a cloud service.

## Local network access

Start Atlas explicitly in LAN mode, using the Python executable from your virtual environment:

```sh
python run.py --lan
```

The launcher prints a pairing link. Open that link on your own phone, on the same trusted network. Pairing grants that browser access to the running single-user Atlas instance. Keep the pairing link private; it is not a public sharing link. A normal unpaired LAN request cannot read your records. Host, origin, session and mutation-token checks remain enabled.

If the printed hostname is not reachable, pass the computer's LAN IP address or resolvable hostname:

```sh
python run.py --lan --advertise-host 192.168.1.20
```

Only this Atlas process starts. There is no always-running hub or system service. After ten minutes without real interaction it stops; background polling does not keep it alive. Active editing and interaction renew the session. When the process has stopped, rerun the launcher on the computer before accessing it from the phone.

## iPhone home screen

In Safari, open the paired Atlas address and use **Share → Add to Home Screen**. Keep the same host and port when returning to an installed entry. The interface includes mobile navigation, safe-area spacing and install icons.

A full service-worker PWA requires a secure context. Plain HTTP on a LAN address does **not** provide service-worker support; a home-screen shortcut on that address is not an offline app. To use the full PWA path, serve with a certificate trusted by both the computer and the phone:

```sh
python run.py --lan --advertise-host atlas.example.local --cert /path/to/certificate.pem --key /path/to/private-key.pem
```

The certificate must match the hostname. Certificate creation and trust installation are deliberate setup steps for your own devices; Atlas does not alter system trust or bypass browser warnings. Keep certificate keys outside the repository. HTTPS does not make the application a public multi-user service.

The service worker is for app-shell behaviour. Private API responses and records are not cached for offline use; editing still requires the running computer. Re-pair if a browser session expires or after restarting the service.

## Ports and shutdown

The default port is 8787. If it is occupied, the launcher chooses an available port and prints the actual URL; it never stops another program. Use `--port` to choose a stable port for an installed home-screen entry. Developers can use `--no-browser` and an explicit `--idle-timeout` for tests; ordinary use keeps the ten-minute default.
