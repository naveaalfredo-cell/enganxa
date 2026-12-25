"""Cuentas de Instagram para el analizador, leídas con la conexión de Zernio.

Las propias traen todas las métricas. De las ajenas Instagram solo da vistas, likes y comentarios, y solo si son profesionales.
"""
from __future__ import annotations

import datetime
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import nucleo as n
import zernio as zr

PESO = 200_000_000
CDN = re.compile(r"(^|\.)(cdninstagram\.com|fbcdn\.net)$")


def _mias() -> list[dict]:
    cs = [c for c in zr.estado()["cuentas"] if c["red"] == "instagram" and c["bien"]]
    if not cs:
        raise n.ErrorEnganxa("Para leer cuentas de Instagram, conecta antes la tuya en la pestaña Calendario.")
    return cs


def _propia(usuario: str, cs: list[dict]) -> dict | None:
    return next((c for c in cs if c["usuario"].lower() == usuario), None)


def _seg(t) -> float | None:
    try:
        return datetime.datetime.fromisoformat(re.sub(r"\+0000$|Z$", "+00:00", str(t))).timestamp()
    except ValueError:
        return None


def _suyo(r: dict) -> dict | None:
    p, m = r.get("post") or {}, r.get("metrics") or {}
    if p.get("mediaProductType") != "REELS" or m.get("views") is None or not re.fullmatch(r"\d+", str(r.get("platformPostId"))):
        return None
    media = m.get("averageWatchTime")
    video = next((x.get("url") for x in p.get("mediaItems") or [] if x.get("type") == "video"), None)
    return {"id": str(r["platformPostId"]), "url": str(r.get("platformPostUrl") or ""), "titulo": str(p.get("content") or ""), "duracion": p.get("videoDurationSeconds") or 0, "publicado": _seg(r.get("publishedAt")),
            "medidas": [m.get(k) for k in ("views", "likes", "comments", "shares", "saves")], "portada": p.get("thumbnailUrl"), "video": video,
            "extra": {"abandono": m.get("skipRate"), "media_vista": round(media / 1000, 1) if media else None, "alcance": m.get("reach"), "fuera_perfil": p.get("isSharedToFeed") is False, "bajable": bool(video)}}


def _ajeno(m: dict) -> dict | None:
    if m.get("mediaProductType") != "REELS" or m.get("viewCount") is None or not re.fullmatch(r"\d+", str(m.get("id"))):
        return None
    return {"id": str(m["id"]), "url": str(m.get("permalink") or ""), "titulo": str(m.get("caption") or ""), "duracion": 0, "publicado": _seg(m.get("timestamp")),
            "medidas": [m["viewCount"], m.get("likeCount"), m.get("commentsCount"), None, None], "portada": m.get("thumbnailUrl"), "video": m.get("mediaUrl"), "extra": {"bajable": bool(m.get("mediaUrl"))}}


def _paginas(usuario: str, cs: list[dict], vueltas: int):
    """Va dando (nombre, reels) página a página."""
    mia = _propia(usuario, cs)
    if mia:
        hoy = datetime.date.today()
        ruta, q = "/metrics/posts", {"accountId": mia["id"], "include": "post", "syncStatus": "synced", "limit": 100, "fromDate": str(hoy - datetime.timedelta(300)), "toDate": str(hoy + datetime.timedelta(1))}
    else:
        ruta, q = f"/accounts/{urllib.parse.quote(cs[0]['id'], safe='')}/profile-lookups", {"username": usuario, "limit": 25}
    for _ in range(vueltas):
        try:
            d = zr._pedir(ruta, **q)
        except zr.NoEsta:
            raise n.ErrorEnganxa(f"Instagram no deja leer @{usuario}. Revisa el nombre: solo se pueden leer cuentas profesionales (de creador o de empresa) y públicas.") from None
        yield str((d.get("profile") or {}).get("name") or usuario), [x for x in map(_suyo, d.get("data") or []) if x] if mia else [x for x in map(_ajeno, d.get("media") or []) if x]
        q["cursor"] = (d.get("pagination") or {}).get("nextCursor")
        if not q["cursor"]:
            return


def leer(usuario: str, cuantos: int) -> tuple[str, list[dict]]:
    """(nombre, últimos reels)"""
    nombre, todos = usuario, []
    for nombre, xs in _paginas(usuario, _mias(), 4):
        todos += xs
        if len(todos) >= cuantos:
            break
    if not todos:
        raise n.ErrorEnganxa("La cuenta existe, pero no muestra reels con vistas.")
    return nombre, todos[:cuantos]


def bajar(usuario: str, vid: str, carpeta: Path) -> Path:
    """Los enlaces de Instagram caducan en horas: se pide uno nuevo cada vez."""
    for _, xs in _paginas(usuario, _mias(), 6):
        x = next((x for x in xs if x["id"] == vid), None)
        if x:
            break
    else:
        raise n.ErrorEnganxa("Ese reel ya no aparece en la cuenta, o es demasiado antiguo.")
    if not x["video"]:
        raise n.ErrorEnganxa("Instagram no deja descargar este reel. Suele pasar con los que llevan música con derechos.")
    u = urllib.parse.urlsplit(x["video"])
    prueba = bool(os.environ.get("ENGANXA_ZERNIO"))  # el simulador sirve los videos desde este PC
    if not prueba and (u.scheme != "https" or not CDN.search(u.hostname or "")):
        raise n.ErrorEnganxa("Instagram devolvió una dirección de video que no es suya.")
    destino, fin, peso = carpeta / "v.mp4", time.time() + 150, 0
    try:
        with urllib.request.build_opener(n.SinSaltos).open(x["video"], timeout=30) as r, destino.open("wb") as f:
            while t := r.read(1 << 18):
                peso += len(t)
                if peso > PESO or time.time() > fin:
                    raise n.ErrorEnganxa("El reel pesa demasiado o tarda demasiado en bajar.")
                f.write(t)
    except urllib.error.HTTPError as e:
        raise n.ErrorEnganxa(f"Instagram no entregó el video (código {e.code}). Actualiza la cuenta y vuelve a probar.") from None
    except OSError:
        raise n.ErrorEnganxa("Se cortó la descarga del reel. Inténtalo de nuevo.") from None
    return destino
