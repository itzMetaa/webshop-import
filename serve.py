"""
Helyi szerver az ellenőrző felülethez.
  python serve.py [port] [--open]   ->  http://localhost:8765
  (--open: elindulás után megnyitja a böngészőt; start.bat ezt használja)

A statikus fájlokon túl:
  GET  /api/config        -> alapértelmezett exportmappa (./output)
  GET  /api/pick-folder   -> natív mappaválasztó ablak (tkinter)
  POST /api/export        -> {dir, files:{név: tartalom}} kiírása a mappába
  POST /api/shutdown      -> szerver leállítása (a port felszabadul)
Csak 127.0.0.1-en figyel. Csak standard könyvtárat használ.
"""
import json
import os
import sys
import threading
import urllib.request
import webbrowser
from http.server import HTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

ROOT = os.path.dirname(os.path.abspath(__file__))
DEFAULT_DIR = os.path.join(ROOT, 'output')
INPUT_DIR = os.path.join(ROOT, 'input')
ALLOWED_FILES = {'webshop_import.csv', 'ellenorizendo.csv', 'ellenorizendo_import.csv'}


def list_inputs():
    """CSV files in ./input, newest first."""
    os.makedirs(INPUT_DIR, exist_ok=True)
    out = []
    for n in os.listdir(INPUT_DIR):
        p = os.path.join(INPUT_DIR, n)
        if n.lower().endswith('.csv') and os.path.isfile(p):
            st = os.stat(p)
            out.append({'name': n, 'mtime': st.st_mtime, 'size': st.st_size})
    return sorted(out, key=lambda f: -f['mtime'])


def pick_folder(start):
    import tkinter as tk
    from tkinter import filedialog
    root = tk.Tk()
    root.withdraw()
    root.attributes('-topmost', True)
    try:
        d = filedialog.askdirectory(
            parent=root, title='Exportálási mappa kiválasztása',
            initialdir=start if start and os.path.isdir(start) else ROOT, mustexist=False)
    finally:
        root.destroy()
    return os.path.normpath(d) if d else None


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def _json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urlparse(self.path)
        if u.path == '/api/config':
            return self._json({'defaultDir': DEFAULT_DIR, 'inputDir': INPUT_DIR})
        if u.path == '/api/inputs':
            return self._json({'dir': INPUT_DIR, 'files': list_inputs()})
        if u.path == '/api/input':
            name = parse_qs(u.query).get('name', [''])[0]
            # csak az input mappában lévő .csv olvasható (nincs ../ trükközés)
            if name not in {f['name'] for f in list_inputs()}:
                return self._json({'error': 'Nincs ilyen fájl az input mappában.'}, 404)
            body = open(os.path.join(INPUT_DIR, name), 'rb').read()
            self.send_response(200)
            self.send_header('Content-Type', 'text/csv; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if u.path == '/api/pick-folder':
            start = parse_qs(u.query).get('start', [''])[0]
            try:
                return self._json({'dir': pick_folder(start)})
            except Exception as e:  # pl. nincs tkinter
                return self._json({'dir': None, 'error': str(e)}, 500)
        return super().do_GET()

    def do_POST(self):
        if urlparse(self.path).path == '/api/shutdown':
            self._json({'ok': True})
            print('Leállítás a böngészőből kérve.')
            # a shutdown() megvárja a ciklus végét, ezért külön szálból hívjuk
            threading.Thread(target=self.server.shutdown, daemon=True).start()
            return
        if urlparse(self.path).path == '/api/open-input':
            os.makedirs(INPUT_DIR, exist_ok=True)
            try:
                os.startfile(INPUT_DIR)  # Windows Intéző
            except AttributeError:
                import subprocess
                subprocess.Popen(['open' if sys.platform == 'darwin' else 'xdg-open', INPUT_DIR])
            return self._json({'ok': True})
        if urlparse(self.path).path != '/api/export':
            return self._json({'ok': False, 'error': 'Ismeretlen végpont'}, 404)
        try:
            data = json.loads(self.rfile.read(int(self.headers.get('Content-Length', 0))).decode('utf-8'))
            d = data.get('dir') or DEFAULT_DIR
            if not os.path.isabs(d):
                raise ValueError('A mappának abszolút útvonalnak kell lennie.')
            os.makedirs(d, exist_ok=True)
            written = []
            for name, text in data.get('files', {}).items():
                if name not in ALLOWED_FILES:
                    raise ValueError(f'Nem engedélyezett fájlnév: {name}')
                path = os.path.join(d, name)
                with open(path, 'w', encoding='utf-8', newline='') as f:
                    f.write(text)
                written.append(path)
            return self._json({'ok': True, 'written': written})
        except PermissionError as e:
            return self._json({'ok': False, 'error': f'A(z) {e.filename} zárolva van (valószínűleg nyitva van Excelben). Zárd be, és exportálj újra.'}, 409)
        except Exception as e:
            return self._json({'ok': False, 'error': str(e)}, 400)

    def log_message(self, fmt, *args):
        if '/api/' in (args[0] if args else ''):
            super().log_message(fmt, *args)


class Server(HTTPServer):
    # Windowson a SO_REUSEADDR engedné, hogy két folyamat ugyanazt a portot foglalja
    allow_reuse_address = sys.platform != 'win32'


def already_running(url):
    try:
        with urllib.request.urlopen(url + 'api/config', timeout=1) as r:
            return 'defaultDir' in json.loads(r.read().decode('utf-8'))
    except Exception:
        return False


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    open_browser = '--open' in sys.argv
    port = int(args[0]) if args else 8765
    url = f'http://localhost:{port}/'

    try:
        httpd = Server(('127.0.0.1', port), Handler)
    except OSError:
        if already_running(url):
            print(f'A szerver már fut: {url}')
            if open_browser:
                webbrowser.open(url)
            sys.exit(0)
        print(f'HIBA: a(z) {port} port foglalt (másik program használja). Indítsd más porttal: python serve.py 8766')
        sys.exit(1)

    print(f'Webshop import szerver: {url}')
    print('Leállítás: a felület "Leállítás" gombja, Ctrl+C, vagy ennek az ablaknak a bezárása.')
    if open_browser:
        threading.Timer(0.3, webbrowser.open, args=(url,)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()
        print('Szerver leállítva, a port felszabadult.')
