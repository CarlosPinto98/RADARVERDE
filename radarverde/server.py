
    
  
"""RadarVerde · servidor local que además guarda el estado en state.json."""
import http.server
import json
import os
import sys
import threading

ROOT = os.path.dirname(os.path.abspath(__file__))
STATE = os.path.join(ROOT, "state.json")
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080


STATE_LOCK = threading.Lock()


def merge_changes(before, after, current):
    """Aplica solo los cambios del cliente sobre la copia actual en disco."""
    if before == after:
        return current
    if isinstance(before, dict) and isinstance(after, dict) and isinstance(current, dict):
        merged = current.copy()
        for key in before.keys() - after.keys():
            merged.pop(key, None)
        for key, value in after.items():
            if key not in before:
                merged[key] = value
            elif key in current:
                merged[key] = merge_changes(before[key], value, current[key])
        return merged
    if all(isinstance(v, list) for v in (before, after, current)) and all(
        isinstance(item, dict) and isinstance(item.get("id"), str)
        for items in (before, after, current) for item in items
    ):
        old = {item["id"]: item for item in before}
        new = {item["id"]: item for item in after}
        # Conserva incorporaciones concurrentes y no resucita registros eliminados.
        existing = {item["id"]: item for item in current}
        result = {}
        for key, item in existing.items():
            if key not in old:
                result[key] = item
            elif key in new:
                result[key] = merge_changes(old[key], new[key], item)
        for key in new.keys() - old.keys():
            result.setdefault(key, new[key])
        order = list(new) + [key for key in existing if key not in new]
        return [result[key] for key in order if key in result]
    return after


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

    def do_PATCH(self):
        self.write_state(partial=True)

    def do_PUT(self):
        self.write_state(partial=False)

    def write_state(self, partial):
        if not self._is_api():
            self.send_error(404)
            return
        size = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(size)
        try:
            payload = json.loads(body)
            if partial and not (isinstance(payload, dict) and
                                isinstance(payload.get("before"), dict) and
                                isinstance(payload.get("after"), dict)):
                raise ValueError()
        except ValueError:
            self.send_error(400, "JSON no valido")
            return
        with STATE_LOCK:
            if partial:
                if os.path.isfile(STATE) and os.path.getsize(STATE):
                    with open(STATE, encoding="utf-8") as f:
                        current = json.load(f)
                    payload = merge_changes(payload["before"], payload["after"], current)
                else:
                    payload = payload["after"]
                body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            tmp = STATE + ".tmp"
            with open(tmp, "wb") as f:
                f.write(body)
            os.replace(tmp, STATE)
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