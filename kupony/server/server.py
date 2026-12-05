"""Local coupon storage. No external Python dependencies."""
import json
import mimetypes
import os
import sqlite3
import uuid
from datetime import date, datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

FORMATS = {'EAN_13', 'EAN_8', 'UPC_A', 'CODE_128', 'CODE_39',
           'CODE_93', 'ITF', 'CODABAR', 'QR_CODE', 'DATA_MATRIX', 'PDF_417', 'AZTEC'}
DATA_DIR = Path(os.environ.get('DATA_DIR', './.local-data'))
STATIC_DIR = Path(os.environ.get('STATIC_DIR', './dist')).resolve()
DB_PATH = DATA_DIR / 'coupons.sqlite3'


def connect():
    db = sqlite3.connect(DB_PATH, timeout=15)
    db.row_factory = sqlite3.Row
    return db


def init_db():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with connect() as db:
        db.execute('PRAGMA journal_mode=WAL')
        db.execute('CREATE TABLE IF NOT EXISTS coupons (id TEXT PRIMARY KEY, payload TEXT NOT NULL)')


def validate(data):
    if not isinstance(data, dict):
        raise ValueError('Nieprawidłowe dane kuponu.')
    out = {}
    for key, limit in [('store', 100), ('title', 160), ('discount', 60), ('notes', 2000), ('code', 4096)]:
        value = data.get(key, '')
        if not isinstance(value, str) or len(value) > limit:
            raise ValueError(f'Nieprawidłowe pole: {key}.')
        out[key] = value if key == 'code' else value.strip()
    if not out['store'] or not out['title'] or not out['code']:
        raise ValueError('Uzupełnij sklep, opis i kod.')
    out['format'] = data.get('format')
    if out['format'] not in FORMATS:
        raise ValueError('Nieobsługiwany typ kodu.')
    for key in ['validFrom', 'validTo']:
        value = data.get(key, '')
        if not isinstance(value, str):
            raise ValueError('Nieprawidłowa data.')
        if value:
            try:
                if date.fromisoformat(value).isoformat() != value:
                    raise ValueError()
            except ValueError:
                raise ValueError('Nieprawidłowa data.') from None
        out[key] = value
    if out['validFrom'] and out['validTo'] and out['validFrom'] > out['validTo']:
        raise ValueError('Koniec ważności musi przypadać po jej początku.')
    days = data.get('weekdays', [])
    if not isinstance(days, list) or any(type(d) is not int or d not in range(7) for d in days):
        raise ValueError('Nieprawidłowe dni tygodnia.')
    out['weekdays'] = sorted(set(days))
    if type(data.get('used', False)) is not bool:
        raise ValueError('Nieprawidłowy status kuponu.')
    out['used'] = data.get('used', False)
    return out


class Handler(BaseHTTPRequestHandler):
    def respond(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def authorized(self):
        # In HA only the Supervisor ingress proxy may access this service.
        if os.environ.get('INGRESS_ONLY') == '1' and self.client_address[0] != '172.30.32.2':
            self.respond(403, {'error': 'Otwórz aplikację przez Home Assistant.'})
            return False
        if self.command in ('POST', 'PUT', 'DELETE'):
            # Custom header prevents browser form-based cross-origin requests.
            if self.headers.get('X-Kupony-Request') != '1':
                self.respond(403, {'error': 'Niedozwolone żądanie.'})
                return False
        return True

    def do_GET(self):
        if not self.authorized():
            return
        path = urlparse(self.path).path
        if path == '/api/coupons':
            with connect() as db:
                items = [json.loads(row['payload']) for row in db.execute('SELECT payload FROM coupons ORDER BY rowid DESC')]
            self.respond(200, items)
            return
        if path.startswith('/api/'):
            self.respond(404, {'error': 'Nie znaleziono zasobu.'})
            return
        target = (STATIC_DIR / (path.lstrip('/') or 'index.html')).resolve()
        if not target.is_relative_to(STATIC_DIR) or not target.is_file():
            self.respond(404, {'error': 'Nie znaleziono pliku.'})
            return
        body = target.read_bytes()
        self.send_response(200)
        self.send_header('Content-Type', mimetypes.guess_type(target)[0] or 'application/octet-stream')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Permissions-Policy', 'camera=(self)')
        self.end_headers()
        self.wfile.write(body)

    def mutate(self):
        if not self.authorized():
            return
        path = urlparse(self.path).path
        create = self.command == 'POST' and path == '/api/coupons'
        item_id = path.removeprefix('/api/coupons/') if path.startswith('/api/coupons/') else ''
        if not create and (not item_id or '/' in item_id):
            self.respond(404, {'error': 'Nie znaleziono zasobu.'})
            return
        try:
            with connect() as db:
                old = None
                if not create:
                    row = db.execute('SELECT payload FROM coupons WHERE id=?', (item_id,)).fetchone()
                    if row is None:
                        self.respond(404, {'error': 'Kupon już nie istnieje.'})
                        return
                    old = json.loads(row['payload'])
                if self.command == 'DELETE':
                    db.execute('DELETE FROM coupons WHERE id=?', (item_id,))
                    result = {'ok': True}
                else:
                    length = int(self.headers.get('Content-Length', '0'))
                    if length <= 0 or length > 32768:
                        raise ValueError('Nieprawidłowy rozmiar danych.')
                    result = validate(json.loads(self.rfile.read(length)))
                    result['id'] = str(uuid.uuid4()) if create else item_id
                    result['createdAt'] = old['createdAt'] if old else datetime.now(timezone.utc).isoformat()
                    db.execute('INSERT INTO coupons VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload',
                               (result['id'], json.dumps(result, ensure_ascii=False)))
            self.respond(201 if create else 200, result)
        except (ValueError, TypeError) as error:
            self.respond(400, {'error': str(error) or 'Nieprawidłowe dane.'})
        except sqlite3.Error:
            self.respond(500, {'error': 'Nie udało się zapisać danych. Spróbuj ponownie.'})

    do_POST = mutate
    do_PUT = mutate
    do_DELETE = mutate


if __name__ == '__main__':
    init_db()
    server = ThreadingHTTPServer((os.environ.get('HOST', '127.0.0.1'), int(os.environ.get('PORT', '8099'))), Handler)
    print(f'Kupony listening on {server.server_address}', flush=True)
    server.serve_forever()
