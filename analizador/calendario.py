"""Calendario de publicaciones y los hilos que las mandan.

Por Zernio (lo normal): el video se manda en cuanto se programa y Zernio lo publica a su hora, aunque
el PC esté apagado. Cada envío lleva un número propio, así que repetirlo no crea otra publicación.
Por Meta: se sube unos minutos antes y se publica desde aquí a la hora exacta. Cada subida tiene una
reserva en Instagram que solo puede publicarse una vez: por eso reintentar no lo publica dos veces.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import sqlite3
import subprocess
import threading
import time
import traceback
import uuid
from contextlib import closing

import claves
import instagram as ig
import nucleo as n
import zernio as zr

CARPETA = n.DATOS / "publicar"
ANTES = 600            # se empieza a subir 10 minutos antes
MARGEN = 3600          # con más de una hora de retraso se pregunta antes de publicar
MAX_SUBIDA = 2_000_000_000
MAX_META = 300_000_000
VIVOS = ("programada", "enviando", "agendada", "procesando", "lista", "publicando")
CAMBIABLES = ("borrador", "programada", "procesando", "lista", "agendada", "fallida", "perdida")
ENLACES = ("https://www.instagram.com/", "https://www.tiktok.com/")

ESQUEMA = """
CREATE TABLE IF NOT EXISTS publicaciones(
  id TEXT PRIMARY KEY, ig TEXT DEFAULT '', archivo TEXT NOT NULL, nombre TEXT, duracion REAL, texto TEXT DEFAULT '',
  prueba TEXT DEFAULT '', portada_ms INTEGER DEFAULT 0, cuando REAL, estado TEXT NOT NULL, rev INTEGER DEFAULT 0,
  contenedor TEXT DEFAULT '', subido REAL, intentos INTEGER DEFAULT 0, espera REAL DEFAULT 0,
  media TEXT DEFAULT '', enlace TEXT DEFAULT '', error TEXT DEFAULT '', creada REAL, publicada REAL);
