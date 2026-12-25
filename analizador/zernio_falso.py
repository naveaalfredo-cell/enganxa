"""Un Zernio y un Apify de mentira para las pruebas. Nada sale de este PC."""
import json, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse


class Falso:
    def __init__(self, cuentas=None):
        self.fallo, self.posts, self.claves, self.subidas, self.creados, self.pedidos = "", {}, {}, {}, 0, []
        self.cuentas = cuentas or [{"id": "z1", "platform": "instagram", "username": "prueba_ig", "status": "connected", "isEnabled": True, "needsReconnection": False, "profileId": "p1"},
                                   {"id": "z2", "platform": "tiktok", "username": "prueba_tt", "status": "connected", "isEnabled": True, "needsReconnection": False, "profileId": "p1"}]
        self.reels, self.ajenas, self.video = [], {}, b""
        self.autos, self.auto_claves, self.logs = {}, {}, {}
        self.datos, self.corridas, self.gasto = {}, [], 1.0
        yo = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a): pass
            def dar(self, d, c=200):
                b = json.dumps(d).encode(); self.send_response(c); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
            def error(self, c, cod, t="x"): self.dar({"error": {"code": cod, "message": t}}, c)
            def cuerpo(self):
                b = self.rfile.read(int(self.headers.get("Content-Length") or 0)); return b
            def bien(self):
                if self.headers.get("Authorization") != "Bearer clave-de-prueba" or yo.fallo == "clave": self.error(401, "invalid_credentials"); return False
                return True
            def plano(self, c, cod, t="x"): self.dar({"error": t, "code": cod, "type": "invalid_request_error"}, c)  # así son los errores de la v1
            def auto(self, metodo, d=None):
                p = urlparse(self.path).path.split("/")[3:]
                if yo.fallo == "sin_bandeja": return self.plano(403, "feature_not_available", "Inbox access required")
                if metodo == "GET" and not p: return self.dar({"success": True, "automations": list(yo.autos.values())})
                if metodo == "POST":
                    k = self.headers["Idempotency-Key"]
                    if k in yo.auto_claves: return self.dar({"success": True, "automation": yo.autos[yo.auto_claves[k]]})
                    cu = next(c for c in yo.cuentas if c["id"] == d["accountId"]); assert d["profileId"] == "p1" and d["name"] and None not in d.values()
                    if cu["platform"] == "tiktok" and {"dmMessage", "buttons", "audience", "followGate", "alsoMatchInDms"} & set(d): return self.plano(400, "invalid_field_value", "DM field on TikTok")
                    if self.choca(d, ""): return self.plano(409, "invalid_resource_state", "exists")
                    i = f"{len(yo.autos) + 1:024x}"; yo.auto_claves[k] = i
                    yo.autos[i] = d | {"id": i, "platform": cu["platform"], "trigger": "comment", "stats": {"triggered": 3, "dmsSent": 2, "dmsFailed": 1, "read": 1, "uniqueClicks": 1}}
                    if yo.fallo == "respuesta": yo.fallo = ""; self.close_connection = True; return
                    return self.dar({"success": True, "automation": yo.autos[i]})
                if p[0] not in yo.autos: return self.plano(404, "not_found", "nope")
                a = yo.autos[p[0]]
                if p[1:] == ["logs"]: return self.dar({"success": True, "logs": yo.logs.get(p[0], []), "misses": {"total": 4, "retentionDays": 7, "samples": [{"commentText": "me encanta"}]}})
                if metodo == "GET": return self.dar({"success": True, "automation": a, "logs": []})
                if metodo == "DELETE": del yo.autos[p[0]]; return self.dar({"success": True})
                if self.choca(a | d, p[0]): return self.plano(409, "invalid_resource_state", "exists")
                a.update(d); self.dar({"success": True, "automation": a})
            def choca(self, d, mio): return d.get("isActive") and d.get("platformPostId") and any(x["id"] != mio and x.get("isActive") and x.get("platformPostId") == d["platformPostId"] for x in yo.autos.values())
            def do_PATCH(self):
                d = json.loads(self.cuerpo())
                if self.bien(): self.auto("PATCH", d)
            def do_PUT(self):
                r = urlparse(self.path).path; b = self.cuerpo(); assert not self.headers.get("Authorization") and self.headers["Content-Type"] == "video/mp4"
                if yo.fallo == "subida": return self.dar({}, 500)
                yo.subidas[r.rsplit("/", 1)[1]] = len(b); self.dar({})
            def do_GET(self):
                r = urlparse(self.path).path; yo.pedidos.append("GET " + r)
                if r == "/video.mp4": self.send_response(200); self.send_header("Content-Length", str(len(yo.video))); self.end_headers(); return self.wfile.write(yo.video)
                if r == "/salto": self.send_response(302); self.send_header("Location", "/video.mp4"); self.send_header("Content-Length", "0"); return self.end_headers()
                if not self.bien(): return
                if r.startswith("/v1/comment-automations"): return self.auto("GET")
                if r == "/external-posts": q = parse_qs(urlparse(self.path).query); assert q["includeZernioPosts"] == ["true"]; return self.dar({"data": [{"platformPostId": f"1791234567890{i}", "content": f"Video de prueba {i}", "publishedAt": "2026-12-20T10:00:00Z"} for i in (1, 2)], "pagination": {}})
                q = {k: v[0] for k, v in parse_qs(urlparse(self.path).query).items()}
                if r == "/metrics/posts":
                    assert q["accountId"] == "z1" and q["include"] == "post"; k = int(q.get("cursor", 0)); xs = yo.reels[k:k + 5]
                    return self.dar({"data": xs, "pagination": {"nextCursor": str(k + 5) if k + 5 < len(yo.reels) else None}})
                if r.endswith("/profile-lookups"):
                    if q["username"] not in yo.ajenas: return self.error(404, "not_found", "x")
                    k = int(q.get("cursor", 0)); xs = yo.ajenas[q["username"]]
                    return self.dar({"profile": {"name": "Ana B"}, "media": xs[k:k + 5], "pagination": {"nextCursor": str(k + 5) if k + 5 < len(xs) else None}})
                if r.startswith("/jobs/"): return self.dar({"id": "j1", "status": "succeeded"})
                if r == "/accounts": return self.dar({"data": yo.cuentas, "pagination": {"nextCursor": None}})
                if r == "/profiles": return self.dar({"data": [{"id": "p1", "isDefault": True}]})
                if r == "/posts":
                    e = parse_qs(urlparse(self.path).query)["externalId"][0]; return self.dar({"data": [p for p in yo.posts.values() if p["datos"]["externalId"] == e]})
                if r.startswith("/posts/"):
                    p = yo.posts.get(r.rsplit("/", 1)[1]); return self.dar(p) if p else self.error(404, "post_not_found")
                if r == "/users/me/limits": return self.dar({"data": {"limits": {"maxMonthlyUsageUsd": 5}, "current": {"monthlyUsageUsd": yo.gasto}}})
                if r.startswith("/actor-runs/"): return self.dar({"data": {"id": r.rsplit("/", 1)[1], "status": "FAILED" if yo.fallo == "corrida" else "SUCCEEDED", "defaultDatasetId": r.rsplit("/", 1)[1], "usageTotalUsd": 0.05}})
                if r.startswith("/datasets/"): return self.dar(yo.datos.get(r.split("/")[2], []))
                self.error(404, "resource_not_found")
            def do_DELETE(self):
                if not self.bien(): return
                if self.path.startswith("/v1/"): return self.auto("DELETE")
                i = self.path.rsplit("/", 1)[1]
                if i not in yo.posts: return self.error(404, "post_not_found")
                if yo.posts[i]["status"] == "published": return self.error(400, "invalid_resource_state")
                del yo.posts[i]; self.dar({"id": i, "deleted": True})
            def do_POST(self):
                b = self.cuerpo(); u = urlparse(self.path); r = u.path; yo.pedidos.append("POST " + self.path)
                if yo.fallo == "red": self.close_connection = True; return
                if not self.bien(): return
                d = json.loads(b or b"{}")
                if r == "/v1/comment-automations": return self.auto("POST", d)
                if r.endswith("/external-posts/syncs"): return self.dar({"id": "j1", "status": "queued"}, 202)
                if r == "/media/uploads": i = f"s{len(yo.pedidos)}"; assert self.headers["Idempotency-Key"] and d["contentType"] == "video/mp4"; return self.dar({"id": i, "uploadUrl": f"{yo.url}/almacen/{i}", "url": f"https://media.zernio.test/{i}", "expiresIn": 3600}, 201)
                if r.endswith("/complete"): i = r.split("/")[3]; assert yo.subidas[i] > 1000; return self.dar({"id": i, "url": f"https://media.zernio.test/{i}", "status": "completed"})
                if r == "/connections": return self.dar({"id": "c", "status": "awaiting_authorization", "authUrl": f"https://www.{d['platform']}.com/oauth"}, 201)
                if r == "/posts":
                    k = self.headers["Idempotency-Key"]
                    if yo.fallo == "rechazo": return self.error(400, "invalid_field_value", "Trial reels need 200 followers")
                    if k in yo.claves:
                        viejo, i = yo.claves[k]; assert viejo == b, "mismo envío con otro contenido"; return self.dar(yo.posts.get(i) or {"id": i}, 201)
                    yo.creados += 1; i = f"post{yo.creados}"; yo.claves[k] = (b, i)
                    yo.posts[i] = {"id": i, "status": "scheduled", "datos": d, "platforms": [{"status": "pending", "platformPostUrl": None, "error": None}]}
                    if yo.fallo == "respuesta": yo.fallo = ""; self.close_connection = True; return  # la guarda, pero la respuesta se pierde
                    return self.dar(yo.posts[i], 201)
                if r.startswith("/acts/"): i = f"run{len(yo.corridas)}"; yo.corridas.append((r, u.query, d)); yo.datos.setdefault(i, yo.datos.get("tiktok" if "tiktok" in r else "instagram", [])); return self.dar({"data": {"id": i, "status": "RUNNING", "defaultDatasetId": i}}, 201)
                self.error(404, "resource_not_found")
        self.s = ThreadingHTTPServer(("127.0.0.1", 0), H); self.s.daemon_threads = True
        threading.Thread(target=self.s.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.s.server_port}"
