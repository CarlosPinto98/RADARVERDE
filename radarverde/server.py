"""RadarVerde · servidor local que además guarda el estado en state.json."""
import http.server
import json
import os
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
STATE = os.path.join(ROOT, "state.json")
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def _is_api(self):
        return self.path.split("?")[0] == "/api/state"

    def do_GET(self):
        if not self._is_api():
            return super().do_GET()
        data = b""
        if os.path.exists(STATE):
            with open(STATE, "rb") as f:
                data = f.read()
        self.send_response(200 if data else 204)
        self.send_header("X-RadarVerde", "1")
        self.send_header("Cache-Control", "no-store")
        if data:
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        if data:
            self.wfile.write(data)

    def do_PUT(self):
        if not self._is_api():
            self.send_error(404)
            return
        size = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(size)
        try:
            json.loads(body)
        except ValueError:
            self.send_error(400, "JSON no valido")
            return
        tmp = STATE + ".tmp"
        with open(tmp, "wb") as f:
            f.write(body)
        os.replace(tmp, STATE)  # escritura atomica: nunca queda a medias
        self.send_response(204)
        self.send_header("X-RadarVerde", "1")
        self.end_headers()


if __name__ == "__main__":
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print("RadarVerde en http://localhost:%d  (estado en %s)" % (PORT, STATE))
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor detenido.")