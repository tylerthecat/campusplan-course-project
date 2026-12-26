#!/usr/bin/env python3
"""Локальный HTTP-сервер и REST API для CampusPlan."""
from argparse import ArgumentParser
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / "public"
DATA = ROOT / "data" / "templates.json"


class CampusPlanHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(PUBLIC), **kwargs)

    def send_json(self, payload, status=HTTPStatus.OK):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/templates":
            try:
                templates = json.loads(DATA.read_text(encoding="utf-8"))
                self.send_json({"templates": templates, "count": len(templates)})
            except (OSError, ValueError, TypeError):
                self.send_json(
                    {"error": "Каталог шаблонов временно недоступен."},
                    HTTPStatus.INTERNAL_SERVER_ERROR,
                )
            return
        if path.startswith("/api/"):
            self.send_json({"error": "Ресурс не найден."}, HTTPStatus.NOT_FOUND)
            return
        super().do_GET()


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    server = ThreadingHTTPServer(("127.0.0.1", args.port), CampusPlanHandler)
    print(f"CampusPlan: http://127.0.0.1:{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
