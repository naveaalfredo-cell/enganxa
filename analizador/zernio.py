"""Publicar en Instagram y TikTok con Zernio (API v2). Zernio guarda la programación: publica aunque el PC esté apagado."""
from __future__ import annotations

import http.client
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import claves
import instagram as ig
import nucleo as n

API = os.environ.get("ENGANXA_ZERNIO") or "https://api.zernio.com/v2"  # se cambia solo en las pruebas
REDES = {"instagram": "Instagram", "tiktok": "TikTok"}


class NoEsta(n.ErrorEnganxa):
    """La publicación ya no existe en Zernio."""


class YaSalio(n.ErrorEnganxa):
    """Zernio ya la publicó o la está publicando."""


def _pedir(ruta: str, datos=None, metodo: str = "", clave: str = "", idem: str = "", base: str = "", **q) -> dict:
    if not clave:
        d = claves.leer("zernio")
        if not d:
            raise ig.SinPermiso("Zernio no está conectado.")
        clave = d["clave"]
    cab = {"Idempotency_Key": idem} if idem else {}
    try:
        codigo, d = claves.pedir(f"{base or API}{ruta}" + ("?" + urllib.parse.urlencode(q) if q else ""), clave, datos, metodo, 90, **cab)
    except ig.SinRed:
        raise ig.SinRed("No hay conexión con Zernio.") from None
    if codigo < 300 and isinstance(d, dict):
        return d
    e = d.get("error") if isinstance(d, dict) else None
    e = e if isinstance(e, dict) else {"code": d.get("code"), "message": e} if isinstance(e, str) else {}  # la v1 lo manda sin anidar
    cod, texto = str(e.get("code") or ""), str(e.get("message") or f"código {codigo}")[:300]
    if codigo == 401 and cod in ("", "invalid_credentials"):
        raise ig.SinPermiso("Zernio no acepta la clave: se borró, caducó o está incompleta. Vuelve a conectarlo.")
    if codigo == 404:
        raise NoEsta("Esa publicación ya no está en Zernio.")
    if codigo in (408, 425, 429) or codigo >= 500 or cod == "idempotency_conflict":
        raise ig.SinRed(f"Zernio pide esperar: {texto}")
    if codigo == 402 or cod == "payment_required":
        raise n.ErrorEnganxa(f"Zernio pide revisar tu plan o el pago en su web: {texto}")
    if cod == "duplicate_content":
        raise n.ErrorEnganxa("Zernio no la aceptó: ya mandaste este mismo video y texto a esa cuenta en las últimas 24 horas.")
    if cod in ("reconnect_required", "account_disconnected", "account_reconnect_required"):
        raise ig.SinPermiso("Tu red social se desconectó de Zernio. Vuelve a conectarla en el Calendario.")
    if cod == "invalid_resource_state":
        raise YaSalio(f"Zernio no lo permite en este momento: {texto}")
    raise n.ErrorEnganxa(f"Zernio no lo aceptó: {texto}")


# ---------------------------------------------------------------- conexión

def _leer_cuentas(clave: str) -> list[dict]:
    fuera, q = [], {"platforms": "instagram,tiktok", "limit": 100}
    for _ in range(10):
        d = _pedir("/accounts", clave=clave, **q)
        for c in d.get("data") or []:
            if c.get("platform") in REDES and c.get("id"):
                bien = c.get("status") == "connected" and not c.get("needsReconnection") and c.get("isEnabled") is not False
                fuera.append({"id": str(c["id"]), "red": c["platform"], "usuario": str(c.get("username") or c.get("displayName") or ""), "bien": bien, "perfil": str(c.get("profileId") or "")})
        q["cursor"] = (d.get("pagination") or {}).get("nextCursor")
        if not q["cursor"]:
            break
    return fuera


def conectar(clave: str, deben: set = frozenset()) -> dict:
    """«deben»: cuentas con videos programados, que tienen que seguir ahí."""
    clave = claves.limpia(clave, "Zernio")
    cs = _leer_cuentas(clave)
    if deben - {c["id"] for c in cs}:
        raise n.ErrorEnganxa("Esa clave es de otra cuenta de Zernio y tienes videos programados en la actual. Desconéctala primero o quita esas publicaciones.")
    claves.guardar("zernio", {"clave": clave, "cuentas": cs})
    return {"cuentas": len(cs)}


def refrescar() -> dict:
    d = claves.leer("zernio")
    if not d:
        raise ig.SinPermiso("Zernio no está conectado.")
    cs = _leer_cuentas(d["clave"])
    with claves._CERROJO:
        if (claves.leer("zernio") or {}).get("clave") != d["clave"]:  # se desconectó o cambió mientras se consultaba
            raise n.ErrorEnganxa("La conexión con Zernio cambió. Recarga la página.")
        claves.guardar("zernio", {"clave": d["clave"], "cuentas": cs})
    return {"cuentas": len(cs)}


