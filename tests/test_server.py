import json
import threading
import unittest
from unittest.mock import patch
from pathlib import Path
from urllib.request import urlopen
from urllib.error import HTTPError
from http.server import ThreadingHTTPServer
import server


class HTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.http = ThreadingHTTPServer(('127.0.0.1', 0), server.CampusPlanHandler)
        cls.base = f'http://127.0.0.1:{cls.http.server_port}'
        cls.thread = threading.Thread(target=cls.http.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.http.shutdown()
        cls.thread.join()
        cls.http.server_close()

    def test_api_200(self):
        with urlopen(self.base + '/api/templates') as response:
            self.assertEqual(response.status, 200)
            self.assertIn('application/json', response.headers['Content-Type'])
            payload = json.load(response)
            self.assertEqual(payload['count'], 10)
            self.assertEqual(len(payload['templates']), 10)

    def test_api_404(self):
        with self.assertRaises(HTTPError) as ctx:
            urlopen(self.base + '/api/not-found')
        self.assertEqual(ctx.exception.code, 404)

    def test_api_500(self):
        with patch.object(server, 'DATA', Path('/this-directory-does-not-exist/templates.json')):
            with self.assertRaises(HTTPError) as ctx:
                urlopen(self.base + '/api/templates')
            self.assertEqual(ctx.exception.code, 500)

    def test_static_assets(self):
        with urlopen(self.base + '/') as response:
            self.assertIn('CampusPlan', response.read().decode('utf-8'))
        with urlopen(self.base + '/js/app.mjs') as response:
            self.assertIn('javascript', response.headers['Content-Type'])


if __name__ == '__main__':
    unittest.main()
