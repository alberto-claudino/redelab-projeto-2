"""Origem HTTP local da plataforma, sem dependências externas."""

import argparse
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


PUBLIC_FILES = {
    "/": "player.html",
    "/player.html": "player.html",
    "/aula_dns_cache.html": "aula_dns_cache.html",
    "/estilo.css": "estilo.css",
    "/player.js": "player.js",
    "/banner.jpg": "banner.jpg",
    "/aula.mp4": "aula.mp4",
}


class OriginHandler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        route = path.partition("?")[0]
        filename = PUBLIC_FILES.get(route)
        return str(Path(__file__).resolve().parent / (filename or ".rota-inexistente"))

    def send_head(self):
        if self.path.partition("?")[0] == "/aula.mp4":
            time.sleep(self.server.delay)
        return super().send_head()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--atraso-ms", type=int, default=650)
    args = parser.parse_args()
    if args.atraso_ms < 0:
        parser.error("--atraso-ms deve ser positivo ou zero")
    with ThreadingHTTPServer(("127.0.0.1", 8000), OriginHandler) as server:
        server.delay = args.atraso_ms / 1000
        print(f"Origem HTTP em http://127.0.0.1:8000 ({args.atraso_ms} ms no vídeo)", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
