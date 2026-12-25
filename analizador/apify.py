"""TikTok e Instagram para las ideas, con la cuenta de Apify de la persona. Siempre con un tope de gasto por búsqueda."""
from __future__ import annotations

import json
import os
import threading
import time
import urllib.parse
from datetime import datetime

import claves
import instagram as ig
import nucleo as n

API = os.environ.get("ENGANXA_APIFY") or "https://api.apify.com/v2"  # se cambia solo en las pruebas
# Precio por resultado en el plan gratis de Apify (24-12-2026). En los planes de pago es menor.
ACTORES = {"tiktok": ("clockworks~tiktok-scraper", 0.0037 + 0.0013), "instagram": ("apify~instagram-hashtag-scraper", 0.0026)}
CUANTOS = 20
REPETIR = 6 * 3600  # una búsqueda igual en este tiempo usa la ya pagada
_CERROJO = threading.Lock()


def _pedir(ruta: str, datos=None, clave: str = "", **q):
    if not clave:
        d = claves.leer("apify")
        if not d:
            raise n.ErrorEnganxa("Apify no está conectado.")
        clave = d["clave"]
    codigo, d = claves.pedir(f"{API}{ruta}" + ("?" + urllib.parse.urlencode(q) if q else ""), clave, datos)
    if codigo < 300:
        return d
    e = d.get("error") if isinstance(d, dict) else None
    texto = str((e or {}).get("message") if isinstance(e, dict) else "")[:240] or f"código {codigo}"
    if codigo == 401:
        raise n.ErrorEnganxa("Apify no acepta el token. Vuelve a pegarlo.")
    if codigo in (402, 403):
        raise n.ErrorEnganxa(f"Apify no dejó hacer la búsqueda: {texto}")
    if codigo == 429 or codigo >= 500:
        raise ig.SinRed(f"Apify pide esperar: {texto}")
    raise n.ErrorEnganxa(f"Apify no lo aceptó: {texto}")


def saldo(clave: str = "") -> dict:
    d = _pedir("/users/me/limits", clave=clave).get("data") or {}
    tope, uso = (d.get("limits") or {}).get("maxMonthlyUsageUsd"), (d.get("current") or {}).get("monthlyUsageUsd")
    return {"tope": tope, "uso": uso}


def conectar(clave: str) -> dict:
    clave = claves.limpia(clave, "Apify")
    s = saldo(clave)
    claves.guardar("apify", {"clave": clave})
    return s


def conectado() -> bool:
    try:
        return bool(claves.leer("apify"))
    except n.ErrorEnganxa:
        return False


def tope() -> float:
    """Lo máximo que puede costar una búsqueda: TikTok e Instagram juntos, en dólares."""
    return round(sum(_tope(r) for r in ACTORES), 2)


def _tope(red: str) -> float:
    return round(ACTORES[red][1] * CUANTOS + 0.01, 2)


def _entrada(red: str, consulta: str) -> dict:
    if red == "tiktok":
        return {"searchQueries": [consulta], "searchSection": "/video", "resultsPerPage": CUANTOS, "videoSearchDateFilter": "PAST_MONTH",
                "shouldDownloadVideos": False, "shouldDownloadCovers": False, "downloadSubtitlesOptions": "NEVER_DOWNLOAD_SUBTITLES"}
    return {"hashtags": [consulta], "keywordSearch": True, "resultsType": "posts", "resultsLimit": CUANTOS}


def _num(x):
    return int(x) if isinstance(x, (int, float)) and x >= 0 else None


def _fecha(x) -> float | None:
    try:
        return float(x) if isinstance(x, (int, float)) else datetime.fromisoformat(str(x).replace("Z", "+00:00")).timestamp()
    except ValueError:
        return None


def normalizar(red: str, x: dict) -> dict | None:
    if x.get("error"):
        return None
    if red == "tiktok":
        r = {"url": x.get("webVideoUrl"), "autor": (x.get("authorMeta") or {}).get("name"), "texto": x.get("text"), "fecha": _fecha(x.get("createTime")),
             "vistas": _num(x.get("playCount")), "likes": _num(x.get("diggCount")), "comentarios": _num(x.get("commentCount")), "guardados": _num(x.get("collectCount"))}
    else:
        r = {"url": x.get("url"), "autor": x.get("ownerUsername"), "texto": x.get("caption"), "fecha": _fecha(x.get("timestamp")),
             "vistas": _num(x.get("videoPlayCount") or x.get("igPlayCount")), "likes": _num(x.get("likesCount")), "comentarios": _num(x.get("commentsCount")), "guardados": None}
    if not str(r["url"] or "").startswith(("https://www.tiktok.com/", "https://www.instagram.com/")) or not r["texto"]:
        return None
    return r | {"red": red}


def _pagadas(cambio: dict | None = None) -> dict:
    f = n.DATOS / "apify_busquedas.json"
    with _CERROJO:
        try:
            d = json.loads(f.read_text("utf-8"))
        except (OSError, ValueError):
            d = {}
        d = {k: v for k, v in (d | (cambio or {})).items() if v and time.time() - v["hora"] < REPETIR}
        if cambio:
            f.write_text(json.dumps(d, ensure_ascii=False), "utf-8")
        return d


def buscar(red: str, consulta: str, tema: str = "") -> tuple[list[dict], float | None]:
    """(publicaciones, gasto). Apify corta la búsqueda al llegar al tope."""
    cual = f"{red}:{(tema or consulta).lower()}"
    antes = _pagadas().get(cual)
    r = {"id": antes["id"], "status": "READY"} if antes else _pedir(f"/acts/{ACTORES[red][0]}/runs", _entrada(red, consulta), maxTotalChargeUsd=_tope(red), maxItems=CUANTOS, timeout=240)["data"]
    if not antes:
        _pagadas({cual: {"id": r["id"], "hora": time.time()}})  # si algo falla después, no se vuelve a pagar
    fin = time.time() + 270
    while r["status"] in ("READY", "RUNNING"):
        if time.time() > fin:
            raise n.ErrorEnganxa(f"Apify tardó demasiado con {red.capitalize()}.")
        time.sleep(0.05 if os.environ.get("ENGANXA_APIFY") else 4)
        try:
            r = _pedir(f"/actor-runs/{r['id']}")["data"]
        except ig.SinRed:
            continue  # la búsqueda sigue en Apify: se vuelve a preguntar, no se paga otra
    if r["status"] != "SUCCEEDED":
        _pagadas({cual: None})
        raise n.ErrorEnganxa(f"La búsqueda en {red.capitalize()} no terminó bien en Apify.")
    xs = _pedir(f"/datasets/{r['defaultDatasetId']}/items", clean="true", limit=CUANTOS)
    corte = time.time() - 31 * 86400
    ys = [y for x in xs if isinstance(x, dict) and (y := normalizar(red, x)) and (not y["fecha"] or y["fecha"] > corte)]
    return ys, 0.0 if antes else r.get("usageTotalUsd")
