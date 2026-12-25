"""Claves de servicios (Zernio, Apify): cifradas con la cuenta de Windows y nunca devueltas al panel."""
from __future__ import annotations

import http.client
import json
import os
import threading
import urllib.error
import urllib.request

import instagram as ig
import nucleo as n

_CERROJO = threading.RLock()


def guardar(nombre: str, d: dict) -> None:
    with _CERROJO:
        n.DATOS.mkdir(parents=True, exist_ok=True)
        f = n.DATOS / f"{nombre}.clave"
        tmp = f.with_suffix(".tmp")
        tmp.write_bytes(ig._dpapi("CryptProtectData", json.dumps(d).encode()))
        os.replace(tmp, f)


def leer(nombre: str) -> dict | None:
    f = n.DATOS / f"{nombre}.clave"
    with _CERROJO:
        if not f.exists():
            return None
        try:
            return json.loads(ig._dpapi("CryptUnprotectData", f.read_bytes()))
        except (ValueError, n.ErrorEnganxa):
            raise ig.SinPermiso(f"No se pudo abrir la clave de {nombre.capitalize()} guardada. Vuelve a pegarla.") from None


def borrar(nombre: str) -> None:
    with _CERROJO:
        (n.DATOS / f"{nombre}.clave").unlink(missing_ok=True)


def limpia(texto: str, servicio: str) -> str:
    t = (texto or "").strip()
    if not 8 <= len(t) <= 400 or not t.isascii() or any(c.isspace() for c in t):
        raise n.ErrorEnganxa(f"Eso no parece una clave de {servicio}. Cópiala entera, sin espacios.")
    return t


class _SinSaltos(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a):  # una redirección se llevaría la clave a otro servidor
        return None


_ABRIR = urllib.request.build_opener(_SinSaltos).open


def pedir(url: str, clave: str = "", datos=None, metodo: str = "", limite: int = 60, **cab) -> tuple[int, dict | list]:
    """(código, respuesta). Lanza ig.SinRed si no se sabe si el servicio recibió la petición."""
    cuerpo = None if datos is None else json.dumps(datos).encode()
    h = {"Accept": "application/json", "User-Agent": "Enganxa/1.0"} | {k.replace("_", "-"): v for k, v in cab.items()}
    if clave:
        h["Authorization"] = f"Bearer {clave}"
    if cuerpo is not None:
        h["Content-Type"] = "application/json"
    try:
        with _ABRIR(urllib.request.Request(url, cuerpo, h, method=metodo or ("GET" if cuerpo is None else "POST")), timeout=limite) as r:
            codigo, crudo = r.status, r.read()
    except urllib.error.HTTPError as e:
        try:
            codigo, crudo = e.code, e.read()
        except (OSError, http.client.HTTPException):
            codigo, crudo = e.code, b""
    except (OSError, http.client.HTTPException):
        raise ig.SinRed("No hay conexión con el servicio.") from None
    try:
        d = json.loads(crudo) if crudo else {}
    except ValueError:
        d = None
    if codigo < 400 and not isinstance(d, (dict, list)):
        raise ig.SinRed("El servicio devolvió una respuesta que no se entiende.")
    return codigo, d if isinstance(d, (dict, list)) else {}
