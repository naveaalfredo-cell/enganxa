"""Panel de Enganxa en http://127.0.0.1:4310 (solo accesible desde este PC)."""
from __future__ import annotations

import json
import mimetypes
import queue
import re
import shutil
import sys
import threading
import traceback
import urllib.request
import uuid
import webbrowser
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, quote, urlparse

import apify
import asistente as ia
import calendario as cal
import claves
import cutframe
import edicion
import ideas
import instagram as ig
import matriz
import nucleo as n
import respuestas
import zernio as zr
from trabajo import Trabajo

PUERTO = 4310
PANEL = n.RAIZ / "panel"
CSP = "default-src 'self'; img-src 'self' data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-src http://127.0.0.1:*; frame-ancestors 'none'; base-uri 'none'"


class Taller(threading.Thread):
    """Una sola cola: actualizar cuentas y analizar videos de uno en uno."""

    def __init__(self):
        super().__init__(daemon=True)
        self.cola: queue.Queue = queue.Queue()
        self.cerrojo = threading.Lock()
        self.pendientes: list[tuple] = []
        self.actual = ""
        self.errores: list[str] = []
        self.version = 0
        self.transcribir = n.Transcriptor()

    def pedir(self, tipo: str, id_, nombre: str):
        with self.cerrojo:
            if (tipo, id_) in self.pendientes:
                return
            self.pendientes.append((tipo, id_))
        self.cola.put((tipo, id_, nombre))

    def primera_busqueda(self, con, id_: int):
        """Al añadir su cuenta, quien empieza recibe cuentas de su nicho sin tener que pedirlas."""
        c = con.execute("SELECT propia FROM cuentas WHERE id=?", (id_,)).fetchone()
        solo = con.execute("SELECT COUNT(*) FROM cuentas").fetchone()[0] == 1
        if c and c[0] and solo and not con.execute("SELECT 1 FROM sugerencias").fetchone():
            try:
                BUSCADOR.empezar()
            except n.ErrorEnganxa:
                pass  # ya hay otra en marcha

    def borrar(self, con, cuenta_id: int):
        """Borrar con trabajos a medias dejaría imágenes sueltas o datos en otra cuenta."""
        with self.cerrojo:
            suyos = {r[0] for r in con.execute("SELECT id FROM videos WHERE cuenta_id=?", (cuenta_id,))} | {cuenta_id}
            if any(i in suyos for _, i in self.pendientes):
                raise n.ErrorEnganxa("Esa cuenta tiene trabajos en marcha. Espera a que terminen para quitarla.")
            n.borrar_cuenta(con, cuenta_id)

    def estado(self):
        with self.cerrojo:
            return {"actual": self.actual, "pendientes": len(self.pendientes), "errores": self.errores[-5:],
                    "version": self.version, "ids": [i for _, i in self.pendientes]}

    def run(self):
        while True:
            try:
                tipo, id_, nombre = self.cola.get(timeout=60)
            except queue.Empty:
                self.transcribir.soltar()  # libera la tarjeta gráfica si no hay trabajo
                continue
            with self.cerrojo:
                self.actual = f"{'Leyendo' if tipo == 'cuenta' else 'Eligiendo videos de' if tipo == 'lote' else 'Analizando'} {nombre}"
            try:
                with closing(n.conectar()) as con:
                    if tipo == "cuenta":
                        n.actualizar_cuenta(con, id_)
                        self.primera_busqueda(con, id_)
                    elif tipo == "lote":  # se decide aquí porque antes hay que haber leído la cuenta
                        for v in n.por_analizar(con, id_):
                            self.pedir("video", v, f"un video de {nombre}")
                    else:
                        n.analizar_video(con, id_, self.transcribir)
            except n.ErrorEnganxa as e:
                self.errores.append(f"{nombre}: {e}")
            except Exception as e:
                traceback.print_exc()
                self.errores.append(f"{nombre}: fallo inesperado ({type(e).__name__}).")
            with self.cerrojo:
                self.pendientes.remove((tipo, id_))
                self.actual = ""
                self.version += 1


