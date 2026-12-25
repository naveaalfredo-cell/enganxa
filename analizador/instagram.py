"""Conexión con Instagram por la API oficial de Meta (entrando con Facebook).

El permiso de la página se guarda cifrado con la cuenta de Windows de quien usa el PC.
La clave secreta de la app se usa una vez para pedirlo y no se guarda.
"""
from __future__ import annotations

import ctypes
import http.client
import json
import os
import threading
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import nucleo as n

VERSION = "v27.0"
GRAPH = os.environ.get("ENGANXA_GRAPH") or "https://graph.facebook.com"      # se cambian solo en las pruebas
SUBIDA = os.environ.get("ENGANXA_SUBIDA") or "https://rupload.facebook.com"
FICHERO = n.DATOS / "instagram.clave"
PUBLICAR = {"instagram_basic", "instagram_content_publish", "pages_show_list", "pages_read_engagement"}
_CERROJO = threading.Lock()


class SinRed(n.ErrorEnganxa):
    """No se sabe si Meta recibió la petición: se puede reintentar con cuidado."""


class SinPermiso(n.ErrorEnganxa):
    """La conexión ya no vale: hay que volver a conectar."""


# ---------------------------------------------------------------- cifrado de Windows

class _Bloque(ctypes.Structure):
    _fields_ = [("largo", ctypes.c_uint32), ("datos", ctypes.POINTER(ctypes.c_char))]


def _dpapi(funcion: str, datos: bytes) -> bytes:
    if os.name != "nt":
        raise n.ErrorEnganxa("Guardar la conexión solo funciona en Windows.")
    buf = ctypes.create_string_buffer(datos, len(datos))
    ent, sal = _Bloque(len(datos), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char))), _Bloque()
    f = getattr(ctypes.WinDLL("crypt32", use_last_error=True), funcion)
    f.argtypes = [ctypes.POINTER(_Bloque), ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_uint32, ctypes.POINTER(_Bloque)]
    if not f(ctypes.byref(ent), None, None, None, None, 1, ctypes.byref(sal)):  # 1: sin ventanas
        raise n.ErrorEnganxa("Windows no pudo abrir la conexión guardada. Vuelve a conectar Instagram.")
    try:
        return ctypes.string_at(sal.datos, sal.largo)
    finally:
        libre = ctypes.WinDLL("kernel32").LocalFree
        libre.argtypes = [ctypes.c_void_p]
        libre(sal.datos)


def _guardar(d: dict) -> None:
    n.DATOS.mkdir(parents=True, exist_ok=True)
    tmp = FICHERO.with_suffix(".tmp")
    tmp.write_bytes(_dpapi("CryptProtectData", json.dumps(d).encode()))
    os.replace(tmp, FICHERO)


def _leer() -> dict | None:
    with _CERROJO:
        if not FICHERO.exists():
            return None
        try:
            return json.loads(_dpapi("CryptUnprotectData", FICHERO.read_bytes()))
        except ValueError:
            raise SinPermiso("La conexión guardada está dañada. Vuelve a conectar Instagram.")


def cuenta() -> dict | None:
    """Lo que se puede enseñar en el panel: nunca incluye el permiso."""
    try:
        d = _leer()
    except n.ErrorEnganxa as e:
        return {"id": "", "usuario": "", "aviso": str(e)}
    return d and {"id": d["id"], "usuario": d["usuario"], "aviso": d.get("aviso", "")}


def desconectar() -> None:
    with _CERROJO:
        FICHERO.unlink(missing_ok=True)


# ---------------------------------------------------------------- peticiones

def _explicar(cuerpo: bytes, codigo: int) -> n.ErrorEnganxa:
    try:
        d = json.loads(cuerpo)
        e = d.get("error") or json.loads(d["debug_info"]["message"]).get("error") or {}
    except (ValueError, KeyError, TypeError, AttributeError):
        e = {}
    if not isinstance(e, dict):
        e = {}
    num = e.get("code")
    texto = str(e.get("error_user_msg") or e.get("message") or f"código {codigo}")[:300]
    if num in (190, 102):
        return SinPermiso("La conexión con Instagram caducó o se retiró. Vuelve a conectarla.")
    if num in (10, 200) or num is not None and 200 < num < 300:
        return n.ErrorEnganxa(f"Falta un permiso de Meta: {texto}")
    if num in (4, 17, 32, 613, 80002):
        return SinRed("Meta pide esperar: se hicieron demasiadas peticiones.")
    if codigo >= 500 or num in (1, 2) or e.get("is_transient"):
        return SinRed(f"Meta tiene un fallo temporal: {texto}")
    return n.ErrorEnganxa(f"Instagram no lo aceptó: {texto}")


def _pedir(req: urllib.request.Request, limite: int) -> dict:
    try:
        with urllib.request.urlopen(req, timeout=limite) as r:
            d = json.loads(r.read())
    except urllib.error.HTTPError as e:
        try:
            cuerpo = e.read()
        except OSError:
            cuerpo = b""
        raise _explicar(cuerpo, e.code) from None
    except (OSError, http.client.HTTPException, ValueError):
        raise SinRed("No hay conexión con Instagram.") from None
    if not isinstance(d, dict):
        raise SinRed("Instagram devolvió una respuesta que no se entiende.")
    return d