CREATE UNIQUE INDEX IF NOT EXISTS un_video ON publicaciones(archivo);
"""


def conectar():
    con = n.conectar()
    con.executescript(ESQUEMA)
    hay = {r[1] for r in con.execute("PRAGMA table_info(publicaciones)")}
    for col, defecto in (("via", "''"), ("red", "'instagram'"), ("usuario", "''"), ("opciones", "'{}'")):
        if col not in hay:
            try:
                con.execute(f"ALTER TABLE publicaciones ADD COLUMN {col} TEXT DEFAULT {defecto}")
            except sqlite3.OperationalError:
                pass  # otro hilo la añadió a la vez
    return con


def cuentas() -> list[dict]:
    """Dónde se puede publicar."""
    m = ig.cuenta()
    return [c | {"via": "zernio"} for c in zr.estado()["cuentas"]] + (
        [{"id": m["id"], "red": "instagram", "usuario": m["usuario"], "bien": True, "via": ""}] if m and m["id"] else [])


# ---------------------------------------------------------------- video

def _ff(*args, limite=900) -> subprocess.CompletedProcess:
    try:
        return subprocess.run(args, capture_output=True, timeout=limite, creationflags=n.SIN_VENTANA)
    except subprocess.TimeoutExpired:
        raise n.ErrorEnganxa("Preparar el video tardó demasiado.")


def medir(f) -> dict:
    r = _ff("ffprobe", "-v", "error", "-show_format", "-show_streams", "-of", "json", str(f), limite=60)
    try:
        d = json.loads(r.stdout)
        v = next(s for s in d["streams"] if s["codec_type"] == "video" and not s.get("disposition", {}).get("attached_pic"))
        a = next((s for s in d["streams"] if s["codec_type"] == "audio"), None)
        arriba, abajo = (v.get("avg_frame_rate") or "0/1").split("/")
        return {"duracion": float(d["format"]["duration"]), "peso": int(d["format"]["size"]), "ritmo": int(d["format"].get("bit_rate") or 0),
                "video": v["codec_name"], "ancho": v["width"], "alto": v["height"], "color": v.get("pix_fmt"),
                "fps": int(arriba) / (int(abajo) or 1), "audio": a and a["codec_name"], "hz": int(a["sample_rate"]) if a else 0,
                "canales": a["channels"] if a else 0, "mp4": "mp4" in d["format"]["format_name"]}
    except (StopIteration, KeyError, ValueError):
        raise n.ErrorEnganxa("Ese archivo no es un video que se pueda leer.")


def _vale(m: dict) -> bool:
    return (m["mp4"] and m["video"] in ("h264", "hevc") and m["color"] in ("yuv420p", "yuvj420p") and 23 <= m["fps"] <= 60.01 and max(m["ancho"], 0) <= 1920
            and m["ritmo"] <= 25_000_000 and m["peso"] <= MAX_META and (not m["audio"] or m["audio"] == "aac" and m["hz"] <= 48000 and m["canales"] <= 2))


def preparar(crudo, nombre: str) -> dict:
    """Deja el video como lo pide Instagram. Solo lo recodifica si hace falta."""
    m = medir(crudo)
    if not 3 <= m["duracion"] <= 900:
        raise n.ErrorEnganxa("Instagram solo admite Reels de entre 3 segundos y 15 minutos.")
    clave = uuid.uuid4().hex
    final = CARPETA / f"{clave}.mp4"
    igual = _vale(m)
    if igual:
        r = _ff("ffmpeg", "-v", "error", "-y", "-i", str(crudo), "-map", "0:V:0", "-map", "0:a:0?", "-c", "copy", "-movflags", "+faststart", str(final))
    else:
        tope = min(20_000, int(MAX_META * 8 * 0.9 / m["duracion"] / 1000) - 128)
        r = _ff("ffmpeg", "-v", "error", "-y", "-i", str(crudo), "-map", "0:V:0", "-map", "0:a:0?",
                "-vf", "scale='trunc(min(1080,iw)/2)*2':-2,format=yuv420p", "-r", str(round(min(60, max(24, m["fps"])), 3)), "-c:v", "libx264", "-preset", "fast", "-crf", "18",
                "-maxrate", f"{tope}k", "-bufsize", f"{tope}k", "-flags", "+cgop", "-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart", str(final))
    if r.returncode or not final.exists():
        final.unlink(missing_ok=True)
        raise n.ErrorEnganxa("No se pudo preparar el video. Prueba a exportarlo otra vez en MP4.")
    if final.stat().st_size > MAX_META:
        final.unlink(missing_ok=True)
        raise n.ErrorEnganxa("El video pesa más de 300 MB incluso comprimido.")
    foto(clave, 0)
    vertical = m["alto"] > m["ancho"]
    return {"archivo": clave, "nombre": nombre[:120], "duracion": m["duracion"], "recodificado": not igual,
            "aviso": "" if vertical else "El video no es vertical: Instagram lo mostrará recortado o con franjas."}


def foto(clave: str, ms: int) -> None:
    _ff("ffmpeg", "-v", "error", "-y", "-ss", f"{ms / 1000:.3f}", "-i", str(CARPETA / f"{clave}.mp4"), "-frames:v", "1", "-vf", "scale=360:-2", str(CARPETA / f"{clave}.jpg"), limite=60)


def limpiar(con) -> None:
    """Al abrir: fuera los videos que se subieron y no llegaron a guardarse."""
    CARPETA.mkdir(parents=True, exist_ok=True)
    usados = {r[0] for r in con.execute("SELECT archivo FROM publicaciones")}
    for f in CARPETA.iterdir():
        if f.is_file() and f.stem.split(".")[0] not in usados and time.time() - f.stat().st_mtime > 86400:
            f.unlink(missing_ok=True)


# ---------------------------------------------------------------- publicaciones

def lista(con) -> list[dict]:
    # Todo lo pendiente y lo publicado en los últimos seis meses.
    return [{k: r[k] for k in r.keys() if k not in ("contenedor", "espera", "media")} for r in con.execute(
        "SELECT * FROM publicaciones WHERE estado<>'publicada' OR publicada>? ORDER BY cuando IS NULL, cuando", (time.time() - 183 * 86400,))]


def _revisar_texto(t: str) -> str:
    t = t.replace("\r\n", "\n").strip()
    if len(t) > 2200:
        raise n.ErrorEnganxa(f"El texto tiene {len(t)} caracteres y el máximo es 2.200.")
    if len(re.findall(r"#\w+", t)) > 30:
        raise n.ErrorEnganxa("Instagram admite 30 hashtags como máximo.")
    if len(re.findall(r"(?<!\w)@[\w.]+", t)) > 20:
        raise n.ErrorEnganxa("Instagram admite 20 menciones como máximo.")
    return t


def _destino(d: dict, duracion: float, prueba: str) -> dict:
    """Comprueba la cuenta elegida y lo que exige su red."""
    cs = cuentas()
    if not cs:
        raise n.ErrorEnganxa("Conecta tu Instagram o tu TikTok antes de programar. Mientras tanto puedes guardarlo como borrador.")
    c = next((c for c in cs if c["id"] == d.get("cuenta")), None)
    if not c:
        raise n.ErrorEnganxa("La cuenta conectada cambió. Recarga la página y elige dónde publicar.")
    if not c["bien"]:
        raise n.ErrorEnganxa(f"@{c['usuario']} se desconectó de Zernio. Vuelve a conectarla y pulsa «Actualizar cuentas».")
    o = {}
    if c["red"] == "tiktok":
        t = d.get("tiktok") if isinstance(d.get("tiktok"), dict) else {}
        o = {k: t.get(k) is True for k in ("comentarios", "duos", "pegar", "permiso")}
        if not o["permiso"]:
            raise n.ErrorEnganxa("TikTok exige que confirmes que viste el video y autorizas su publicación.")
        if duracion > 600:
            raise n.ErrorEnganxa("TikTok admite videos de 10 minutos como máximo.")
    return {"ig": c["id"], "via": c["via"], "red": c["red"], "usuario": c["usuario"], "opciones": json.dumps(o), "prueba": prueba if c["red"] == "instagram" else ""}


def _retirar(p) -> None:
    """Si ya está en Zernio, se quita de allí antes de cambiarla o borrarla aquí."""
    if p["via"] != "zernio" or not p["contenedor"]:
        return
    if p["estado"] == "agendada" and 0 <= p["cuando"] - time.time() < 60:
        raise n.ErrorEnganxa("Falta menos de un minuto para que se publique: ya no se puede cambiar.")
    try:
        zr.borrar(p["contenedor"])
    except zr.YaSalio:
        raise
    except n.ErrorEnganxa:
        if p["estado"] == "agendada":  # las que fallaron ya no van a salir: no hace falta Zernio para quitarlas
            raise


def _copiar(clave: str) -> str:
    otra = uuid.uuid4().hex
    for x in ("mp4", "jpg"):
        try:
            os.link(CARPETA / f"{clave}.{x}", CARPETA / f"{otra}.{x}")
        except OSError:
            if (CARPETA / f"{clave}.{x}").exists():
                shutil.copyfile(CARPETA / f"{clave}.{x}", CARPETA / f"{otra}.{x}")
    return otra


def guardar_en(con, d: dict) -> list[str]:
    """Un mismo video en varias cuentas: una publicación por cuenta, cada una con su resultado."""
    cs = list(dict.fromkeys(str(c) for c in d.get("cuentas") or []))
    if d.get("id") or len(cs) < 2 or d.get("cuando") is None:
        return [guardar(con, d | ({"cuenta": cs[0]} if cs else {}))]
    archivo = str(d.get("archivo") or "")
    if not re.fullmatch(r"[0-9a-f]{32}", archivo) or not (CARPETA / f"{archivo}.mp4").is_file():
        raise n.ErrorEnganxa("Elige el video.")
    duracion = medir(CARPETA / f"{archivo}.mp4")["duracion"]
    for c in cs:  # antes de guardar la primera, que valgan todas
        _destino(d | {"cuenta": c}, duracion, "")
    copias = [archivo] + [_copiar(archivo) for _ in cs[1:]]
    try:  # todas o ninguna
        return [guardar(con, d | {"cuenta": c, "archivo": a}, cerrar=a == copias[-1]) for c, a in zip(cs, copias)]
    except Exception:
        con.rollback()
        raise


def guardar(con, d: dict, cerrar: bool = True) -> str:
    """Crea o cambia una publicación. Sin fecha queda como borrador."""
    id_, texto, prueba = str(d.get("id") or ""), _revisar_texto(str(d.get("texto") or "")), str(d.get("prueba") or "")
    if prueba not in ("", "MANUAL", "SS_PERFORMANCE"):
        raise n.ErrorEnganxa("Tipo de Reel desconocido.")
    vieja = None
    if id_:
        vieja = con.execute("SELECT * FROM publicaciones WHERE id=?", (id_,)).fetchone()
        if not vieja:
            raise n.ErrorEnganxa("Esa publicación ya no existe.")
        if d.get("rev") != vieja["rev"]:
            raise n.ErrorEnganxa("Esta publicación cambió mientras la editabas. Ciérrala y vuelve a abrirla.")
        archivo, nombre, duracion = vieja["archivo"], vieja["nombre"], vieja["duracion"]
    else:
        archivo, nombre = str(d.get("archivo") or ""), str(d.get("nombre") or "")[:120]
        if not re.fullmatch(r"[0-9a-f]{32}", archivo) or not (CARPETA / f"{archivo}.mp4").is_file():
            raise n.ErrorEnganxa("Elige el video.")
        if con.execute("SELECT 1 FROM publicaciones WHERE archivo=?", (archivo,)).fetchone():
            raise n.ErrorEnganxa("Ese video ya se guardó. Recarga la página para verlo.")
        duracion = medir(CARPETA / f"{archivo}.mp4")["duracion"]
    portada = max(0, min(int(float(d.get("portada") or 0) * 1000), int(duracion * 1000) - 100))
    cuando = d.get("cuando")
    estado, a = "borrador", {"ig": "", "via": "", "red": "instagram", "usuario": "", "opciones": "{}", "prueba": prueba}
    if cuando is not None:
        cuando = float(cuando)
        if not time.time() - 120 <= cuando <= time.time() + 366 * 86400:
            raise n.ErrorEnganxa("Esa fecha ya pasó o está a más de un año.")
        estado, a = "programada", _destino(d, duracion, prueba)
    if vieja:
        if vieja["estado"] not in CAMBIABLES:
            raise n.ErrorEnganxa("Se está enviando o ya se publicó: no se puede cambiar.")
        _retirar(vieja)
        marcas = ",".join("?" * len(CAMBIABLES))
        r = con.execute(f"""UPDATE publicaciones SET ig=?,via=?,red=?,usuario=?,opciones=?,texto=?,prueba=?,portada_ms=?,cuando=?,estado=?,rev=rev+1,contenedor='',media='',subido=NULL,
                         intentos=0,espera=0,error='' WHERE id=? AND rev=? AND contenedor=? AND estado IN ({marcas})""",
                        (a["ig"], a["via"], a["red"], a["usuario"], a["opciones"], texto, a["prueba"], portada, cuando, estado, id_, vieja["rev"], vieja["contenedor"], *CAMBIABLES))  # «contenedor»: si se envió entretanto, hay que retirarla antes
        if not r.rowcount:
            con.rollback()
            raise n.ErrorEnganxa("Se envió justo ahora. Ciérrala, vuelve a abrirla y repite el cambio.")
    else:
        id_ = uuid.uuid4().hex
        try:
            con.execute("INSERT INTO publicaciones(id,ig,via,red,usuario,opciones,archivo,nombre,duracion,texto,prueba,portada_ms,cuando,estado,creada) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                        (id_, a["ig"], a["via"], a["red"], a["usuario"], a["opciones"], archivo, nombre, duracion, texto, a["prueba"], portada, cuando, estado, time.time()))
        except sqlite3.IntegrityError:
            con.rollback()
            raise n.ErrorEnganxa("Ese video ya se guardó. Recarga la página para verlo.") from None
    if cerrar:
        con.commit()
    if portada != (vieja["portada_ms"] if vieja else 0):
        try:
            foto(archivo, portada)
        except (n.ErrorEnganxa, OSError):
            pass  # ya está guardada: la miniatura solo es para verla aquí
    return id_


def borrar(con, id_: str, historial: bool = False) -> None:
    """Cancela una pendiente o, con «historial», quita de la lista una que ya está en Instagram."""
    p = con.execute("SELECT * FROM publicaciones WHERE id=?", (id_,)).fetchone()
    if p and not historial and p["estado"] in CAMBIABLES:
        _retirar(p)
    # Si se está publicando en este momento, quitarla de aquí no la quitaría de Instagram.
    r = con.execute("DELETE FROM publicaciones WHERE id=? AND " + ("estado='publicada'" if historial else "estado NOT IN ('enviando','publicando','publicada')") + " AND contenedor=?", (id_, p["contenedor"] if p else ""))
    con.commit()
    if not p or not r.rowcount:
        raise n.ErrorEnganxa("Ya no se puede cancelar: se está enviando o ya se publicó. Míralo en Instagram o TikTok.")
    for x in ("mp4", "jpg"):
        try:
            (CARPETA / f"{p['archivo']}.{x}").unlink(missing_ok=True)
        except OSError:
            pass  # se está subiendo: se limpia al volver a abrir


def desconectar(con) -> None:
    if con.execute("SELECT 1 FROM publicaciones WHERE estado='publicando'").fetchone():
        raise n.ErrorEnganxa("Hay un Reel publicándose. Espera a que termine.")
    con.execute("UPDATE publicaciones SET estado='borrador',rev=rev+1,contenedor='',error='' WHERE via='' AND estado IN ('programada','procesando','lista')")
    con.commit()
    ig.desconectar()


def conectar_zernio(con, clave: str) -> dict:
    suyas = {r[0] for r in con.execute("SELECT ig FROM publicaciones WHERE via='zernio' AND estado IN ('enviando','agendada')")}
    return zr.conectar(clave, suyas)


def desconectar_zernio(con) -> int:
    """Lo programado se quita de Zernio y vuelve a borrador. Devuelve cuántas no se pudieron quitar."""
    quedan = 0
    for p in con.execute("SELECT * FROM publicaciones WHERE via='zernio' AND estado IN ('enviando','programada','agendada') ORDER BY estado<>'enviando'").fetchall():
        error = ""
        try:
            if p["estado"] == "enviando":
                zr.buscar(p)
                raise n.ErrorEnganxa("Hay un video enviándose a Zernio. Espera unos segundos.")
            _retirar(p)
        except ig.SinPermiso:  # la clave ya no vale: solo se puede quitar en su web
            quedan, error = quedan + 1, "Estaba programada en Zernio y la clave ya no vale. Entra en zernio.com y quítala allí, o se publicará."
        con.execute("UPDATE publicaciones SET estado='borrador',rev=rev+1,contenedor='',error=? WHERE id=? AND rev=? AND estado=?", (error, p["id"], p["rev"], p["estado"]))
        con.commit()
    if con.execute("SELECT 1 FROM publicaciones WHERE estado IN ('enviando','agendada')").fetchone():
        raise n.ErrorEnganxa("Un video se envió a Zernio justo ahora. Pulsa «Desconectar» otra vez.")
    claves.borrar("zernio")
    return quedan


# ---------------------------------------------------------------- publicador

class Publicador(threading.Thread):
    """Hacen falta dos: uno sube y otro publica, para que una subida lenta no retrase a los demás."""

    def __init__(self, tarea: str = ""):
        super().__init__(daemon=True)
        self.estados = {"subir": ("programada", "enviando"), "publicar": ("procesando", "lista", "publicando", "agendada")}.get(tarea, VIVOS)
        self.version = 0
        self.paso = ""
        self.despertar = threading.Event()

    def run(self):
        while True:
            try:
                with closing(conectar()) as con:
                    self.vuelta(con)
            except Exception:
                traceback.print_exc()
            self.despertar.wait(5)
            self.despertar.clear()

    def vuelta(self, con):
        ahora = time.time()
        for p in con.execute(f"""SELECT * FROM publicaciones WHERE estado IN ({','.join('?' * len(self.estados))}) AND (cuando<? OR via='zernio' AND estado<>'agendada') AND espera<=?
                                 ORDER BY estado='programada', cuando""", (*self.estados, ahora + ANTES, ahora)).fetchall():
            try:
                self.avanzar(con, p)
            except ig.SinRed as e:
                self.reintentar(con, p, str(e))
            except n.ErrorEnganxa as e:
                self.fallar(con, p, str(e))
            except OSError:
                self.fallar(con, p, "No se pudo leer el video guardado.")
            finally:
                self.paso = ""
            if p["estado"] == "programada":
                return  # vuelve a mirar: otra puede haber cambiado mientras se subía

    def _pasar(self, con, p, **c) -> bool:
        """Cambia la publicación solo si nadie la editó, la quitó ni la movió entretanto."""
        r = con.execute(f"UPDATE publicaciones SET {','.join(k + '=?' for k in c)} WHERE id=? AND rev=? AND estado=?",
                        (*c.values(), p["id"], p["rev"], p["estado"]))
        con.commit()
        self.version += r.rowcount
        return bool(r.rowcount)

    def fallar(self, con, p, error):
        self._pasar(con, p, estado="fallida", error=error)

    def reintentar(self, con, p, error):
        k = p["intentos"] + 1
        self._pasar(con, p, intentos=k, espera=time.time() + min(300, 15 * 2 ** min(k, 5)), error=f"{error} Se vuelve a intentar solo.")

    def avanzar(self, con, p):
        ahora, e = time.time(), p["estado"]
        if e == "agendada":
            self.seguir(con, p)
        elif e == "enviando":
            self.enviar(con, p)
        elif e != "publicando" and ahora > p["cuando"] + MARGEN:
            self._pasar(con, p, estado="perdida", error="Pasó más de una hora de su momento. " + (p["error"] or "Enganxa estaba cerrado o el PC apagado."))
        elif e == "programada" and p["via"] == "zernio":
            self.paso = "Mandando un video a Zernio"
            url = zr.subir(CARPETA / f"{p['archivo']}.mp4")
            if self._pasar(con, p, estado="enviando", media=url, subido=time.time(), intentos=0, espera=0, error=""):  # desde aquí no se puede editar
                self.enviar(con, con.execute("SELECT * FROM publicaciones WHERE id=?", (p["id"],)).fetchone())
        elif e == "programada":
            self.paso = "Subiendo un Reel a Instagram"
            c = ig.crear(p["ig"], p["texto"], p["prueba"], p["portada_ms"])
            ig.subir(p["ig"], c, CARPETA / f"{p['archivo']}.mp4")
            self._pasar(con, p, estado="procesando", contenedor=c, subido=time.time(), intentos=0, espera=0, error="")
        elif e == "procesando":
            s, detalle = ig.situacion(p["ig"], p["contenedor"])
            if s == "FINISHED":
                self._pasar(con, p, estado="lista", intentos=0, espera=0, error="")
            elif s in ("ERROR", "EXPIRED"):
                self.fallar(con, p, "Instagram no pudo procesar el video. " + detalle)
            else:
                self._pasar(con, p, espera=ahora + 15)
        elif e == "lista":
            if ahora < p["cuando"]:
                return
            if self._pasar(con, p, estado="publicando"):  # desde aquí ya no se puede editar ni quitar
                self.publicar(con, con.execute("SELECT * FROM publicaciones WHERE id=?", (p["id"],)).fetchone())
        else:
            self.publicar(con, p, dudosa=True)

    def enviar(self, con, p):
        """Pide a Zernio que la publique a su hora. Repetir la petición devuelve la misma, no crea otra."""
        self.paso = "Programando en Zernio"
        tarde = time.time() > min(p["cuando"] + MARGEN, p["subido"] + 82800)  # Zernio recuerda cada envío 24 horas
        try:
            post = zr.buscar(p) if tarde or p["intentos"] else ""
        except ig.SinPermiso as e:  # pudo llegar: hasta saberlo no se deja repetir
            return self._pasar(con, p, espera=time.time() + 60, error=f"{e} No se sabe si este video llegó a programarse.")
        if tarde and not post:
            return self._pasar(con, p, estado="perdida", error="No llegó a Zernio a tiempo. Elige otra hora.")
        try:
            post = post or zr.crear(p, p["media"])
        except ig.SinRed as e:
            return self.reintentar(con, p, str(e))
        except zr.NoEsta:
            return self.fallar(con, p, "Zernio no encuentra esa cuenta. Pulsa «Actualizar cuentas» y elígela otra vez.")
        except n.ErrorEnganxa as e:
            return self.fallar(con, p, str(e))
        self._pasar(con, p, estado="agendada", contenedor=post, media="", intentos=0, espera=0, error="")

    def seguir(self, con, p):
        """Pasada su hora, pregunta a Zernio cómo fue."""
        ahora = time.time()
        if ahora < p["cuando"]:
            return
        try:
            s, enlace, error = zr.ver(p["contenedor"])
        except zr.NoEsta:
            return self.fallar(con, p, "Ya no está en Zernio: alguien la borró allí.")
        except ig.SinPermiso as e:  # seguirá programada allí: no se da por perdida
            return self._pasar(con, p, espera=ahora + 300, error=f"{e} No se sabe si se publicó.")
        if s == "published":
            self._hecha(con, p, "", enlace)
        elif s in ("failed", "partial", "cancelled", "draft"):
            self.fallar(con, p, f"{zr.REDES[p['red']]} no la publicó. " + (error or "Mira el detalle en zernio.com."))
        else:
            self._pasar(con, p, espera=ahora + (15 if ahora < p["cuando"] + 600 else 120), error="" if ahora < p["cuando"] + 600 else "Zernio todavía la tiene en cola.")

    def _hecha(self, con, p, media, url):
        if not self._pasar(con, p, estado="publicada", media=media, enlace=url if url.startswith(ENLACES) else "", error="", publicada=time.time()):
            return  # cambió entretanto: su video todavía hace falta
        try:
            (CARPETA / f"{p['archivo']}.mp4").unlink(missing_ok=True)  # el original sigue en su sitio; esto era una copia
        except OSError:
            pass

    def publicar(self, con, p, dudosa=False):
        """Si en un intento anterior no llegó la respuesta, antes de repetir se pregunta qué pasó."""
        self.paso = "Publicando en Instagram"
        media = ""
        try:
            if dudosa:
                s, detalle = ig.situacion(p["ig"], p["contenedor"])
                if s in ("ERROR", "EXPIRED"):
                    return self.fallar(con, p, "Instagram no lo publicó. " + detalle)
                if s != "PUBLISHED" and time.time() > p["cuando"] + MARGEN + 600:
                    return self._pasar(con, p, estado="perdida", error="No se pudo publicar en la hora siguiente a su momento.")
            if not dudosa or s != "PUBLISHED":
                media = ig.publicar(p["ig"], p["contenedor"])
        except ig.SinRed as e:
            return self.reintentar(con, p, str(e))
        except n.ErrorEnganxa as e:
            if dudosa or isinstance(e, ig.SinPermiso):
                return self.fallar(con, p, f"{e} Mira en Instagram si llegó a publicarse antes de repetirlo.")
            return self.fallar(con, p, str(e))
        url = ""
        try:
            url = ig.enlace(p["ig"], media) if media else ""
        except n.ErrorEnganxa:
            pass  # está publicado: el enlace es un extra
        self._hecha(con, p, media, url)