def estado() -> dict:
    """Lo que se enseña en el panel: nunca la clave."""
    try:
        d = claves.leer("zernio")
    except n.ErrorEnganxa as e:
        return {"conectado": False, "cuentas": [], "aviso": str(e)}
    return {"conectado": bool(d), "cuentas": d["cuentas"] if d else [], "aviso": ""}


def enlazar(red: str) -> str:
    """Dirección donde la persona da permiso a su red social. Aquí no se escribe ninguna contraseña."""
    if red not in REDES:
        raise n.ErrorEnganxa("Esa red no está disponible.")
    ps = _pedir("/profiles", limit=100).get("data") or []
    p = next((x for x in ps if x.get("isDefault")), ps[0] if ps else None)
    d = _pedir("/connections", {"platform": red} | ({"profileId": p["id"]} if p else {}))
    url = str(d.get("authUrl") or "")
    if not url.startswith("https://"):
        if d.get("status") == "connected":
            return ""
        raise n.ErrorEnganxa("Zernio no devolvió la página para conectar. Inténtalo de nuevo o hazlo en zernio.com.")
    return url


# ---------------------------------------------------------------- publicaciones

def subir(archivo: Path) -> str:
    """Manda el video al almacén de Zernio y devuelve su dirección."""
    peso = archivo.stat().st_size
    d = _pedir("/media/uploads", {"filename": archivo.name, "contentType": "video/mp4", "size": peso}, idem=os.urandom(16).hex())
    destino = str(d.get("uploadUrl") or "")
    if not destino.startswith("https://") and not os.environ.get("ENGANXA_ZERNIO"):
        raise n.ErrorEnganxa("Zernio devolvió una dirección de subida que no es segura.")
    try:
        with archivo.open("rb") as f, urllib.request.urlopen(urllib.request.Request(destino, f, {
                "Content-Type": "video/mp4", "Content-Length": str(peso)}, method="PUT"), timeout=900):
            pass
    except urllib.error.HTTPError as e:
        raise ig.SinRed(f"No se pudo subir el video a Zernio (código {e.code}).") from None
    except (urllib.error.URLError, http.client.HTTPException, ConnectionError, TimeoutError):
        raise ig.SinRed("Se cortó la subida del video a Zernio.") from None
    url = str(_pedir(f"/media/uploads/{urllib.parse.quote(str(d['id']), safe='')}/complete", metodo="POST").get("url") or "")
    if not url.startswith("https://"):
        raise ig.SinRed("Zernio no confirmó la subida del video.")
    return url


def referencia(p) -> str:
    return f"enganxa-{p['id']}-{p['rev']}"


def buscar(p) -> str:
    """El envío de esta publicación, si llegó a Zernio aunque se perdiera su respuesta."""
    d = _pedir("/posts", externalId=referencia(p), limit=1).get("data") or []
    return str(d[0]["id"]) if d else ""


def cuerpo(p, url: str) -> dict:
    """Siempre igual para la misma publicación: así repetir el envío no crea otra."""
    if p["red"] == "tiktok":
        o = json.loads(p["opciones"] or "{}")
        op = {"privacyLevel": "PUBLIC_TO_EVERYONE", "allowComment": bool(o.get("comentarios")), "allowDuet": bool(o.get("duos")), "allowStitch": bool(o.get("pegar")),
              "contentPreviewConfirmed": o.get("permiso") is True, "expressConsentGiven": o.get("permiso") is True, "videoCoverTimestampMs": p["portada_ms"]}
    else:
        op = {"thumbOffset": p["portada_ms"]}  # un solo video ya es un Reel
        op |= {"trialParams": {"graduationStrategy": p["prueba"]}} if p["prueba"] else {"shareToFeed": True}
    return {"externalId": referencia(p), "content": p["texto"], "mediaItems": [{"type": "video", "url": url}],
            "platforms": [{"platform": p["red"], "accountId": p["ig"], "platformOptions": op}],
            "scheduledFor": datetime.fromtimestamp(p["cuando"], timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")}


def crear(p, url: str) -> str:
    i = str(_pedir("/posts", cuerpo(p, url), idem=referencia(p)).get("id") or "")
    if not i:
        raise ig.SinRed("Zernio no confirmó la publicación.")
    return i


def ver(post: str) -> tuple[str, str, str]:
    """(estado, enlace, error)"""
    d = _pedir(f"/posts/{urllib.parse.quote(post, safe='')}")
    pl = (d.get("platforms") or [{}])[0]
    e = pl.get("error") or {}
    return str(d.get("status") or ""), str(pl.get("platformPostUrl") or ""), str(e.get("message") or "")[:300]


def borrar(post: str) -> None:
    tarde = "Ya no se puede cambiar ni cancelar: se está publicando o ya se publicó."
    try:
        if ver(post)[0] in ("publishing", "published", "partial"):  # borrarla aquí no la quitaría de la red social
            raise YaSalio(tarde)
        _pedir(f"/posts/{urllib.parse.quote(post, safe='')}", metodo="DELETE")
    except NoEsta:
        pass
    except YaSalio:
        raise YaSalio(tarde) from None