def graph(ruta: str, clave: str, datos: dict | None = None, **q) -> dict:
    url = f"{GRAPH}/{VERSION}/{ruta}" + ("?" + urllib.parse.urlencode(q) if q else "")
    cuerpo = None if datos is None else json.dumps(datos).encode()
    cab = {"Authorization": f"Bearer {clave}"} if clave else {}
    if cuerpo is not None:
        cab["Content-Type"] = "application/json"
    return _pedir(urllib.request.Request(url, cuerpo, cab), 60)


# ---------------------------------------------------------------- conectar

def conectar(app: str, secreta: str, permiso: str, elegida: str = "") -> dict:
    """Cambia el permiso de una hora por el de la página, que no caduca por fecha."""
    app, secreta, permiso = app.strip(), secreta.strip(), permiso.strip()
    if not app.isdigit():
        raise n.ErrorEnganxa("El identificador de la app son solo números.")
    if not secreta or not permiso:
        raise n.ErrorEnganxa("Faltan la clave secreta o el token de acceso.")
    try:
        largo = graph("oauth/access_token", "", grant_type="fb_exchange_token", client_id=app, client_secret=secreta, fb_exchange_token=permiso)["access_token"]
    except SinPermiso:
        raise n.ErrorEnganxa("Meta no aceptó el token: caducó o es de otra app. Genera uno nuevo y pégalo antes de una hora.") from None
    except KeyError:
        raise n.ErrorEnganxa("Meta no devolvió el permiso. Inténtalo de nuevo.") from None
    paginas = graph("me/accounts", largo, fields="name,access_token,instagram_business_account{id,username}", limit=100).get("data") or []
    con_ig = [p for p in paginas if (p.get("instagram_business_account") or {}).get("id") and p.get("access_token")]
    if not paginas:
        raise n.ErrorEnganxa("No veo ninguna página de Facebook. Genera el token otra vez y, en la ventana de Meta, marca tu página y tu Instagram.")
    if not con_ig:
        raise n.ErrorEnganxa("Veo tu página de Facebook, pero ningún Instagram profesional vinculado a ella que hayas autorizado.")
    if elegida:
        con_ig = [p for p in con_ig if p["instagram_business_account"]["id"] == elegida]
        if not con_ig:
            raise n.ErrorEnganxa("Esa cuenta ya no aparece. Vuelve a intentarlo.")
    if len(con_ig) > 1:
        return {"elegir": [{"id": p["instagram_business_account"]["id"], "usuario": p["instagram_business_account"].get("username", "")} for p in con_ig]}
    p = con_ig[0]
    info = graph("debug_token", f"{app}|{secreta}", input_token=p["access_token"]).get("data") or {}
    faltan = PUBLICAR - set(info.get("scopes") or [])
    if faltan:
        raise n.ErrorEnganxa("Al token le faltan permisos: " + ", ".join(sorted(faltan)) + ". Añádelos y genera otro.")
    ig = p["instagram_business_account"]
    with _CERROJO:
        _guardar({"id": ig["id"], "usuario": ig.get("username", ""), "permiso": p["access_token"], "scopes": info.get("scopes") or []})
    return {"usuario": ig.get("username", "")}


def _sesion(ig: str = "") -> dict:
    d = _leer()
    if not d:
        raise SinPermiso("Instagram no está conectado.")
    if ig and d["id"] != ig:
        raise SinPermiso("Esta publicación era para otra cuenta de Instagram.")
    return d


# ---------------------------------------------------------------- publicar

def crear(ig: str, texto: str, prueba: str = "", portada_ms: int = 0) -> str:
    """Reserva el Reel. «prueba»: '' (normal), 'MANUAL' o 'SS_PERFORMANCE' (Trial Reel)."""
    d = {"media_type": "REELS", "upload_type": "resumable", "caption": texto, "thumb_offset": portada_ms}
    if prueba:
        d["trial_params"] = {"graduation_strategy": prueba}
    else:
        d["share_to_feed"] = True
    r = graph(f"{ig}/media", _sesion(ig)["permiso"], d)
    if not str(r.get("id") or "").isdigit():
        raise SinRed("Instagram no devolvió la reserva del video.")
    return str(r["id"])


def subir(ig: str, contenedor: str, archivo: Path) -> None:
    peso = archivo.stat().st_size
    with archivo.open("rb") as f:
        r = _pedir(urllib.request.Request(f"{SUBIDA}/ig-api-upload/{VERSION}/{contenedor}", f, {
            "Authorization": f"OAuth {_sesion(ig)['permiso']}", "offset": "0", "file_size": str(peso),
            "Content-Length": str(peso), "Content-Type": "application/octet-stream"}, method="POST"), 900)
    if not r.get("success"):
        raise _explicar(json.dumps(r).encode(), 400)


def situacion(ig: str, contenedor: str) -> tuple[str, str]:
    r = graph(contenedor, _sesion(ig)["permiso"], fields="status_code,status")
    return str(r.get("status_code") or ""), str(r.get("status") or "")[:300]


def publicar(ig: str, contenedor: str) -> str:
    media = str(graph(f"{ig}/media_publish", _sesion(ig)["permiso"], {"creation_id": contenedor}).get("id") or "")
    if not media.isdigit():
        raise SinRed("Instagram no confirmó la publicación.")
    return media


def enlace(ig: str, media: str) -> str:
    return str(graph(media, _sesion(ig)["permiso"], fields="permalink").get("permalink") or "")