BUSCADOR = ia.Buscador()
TALLER = Taller()
IDEAS, GUIONES = Trabajo(ideas.buscar, "Preparando la búsqueda de ideas"), Trabajo(matriz.escribir, "Preparando la matriz")
EDITOR = edicion.Editor(TALLER.transcribir)
SUBIDOR, PUBLICADOR = cal.Publicador("subir"), cal.Publicador("publicar")


class Panel(BaseHTTPRequestHandler):
    server_version = "Enganxa"
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def responder(self, cuerpo, codigo=200, tipo="application/json; charset=utf-8"):
        if not isinstance(cuerpo, bytes):
            cuerpo = json.dumps(cuerpo, ensure_ascii=False).encode()
        self.send_response(codigo)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(cuerpo)))
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(cuerpo)

    def enviar(self, f, tipo, nombre=""):
        """Un archivo por partes: el navegador pide trozos para poder moverse por el video."""
        total = f.stat().st_size
        a, b, m = 0, total - 1, re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range") or "")
        m = m if m and (m[1] or m[2]) else None
        if m:
            a, b = (int(m[1]), min(int(m[2] or b), b)) if m[1] else (max(0, total - int(m[2])), b)
            if a > b:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{total}")
                self.send_header("Content-Length", "0")
                return self.end_headers()
        self.send_response(206 if m else 200)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(b - a + 1))
        self.send_header("Accept-Ranges", "bytes")
        if m:
            self.send_header("Content-Range", f"bytes {a}-{b}/{total}")
        if nombre:
            self.send_header("Content-Disposition", "attachment; filename*=UTF-8''" + quote(nombre))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        with f.open("rb") as x:
            x.seek(a)
            falta = b - a + 1
            while falta and (t := x.read(min(falta, 1 << 18))):
                self.wfile.write(t)
                falta -= len(t)

    def atender(self, accion):
        # Una web abierta en el navegador no debe poder leer ni mandar órdenes al panel.
        if self.headers.get("Host") not in (f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"):
            return self.responder({"error": "Acceso no permitido."}, 403)
        try:
            u = urlparse(self.path)
            with closing(cal.conectar()) as con:
                edicion.esquema(con)
                accion(con, u.path, {k: v[0] for k, v in parse_qs(u.query).items()})
        except n.ErrorEnganxa as e:
            self.responder({"error": str(e)}, 400)
        except (ValueError, KeyError, TypeError, AttributeError):
            self.responder({"error": "Petición no válida."}, 400)
        except (ConnectionError, TimeoutError):
            pass
        except Exception:
            traceback.print_exc()
            self.responder({"error": "Fallo interno. Mira la ventana de Enganxa."}, 500)

    def do_GET(self):
        self.atender(self.leer)

    def recibir(self, con, ruta, q):
        """Un video de este PC, que llega entero en el cuerpo de la petición."""
        falta = int(self.headers.get("Content-Length") or 0)
        if not 0 < falta <= cal.MAX_SUBIDA:
            raise n.ErrorEnganxa("El video está vacío o pesa más de 2 GB.")
        cal.CARPETA.mkdir(parents=True, exist_ok=True)
        crudo = cal.CARPETA / f"{uuid.uuid4().hex}.crudo"
        try:
            with crudo.open("wb") as f:
                while falta:
                    trozo = self.rfile.read(min(falta, 1 << 20))
                    if not trozo:
                        raise ConnectionError
                    f.write(trozo)
                    falta -= len(trozo)
            if ruta == "/api/ediciones/subida":
                with closing(edicion.conectar()) as con2:
                    return self.responder({"id": edicion.anadir(con2, EDITOR, q.get("ed", ""), crudo, q.get("nombre", "toma"))})
            if ruta == "/api/cutframe/subida":
                cutframe.mandar(crudo, q.get("nombre", "video"))
                return self.responder({"ok": True})
            self.responder(cal.preparar(crudo, q.get("nombre", "video")))
        finally:
            crudo.unlink(missing_ok=True)

    def do_POST(self):
        largo = int(self.headers.get("Content-Length") or 0)
        if self.path.split("?")[0] in ("/api/subida", "/api/cutframe/subida", "/api/ediciones/subida"):
            self.close_connection = True  # si se rechaza, quedaría el video a medio leer
            if self.headers.get("X-Enganxa") != "1":
                return self.responder({"error": "Acceso no permitido."}, 403)
            return self.atender(self.recibir)
        tope = 1 << 20 if re.fullmatch(r"/api/ediciones/[0-9a-f]{32}/plan", self.path) else 20000  # una edición larga ocupa más que cualquier otra orden
        crudo = self.rfile.read(min(largo, tope))
        # La cabecera propia obliga al navegador a pedir permiso si la orden viene de otra web.
        if self.headers.get("X-Enganxa") != "1" or largo > tope:
            return self.responder({"error": "Acceso no permitido."}, 403)
        self.atender(lambda con, ruta, q: self.ordenar(con, ruta, json.loads(crudo or b"{}")))

    def leer(self, con, ruta, q):
        if ruta == "/api/estado":
            return self.responder(TALLER.estado() | {"buscador": BUSCADOR.estado(), "calendario": SUBIDOR.version + PUBLICADOR.version, "publicando": PUBLICADOR.paso or SUBIDOR.paso, "ideas": IDEAS.estado(), "guiones": GUIONES.estado(), "editor": EDITOR.estado()})
        if ruta == "/api/calendario":
            return self.responder({"meta": ig.cuenta(), "zernio": zr.estado(), "cuentas": cal.cuentas(), "publicaciones": cal.lista(con)})
        if ruta == "/api/respuestas":
            z = zr.estado()
            return self.responder({"zernio": z, "lista": respuestas.lista() if z["conectado"] else []})
        if ruta == "/api/respuestas/videos":
            return self.responder(respuestas.publicaciones(q.get("cuenta", ""), q.get("traer") == "1"))
        if m := re.fullmatch(r"/api/respuestas/([0-9a-f]{24})", ruta):
            return self.responder(respuestas.una(m[1]))
        if m := re.fullmatch(r"/api/respuestas/([0-9a-f]{24})/actividad", ruta):
            return self.responder(respuestas.actividad(m[1]))
        if ruta == "/api/ideas":
            return self.responder({"lista": ideas.lista(con), "apify": apify.conectado(), "tope": apify.tope(), "nicho": ideas.mi_nicho(con)[0]})
        if ruta == "/api/guiones":
            return self.responder(matriz.ver(con))
        if ruta == "/api/ediciones":
            return self.responder(edicion.lista(con))
        if m := re.fullmatch(r"/api/ediciones/([0-9a-f]{32})", ruta):
            return self.responder(edicion.ver(con, m[1]))
        if m := re.fullmatch(r"/api/ediciones/([0-9a-f]{32})/(vista|ia)", ruta):
            edicion._existe(con, m[1])
            return self.responder((edicion.vista if m[2] == "vista" else edicion.para_ia)(con, m[1]))
        if ruta == "/api/ia":
            return self.responder(ia.cuentas_ia())
        if m := re.fullmatch(r"/api/ediciones/([0-9a-f]{32})/(\d+)/bajar", ruta):
            f, nombre = edicion.version(con, m[1], int(m[2]))
            return self.enviar(f, "video/mp4", nombre + ".mp4")
        if m := re.fullmatch(r"/edicion/([0-9a-f]{32})/([0-9a-f]{32}\.(mp4|jpg|png))", ruta):
            f = edicion.CARPETA / m[1] / m[2]
            return self.enviar(f, {"mp4": "video/mp4", "jpg": "image/jpeg", "png": "image/png"}[m[3]]) if f.is_file() else self.responder({"error": "No existe."}, 404)
        if ruta == "/api/cutframe":
            return self.responder({"exportados": cutframe.exportados(), "confirmar": cutframe.por_confirmar()})
        if ruta == "/api/cuentas":
            return self.responder(n.lista_cuentas(con))
        if ruta == "/api/sugerencias":
            return self.responder(n.sugerencias(con))
        if ruta == "/api/chats":
            return self.responder(ia.chats(con))
        if m := re.fullmatch(r"/api/chats/([0-9a-f-]{36})", ruta):
            return self.responder(ia.mensajes(con, m[1]))
        if ruta == "/api/videos":
            ids = [int(q["cuenta"])] if q.get("cuenta") else [r[0] for r in con.execute("SELECT id FROM cuentas")]
            return self.responder([v | {"analisis": v["analisis"] and {"hook": v["analisis"]["hook"]}} for i in ids for v in n.videos_de(con, i)])
        if m := re.fullmatch(rf"/api/video/({n.ES_VIDEO})", ruta):
            return self.responder(n.video(con, m[1]))
        if ruta == "/api/patrones":
            return self.responder(n.patrones(con, [int(i) for i in q.get("cuentas", "").split(",") if i]))
        if ruta == "/api/encargo":
            return self.responder({"texto": n.encargo(con, q["tipo"], q.get("video", ""), int(q.get("cuenta") or 0))})
        if ruta == "/api/conexion":
            return self.responder({"python": sys.executable.replace("pythonw.exe", "python.exe"), "archivo": str(n.RAIZ / "mcp_enganxa.py")})
        if m := re.fullmatch(rf"/media/({n.ES_VIDEO}(?:_inicio|_tira)?\.jpg)", ruta):
            f = n.MEDIA / m[1]
        elif ruta == "/letra.ttf":  # la misma letra con la que se exporta
            f = edicion.FUENTES / "OutfitEnganxa.ttf"
        elif m := re.fullmatch(r"/portada/([0-9a-f]{32}\.jpg)", ruta):
            f = cal.CARPETA / m[1]
        else:
            f = PANEL / {"/": "index.html"}.get(ruta, ruta.lstrip("/"))
            if f.parent != PANEL or ".." in ruta:
                return self.responder({"error": "No existe."}, 404)
        if not f.is_file():
            return self.responder({"error": "No existe."}, 404)
        tipo = {".js": "text/javascript", ".woff2": "font/woff2", ".ttf": "font/ttf", ".svg": "image/svg+xml"}.get(f.suffix) or mimetypes.guess_type(f.name)[0] or "application/octet-stream"
        self.responder(f.read_bytes(), tipo=tipo + ("; charset=utf-8" if tipo.startswith("text/") else ""))

    def ordenar(self, con, ruta, d):
        if ruta == "/api/cuentas":
            i = n.agregar_cuenta(con, d.get("usuario", ""), bool(d.get("propia")), d.get("nicho", ""), "instagram" if d.get("red") == "instagram" else "tiktok")
            u = "@" + con.execute("SELECT usuario FROM cuentas WHERE id=?", (i,)).fetchone()[0]
            TALLER.pedir("cuenta", i, u)
            if d.get("analizar"):
                TALLER.pedir("lote", i, u)
            return self.responder({"id": i})
        if ruta == "/api/ia":
            ia.elegir(str(d.get("ia") or ""))
            return self.responder(ia.cuentas_ia())
        if ruta == "/api/zernio/conectar":
            return self.responder(cal.conectar_zernio(con, str(d.get("clave") or "")))
        if ruta == "/api/zernio/actualizar":
            return self.responder(zr.refrescar())
        if ruta == "/api/zernio/enlazar":
            return self.responder({"url": zr.enlazar(str(d.get("red") or ""))})
        if ruta == "/api/zernio/desconectar":
            return self.responder({"quedan": cal.desconectar_zernio(con)})
        if ruta == "/api/respuestas":
            if d.get("id") and not re.fullmatch(r"[0-9a-f]{24}", str(d["id"])):
                raise n.ErrorEnganxa("Esa respuesta no existe.")
            return self.responder(respuestas.guardar(d))
        if m := re.fullmatch(r"/api/respuestas/([0-9a-f]{24})/(activar|pausar|borrar)", ruta):
            respuestas.borrar(m[1]) if m[2] == "borrar" else respuestas.activar(m[1], m[2] == "activar")
            return self.responder({"ok": True})
        if ruta == "/api/apify/conectar":
            return self.responder(apify.conectar(str(d.get("clave") or "")))
        if ruta == "/api/apify/desconectar":
            claves.borrar("apify")
            return self.responder({"ok": True})
        if ruta == "/api/ideas":
            if d.get("pagar") is True and not apify.conectado():
                raise n.ErrorEnganxa("Conecta Apify para incluir TikTok e Instagram.")
            IDEAS.empezar(str(d.get("tema") or ""), d.get("pagar") is True)
            return self.responder({"ok": True})
        if ruta == "/api/guiones":
            GUIONES.empezar(str(d.get("tema") or ""))
            return self.responder({"ok": True})
        if m := re.fullmatch(r"/api/(ideas|guiones)/([0-9a-f]{32})/borrar", ruta):
            (ideas if m[1] == "ideas" else matriz).borrar(con, m[2])
            return self.responder({"ok": True})
        if ruta == "/api/ediciones":
            return self.responder({"id": edicion.nueva(con)})
        if m := re.fullmatch(r"/api/ediciones/([0-9a-f]{32})/(mensaje|parar|borrar|quitar|calendario|cutframe|plan|empezar|restaurar|exportar)", ruta):
            ed, que = m[1], m[2]
            if que == "mensaje":
                return self.responder({"id": edicion.mandar(con, EDITOR, ed, str(d.get("texto") or ""), str(d.get("ref") or ""))})
            if m[2] == "plan":
                return self.responder(edicion.guardar(con, EDITOR, ed, d.get("plan"), int(d["rev"]), str(d.get("nota") or "")))
            if m[2] == "empezar":
                return self.responder(edicion.empezar(con, EDITOR, ed))
            if m[2] == "restaurar":
                return self.responder(edicion.restaurar(con, EDITOR, ed, int(d["paso"])))
            if m[2] == "exportar":
                return self.responder({"id": edicion.pedir_exportar(con, EDITOR, ed)})
            if que == "calendario":
                f, nombre = edicion.version(con, ed, int(d["paso"]))
                return self.responder(cal.preparar(f, nombre))
            if que == "cutframe":
                cutframe.mandar(*edicion.version(con, ed, int(d["paso"])))
            elif que == "parar":
                EDITOR.parar(ed)
            elif que == "quitar":
                edicion.quitar_toma(con, EDITOR, ed, str(d.get("toma") or ""))
            else:
                edicion.borrar(con, EDITOR, ed)
            return self.responder({"ok": True})
        if ruta == "/api/cutframe/confirmar":
            cutframe.confirmar(str(d.get("carpeta") or ""))
            return self.responder({"ok": True})
        if ruta == "/api/cutframe/abrir":
            return self.responder(cutframe.arrancar(self.server.server_port))
        if ruta == "/api/cutframe/ventana":
            cutframe.ventana()
            return self.responder({"ok": True})
        if ruta == "/api/cutframe/exportado":
            return self.responder(cal.preparar(cutframe.exportado(str(d.get("nombre") or "")), str(d.get("nombre"))))
        if ruta == "/api/instagram/conectar":
            return self.responder(ig.conectar(*(str(d.get(k) or "") for k in ("app", "secreta", "permiso", "elegida"))))
        if ruta == "/api/instagram/desconectar":
            cal.desconectar(con)
            return self.responder({"ok": True})
        if ruta == "/api/calendario":
            ids = cal.guardar_en(con, d)
            SUBIDOR.despertar.set()
            return self.responder({"ids": ids})
        if m := re.fullmatch(r"/api/calendario/([0-9a-f]{32})/borrar", ruta):
            cal.borrar(con, m[1], bool(d.get("historial")))
            return self.responder({"ok": True})
        if ruta == "/api/buscar":
            BUSCADOR.empezar(str(d.get("nicho") or ""))
            return self.responder({"ok": True})
        if ruta == "/api/chat":
            return self.chatear(str(d.get("chat") or ""), str(d.get("texto") or ""))
        if m := re.fullmatch(r"/api/chats/([0-9a-f-]{36})/parar", ruta):
            ia.parar(m[1])
            return self.responder({"ok": True})
        if m := re.fullmatch(r"/api/chats/([0-9a-f-]{36})/borrar", ruta):
            ia.borrar_chat(con, m[1])
            return self.responder({"ok": True})
        if m := re.fullmatch(rf"/api/video/({n.ES_VIDEO})/analizar", ruta):
            v = n.video(con, m[1])
            TALLER.pedir("video", v["id"], f"un video de @{v['usuario']}")
            return self.responder({"pedidos": 1})
        if m := re.fullmatch(r"/api/cuentas/(\d+)/(actualizar|analizar|editar|borrar)", ruta):
            i, que = int(m[1]), m[2]
            c = con.execute("SELECT usuario FROM cuentas WHERE id=?", (i,)).fetchone()
            if not c:
                raise n.ErrorEnganxa("Esa cuenta ya no existe.")
            if que == "actualizar":
                TALLER.pedir("cuenta", i, "@" + c[0])
            elif que == "analizar":
                ids = n.por_analizar(con, i)
                for v in ids:
                    TALLER.pedir("video", v, f"un video de @{c[0]}")
                return self.responder({"pedidos": len(ids)})
            elif que == "editar":
                con.execute("UPDATE cuentas SET propia=?, nicho=? WHERE id=?", (int(bool(d.get("propia"))), str(d.get("nicho", ""))[:60], i))
                con.commit()
            else:
                TALLER.borrar(con, i)
            return self.responder({"ok": True})
        self.responder({"error": "No existe."}, 404)


    def chatear(self, chat, texto):
        """Una línea JSON por evento, según van llegando."""
        eventos = ia.conversar(chat, texto, self.server.server_port)
        primero = next(eventos)  # los errores previos salen como respuesta normal
        self.close_connection = True
        try:
            self.send_response(200)
            self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Connection", "close")
            self.end_headers()
            try:
                for tipo, valor in (e for tanda in ((primero,), eventos) for e in tanda):
                    self.wfile.write((json.dumps({"t": tipo, "v": valor}, ensure_ascii=False) + "\n").encode())
                    self.wfile.flush()
            except n.ErrorEnganxa as e:
                self.wfile.write((json.dumps({"t": "error", "v": str(e)}, ensure_ascii=False) + "\n").encode())
            except (ConnectionError, TimeoutError):
                pass  # se pulsó «Parar» o se cerró la página
            except Exception:
                traceback.print_exc()
                self.wfile.write((json.dumps({"t": "error", "v": "Fallo interno. Mira la ventana de Enganxa."}, ensure_ascii=False) + "\n").encode())
        finally:
            eventos.close()


class Servidor(ThreadingHTTPServer):
    allow_reuse_address = False  # en Windows permitiría abrir dos paneles en el mismo puerto
    daemon_threads = True


def _es_enganxa(dire: str) -> bool:
    try:
        with urllib.request.urlopen(dire + "/api/estado", timeout=5) as r:
            return {"calendario", "guiones", "editor"} <= set(json.loads(r.read(200_000)))
    except (OSError, ValueError, TypeError):
        return False


if __name__ == "__main__":
    if falta := [x for x in ("ffmpeg", "ffprobe") if not shutil.which(x)]:
        sys.exit(f"Falta {' y '.join(falta)}. Ejecuta «Instalar.cmd» y vuelve a abrir Enganxa.")
    puerto = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else PUERTO
    dire = f"http://127.0.0.1:{puerto}"
    try:
        s = Servidor(("127.0.0.1", puerto), Panel)
    except OSError:
        if not _es_enganxa(dire):  # no se abre: podría ser cualquier otra página
            sys.exit(f"Otro programa está usando el puerto {puerto} de este PC. Ciérralo y vuelve a abrir Enganxa.")
        print(f"Enganxa ya está abierto en {dire}")
        if "--abrir" in sys.argv:
            webbrowser.open(dire)
        sys.exit(0)
    with closing(cal.conectar()) as con:
        cal.limpiar(con)
    with closing(edicion.conectar()) as con:
        edicion.recuperar(con, EDITOR)
    TALLER.start()
    EDITOR.start()
    SUBIDOR.start()
    PUBLICADOR.start()
    print(f"Enganxa está en {dire}\nDeja esta ventana abierta mientras lo uses.", flush=True)
    if "--abrir" in sys.argv:
        webbrowser.open(dire)
    s.serve_forever()
