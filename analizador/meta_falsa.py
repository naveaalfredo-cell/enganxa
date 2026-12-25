"""Un Instagram de mentira para las pruebas. Nada sale de este PC."""
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse


class Falsa:
    def __init__(self):
        self.reservas, self.publicados, self.fallo, self.paginas, self.permisos = {}, [], "", 1, "instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement".split(",")
        self.pasos = 1  # consultas que tarda en procesar un video
        yo = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a): pass
            def dar(self, d, c=200):
                b = json.dumps(d).encode(); self.send_response(c); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
            def error(self, num, t, c=400): self.dar({"error": {"code": num, "message": t}}, c)
            def do_GET(self):
                u = urlparse(self.path); q = {k: v[0] for k, v in parse_qs(u.query).items()}; r = u.path.split("/", 2)[2]
                if r == "oauth/access_token": return self.dar({"access_token": "LARGO"}) if q["fb_exchange_token"] == "corto" else self.error(190, "expired")
                if r == "me/accounts": return self.dar({"data": [{"access_token": f"PAGINA{i}", "instagram_business_account": {"id": f"90{i}", "username": f"prueba{i}"}} for i in range(yo.paginas)]})
                if r == "debug_token": return self.dar({"data": {"scopes": yo.permisos}})
                if yo.fallo == "clave": return self.error(190, "invalid token")
                if r in yo.reservas:
                    x = yo.reservas[r]
                    if x["estado"] == "IN_PROGRESS":
                        x["quedan"] -= 1
                        if x["quedan"] < 0: x["estado"] = "FINISHED"
                    return self.dar({"status_code": x["estado"], "status": x["estado"]})
                return self.dar({"permalink": f"https://www.instagram.com/reel/{r}/"})
            def do_POST(self):
                cuerpo = self.rfile.read(int(self.headers["Content-Length"])); r = urlparse(self.path).path
                if yo.fallo == "red": self.close_connection = True; return
                if "/ig-api-upload/" in r:
                    x = yo.reservas[r.rsplit("/", 1)[1]]; assert self.headers["file_size"] == str(len(cuerpo)) and self.headers["Authorization"] == "OAuth PAGINA0"
                    x.update(estado="IN_PROGRESS", quedan=yo.pasos, peso=len(cuerpo)); return self.dar({"success": True})
                d = json.loads(cuerpo); assert self.headers["Authorization"] == "Bearer PAGINA0"
                if r.endswith("/media"):
                    if yo.fallo == "trial" and "trial_params" in d: return self.error(100, "Trial reels no disponible")
                    i = str(1000 + len(yo.reservas)); yo.reservas[i] = {"estado": "NUEVA", "datos": d}; return self.dar({"id": i})
                x = yo.reservas[d["creation_id"]]
                if x["estado"] != "FINISHED": return self.error(9007, "not ready")
                x["estado"] = "PUBLISHED"; yo.publicados.append(d["creation_id"])
                if yo.fallo == "respuesta": yo.fallo = ""; self.close_connection = True; return  # se publica, pero la respuesta se pierde
                if yo.fallo == "sin id": yo.fallo = ""; return self.dar({})
                self.dar({"id": "55" + d["creation_id"]})
        self.s = ThreadingHTTPServer(("127.0.0.1", 0), H); self.s.daemon_threads = True
        threading.Thread(target=self.s.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.s.server_port}"
