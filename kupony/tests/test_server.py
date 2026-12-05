import importlib.util
import json
import os
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

spec = importlib.util.spec_from_file_location('server', Path(__file__).parents[1] / 'server/server.py')
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)


class CouponAPITest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        server.DATA_DIR = Path(cls.tmp.name)
        server.DB_PATH = server.DATA_DIR / 'coupons.sqlite3'
        server.init_db()
        cls.http = server.ThreadingHTTPServer(('127.0.0.1', 0), server.Handler)
        cls.thread = threading.Thread(target=cls.http.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = f'http://127.0.0.1:{cls.http.server_port}/api/coupons'

    @classmethod
    def tearDownClass(cls):
        cls.http.shutdown()
        cls.http.server_close()
        cls.thread.join()
        cls.tmp.cleanup()

    def request(self, method='GET', path='', data=None, headers=True):
        req = Request(self.base + path, data=json.dumps(data).encode() if data is not None else None,
                      method=method, headers={'X-Kupony-Request': '1'} if headers else {})
        try:
            with urlopen(req) as response:
                return response.status, json.load(response)
        except HTTPError as error:
            with error:
                return error.code, json.load(error)

    def coupon(self, **kw):
        return {'store': 'Sklep', 'title': '20 zł przy zakupach za 150 zł', 'code': '001234567890',
                'format': 'CODE_128', 'validFrom': '2026-12-01', 'validTo': '2026-12-31',
                'weekdays': [0, 5], **kw}

    def test_persistent_crud_preserves_code_and_metadata(self):
        status, saved = self.request('POST', data=self.coupon())
        self.assertEqual(status, 201)
        server.init_db()
        self.assertIn(saved, self.request()[1])
        self.assertEqual(saved['code'], '001234567890')
        status, used = self.request('PUT', '/' + saved['id'], {**saved, 'used': True, 'id': 'spoofed'})
        self.assertEqual(status, 200)
        self.assertTrue(used['used'])
        self.assertEqual(used['id'], saved['id'])
        self.assertEqual(used['createdAt'], saved['createdAt'])
        self.assertEqual(self.request('DELETE', '/' + saved['id'])[0], 200)
        self.assertEqual(self.request('PUT', '/' + saved['id'], saved)[0], 404)

    def test_invalid_dates_formats_and_fields_are_rejected(self):
        for overrides in [{'validTo': '2026-11-30'}, {'validTo': '2026-02-30'}, {'format': 'INVALID'},
                          {'weekdays': [True]}, {'used': 'false'}, {'code': ''}, {'store': ' '}, {'code': 'x' * 4097}]:
            with self.subTest(overrides=overrides):
                self.assertEqual(self.request('POST', data=self.coupon(**overrides))[0], 400)

    def test_cross_origin_form_request_is_rejected(self):
        self.assertEqual(self.request('POST', data=self.coupon(), headers=False)[0], 403)

    def test_ingress_does_not_trust_spoofed_headers(self):
        os.environ['INGRESS_ONLY'] = '1'
        try:
            self.assertEqual(self.request()[0], 403)
        finally:
            os.environ.pop('INGRESS_ONLY')

    def test_unknown_api_route(self):
        self.assertEqual(self.request('POST', '/wrong', self.coupon())[0], 404)


if __name__ == '__main__':
    unittest.main()
