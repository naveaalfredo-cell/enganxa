"""Respuestas automáticas: alguien comenta una palabra y recibe un mensaje privado. Las ejecuta Zernio, también con el PC apagado.

Usa la API v1 de Zernio para esto: es el mismo servicio que la v2, pero la v1 documenta todos los campos (también el disparador por mensaje).
Nada se guarda aquí: la lista siempre es la que hay en Zernio.
"""
from __future__ import annotations

import datetime
import hashlib
import json
import os
import re
import time
import unicodedata
import urllib.parse

import instagram as ig
import nucleo as n
import zernio as zr

BASE = zr.API + "/v1" if os.environ.get("ENGANXA_ZERNIO") else "https://api.zernio.com/v1"
RUTA = "/comment-automations"
SIGO, PERFIL = "Ya te sigo", "Ver perfil"


def _pedir(ruta: str, *a, **k) -> dict:
    try:
        return zr._pedir(ruta, *a, base=BASE, **k)
    except zr.NoEsta:
        raise n.ErrorEnganxa("Esa respuesta ya no está en Zernio. Recarga la página.") from None
    except zr.YaSalio:
        raise n.ErrorEnganxa("Ya hay otra respuesta activa para ese video. Páusala o cámbiala antes de activar esta.") from None


def _fuera(t) -> str:
    return re.sub(r"\{\{\s*first_name\s*\}\}", "{nombre}", str(t or ""))


def _dentro(t: str) -> str:
    return re.sub(r"\{\s*nombre\s*\}", "{{first_name}}", t, flags=re.I)


def _repite(a: dict):
    p = a.get("repeatPolicy")
    return p.get("mode") if isinstance(p, dict) else p


def _huella(a: dict) -> str:
    """Cambia si alguien toca la configuración; las cifras no cuentan."""
    return hashlib.sha256(json.dumps({k: v for k, v in a.items() if k not in ("stats", "updatedAt")}, sort_keys=True).encode()).hexdigest()


def _sencilla(a: dict) -> bool:
    """Si el formulario puede enseñarla entera. Lo que se haya montado en zernio.com con más piezas se cambia allí."""
    bs, au = a.get("buttons") or [], a.get("audience") or {}
    seguir = au.get("followerStatus") == "follower" and au.get("whenUnknown") == "verify"
    return (a.get("platform") in zr.REDES and a.get("trigger") in (None, "comment") and a.get("targetType") != "ad" and a.get("matchMode") == "word" and bool(a.get("keywords"))
            and len(bs) <= 1 and all(b.get("type") == "url" for b in bs) and not any(a.get(k) for k in ("template", "quickReplies", "dmMedia", "excludeKeywords", "dmMessageVariations", "postId", "typoTolerance", "clickTag", "dmDelaySeconds", "commentReplyDelaySeconds", "dedupeSameTextHours"))
            and not any((a.get("actions") or {}).values()) and _repite(a) in (None, "once") and (a.get("platform") == "tiktok" or a.get("publicReplyPolicy") in (None, "after_dm"))
            and not au.get("minFollowerCount") and not au.get("tapToUnlock") and not au.get("gateEveryone") and (seguir or au.get("followerStatus") in (None, "any")))


def _ver(a: dict, cuentas: dict) -> dict:
    c, b, s = cuentas.get(str(a.get("accountId"))) or {}, (a.get("buttons") or [{}])[0], a.get("stats") or {}
    return {"id": str(a.get("id") or ""), "nombre": str(a.get("name") or "Sin nombre"), "cuenta": str(a.get("accountId") or ""), "red": str(a.get("platform") or ""), "usuario": c.get("usuario", ""),
            "bien": bool(c.get("bien")), "activa": a.get("isActive") is True, "palabras": [str(k) for k in a.get("keywords") or []], "video": str(a.get("platformPostId") or ""), "titulo": str(a.get("postTitle") or ""),
            "mensaje": _fuera(a.get("dmMessage")), "boton": str(b.get("title") or ""), "enlace": str(b.get("url") or ""), "publicas": [_fuera(x) for x in [a.get("commentReply"), *(a.get("commentReplyVariations") or [])] if x],
            "en_dm": a.get("alsoMatchInDms") is True, "seguir": (a.get("audience") or {}).get("followerStatus") == "follower", "aviso_seguir": _fuera((a.get("followGate") or {}).get("message")), "editable": _sencilla(a),
            "cifras": {k: s.get(v) or 0 for k, v in {"comentarios": "triggered", "enviados": "dmsSent", "fallidos": "dmsFailed", "vistos": "read", "clics": "uniqueClicks"}.items()}}


def lista() -> list[dict]:
    cs = {c["id"]: c for c in zr.estado()["cuentas"]}
    return [_ver(a, cs) for a in _pedir(RUTA).get("automations") or [] if isinstance(a, dict) and a.get("id")]


def _dia(t) -> str:
    """El día en la hora de este PC, que es el que enseña Instagram."""
    try:
        return datetime.datetime.fromisoformat(str(t).replace("Z", "+00:00")).astimezone().strftime("%Y-%m-%d")
    except ValueError:
        return ""


def publicaciones(cuenta: str, traer: bool = False) -> list[dict]:
    """Los últimos videos de la cuenta, con el identificador que necesita Zernio."""
    if cuenta not in {c["id"] for c in zr.estado()["cuentas"]}:
        raise n.ErrorEnganxa("Elige una de tus cuentas.")
    if traer:
        i = str(zr._pedir(f"/accounts/{urllib.parse.quote(cuenta, safe='')}/external-posts/syncs", {}).get("id") or "")
        for _ in range(10):
            if not i or zr._pedir(f"/jobs/{urllib.parse.quote(i, safe='')}").get("status") in ("succeeded", "failed"):
                break
            time.sleep(1.5)
    d = zr._pedir("/external-posts", accountId=cuenta, includeZernioPosts="true", limit=50)
    return [{"id": str(p["platformPostId"]), "titulo": " ".join(str(p.get("content") or "Sin texto").split())[:90], "cuando": _dia(p.get("publishedAt"))} for p in d.get("data") or [] if p.get("platformPostId")]


def _sin_tilde(t: str) -> str:
    return unicodedata.normalize("NFC", "".join(c for c in unicodedata.normalize("NFD", t) if c not in "\u0301\u0308"))


def cuerpo(d: dict, red: str, antes: dict | None = None) -> dict:
    """Los datos del formulario, revisados y como los pide Zernio."""
    txt = lambda k: str(d.get(k) or "").strip()
    crudas = d.get("palabras") if isinstance(d.get("palabras"), list) else re.split(r"[,\n]", txt("palabras"))
    ps, ya = [], (antes or {}).get("keywords") or []
    for p in crudas:
        p = " ".join(str(p).split()).lower()
        for x in (p, _sin_tilde(p) if len(p) > 3 and p not in ya else ""):  # mucha gente comenta «guia» sin tilde; «sí» y «si» no son lo mismo
            if x and x not in ps:
                ps.append(x)
    if not ps:
        raise n.ErrorEnganxa("Escribe al menos una palabra clave.")
    if len(ps) > 30 or any(not 2 <= len(p) <= 40 for p in ps):
        raise n.ErrorEnganxa("Cada palabra clave necesita entre 2 y 40 letras, con un máximo de 30 palabras.")
    publicas = [_dentro(x.strip()) for x in (d["publicas"] if isinstance(d.get("publicas"), list) else txt("publicas").splitlines()) if str(x).strip()]
    tope = 150 if red == "tiktok" else 300
    if len(publicas) > 6 or any(len(x) > tope for x in publicas):
        raise n.ErrorEnganxa(f"Pon como mucho 6 respuestas públicas, de hasta {tope} caracteres cada una.")
    video = txt("video")
    if video and not re.fullmatch(r"[\w-]{5,80}", video):
        raise n.ErrorEnganxa("Elige el video de la lista.")
    fuera = {"name": (txt("nombre") or ps[0].capitalize())[:80], "keywords": ps, "matchMode": "word", "platformPostId": video or None, "postTitle": txt("titulo")[:120] or None if video else None,
             "commentReply": publicas[0] if publicas else "", "commentReplyVariations": publicas[1:]}
    if red == "tiktok":  # TikTok no deja mandar un privado a quien comenta
        if not publicas:
            raise n.ErrorEnganxa("En TikTok solo se puede responder en público: escribe al menos una respuesta.")
        return fuera
    msj, boton, enlace = _dentro(txt("mensaje")), txt("boton"), txt("enlace")
    if not msj:
        raise n.ErrorEnganxa("Escribe el mensaje privado.")
    if bool(boton) != bool(enlace):
        raise n.ErrorEnganxa("El botón necesita un texto y un enlace.")
    if enlace:
        u = urllib.parse.urlsplit(enlace) if enlace.isprintable() and " " not in enlace else None
        if not u or u.scheme != "https" or "." not in (u.hostname or "") or len(enlace) > 1000:
            raise n.ErrorEnganxa("El enlace del botón tiene que empezar por https://")
        if len(boton) > 20:
            raise n.ErrorEnganxa("El texto del botón admite 20 caracteres.")
    if len(msj) > (640 if boton else 1000):
        raise n.ErrorEnganxa(f"El mensaje admite {640 if boton else 1000} caracteres{' cuando lleva botón' if boton else ''}.")
    seguir, aviso = d.get("seguir") is True, _dentro(txt("aviso_seguir"))
    if len(aviso) > 640:
        raise n.ErrorEnganxa("El aviso para seguirte admite 640 caracteres.")
    fuera |= {"dmMessage": msj, "buttons": [{"type": "url", "title": boton, "url": enlace}] if boton else [], "alsoMatchInDms": d.get("en_dm") is True}
    pedia, puerta = ((antes or {}).get("audience") or {}).get("followerStatus") == "follower", (antes or {}).get("followGate") or {}
    if seguir != pedia or not antes:
        fuera["audience"] = {"followerStatus": "follower", "whenUnknown": "verify"} if seguir else {"followerStatus": "any"}
    if seguir and pedia:  # los textos que ya tenía en Zernio se respetan: solo cambia el que se haya tocado aquí
        if aviso and aviso != str(puerta.get("message") or ""):
            fuera["followGate"] = puerta | {"message": aviso} | ({"notFollowingMessage": aviso} if puerta.get("notFollowingMessage") == puerta.get("message") else {})
    elif seguir:
        aviso = aviso or "Para enviártelo, sígueme primero y luego pulsa el botón."
        fuera["followGate"] = {"message": aviso, "notFollowingMessage": aviso, "buttonLabel": SIGO, "profileButtonLabel": PERFIL}
    return fuera


def guardar(d: dict) -> dict:
    i, activa = str(d.get("id") or ""), d.get("activa") is True
    if i:
        a = _una(i)
        if not _sencilla(a):
            raise n.ErrorEnganxa("Esta respuesta tiene piezas que solo se pueden cambiar en zernio.com.")
        if d.get("huella") != _huella(a):
            raise n.ErrorEnganxa("Esta respuesta ha cambiado en Zernio mientras la editabas. Cierra y vuelve a abrirla.")
        r = _pedir(f"{RUTA}/{i}", cuerpo(d, a["platform"], a) | {"isActive": activa}, "PATCH")
    else:
        c = next((c for c in zr.estado()["cuentas"] if c["id"] == str(d.get("cuenta"))), None)
        if not c or not c["bien"]:
            raise n.ErrorEnganxa("Elige una cuenta conectada.")
        if not c.get("perfil"):
            raise n.ErrorEnganxa("Pulsa «Actualizar cuentas» en el Calendario y vuelve a intentarlo.")
        q = {k: v for k, v in cuerpo(d, c["red"]).items() if v not in (None, "", [])} | {"profileId": c["perfil"], "accountId": c["id"], "isActive": activa}
        idem = "enganxa-" + hashlib.sha256((str(d.get("envio") or "") + json.dumps(q, sort_keys=True)).encode()).hexdigest()[:40]
        try:
            r = _pedir(RUTA, q, idem=idem)
        except ig.SinRed:
            raise ig.SinRed("Zernio no contestó y no se sabe si la guardó. Mira la lista antes de volver a crearla.") from None
    return {"avisos": [str(x)[:300] for x in r.get("warnings") or []]}


def _una(i: str) -> dict:
    a = _pedir(f"{RUTA}/{i}").get("automation")
    if not isinstance(a, dict):
        raise n.ErrorEnganxa("Zernio no devolvió esa respuesta.")
    return a


def una(i: str) -> dict:
    a = _una(i)
    return _ver(a, {c["id"]: c for c in zr.estado()["cuentas"]}) | {"huella": _huella(a)}


def activar(i: str, si: bool) -> None:
    _pedir(f"{RUTA}/{i}", {"isActive": si}, "PATCH")


def borrar(i: str) -> None:
    _pedir(f"{RUTA}/{i}", metodo="DELETE")


ESTADOS = {"sent": "Enviado", "failed": "No se envió", "skipped": "Omitido", "gated": "Espera que te siga", "pending": "En cola"}


def actividad(i: str) -> dict:
    d = _pedir(f"{RUTA}/{i}/logs", limit=50)
    m = d.get("misses") or {}
    return {"filas": [{"quien": str(x.get("commenterUsername") or x.get("commenterName") or "alguien"), "texto": str(x.get("commentText") or "")[:200], "estado": ESTADOS.get(x.get("status"), "Sin estado"), "mal": x.get("status") == "failed",
                       "error": str(x.get("error") or x.get("commentReplyError") or "")[:300], "publica": x.get("commentReplyStatus") == "sent", "clic": bool(x.get("clickedAt")), "cuando": str(x.get("createdAt") or "")} for x in d.get("logs") or []],
            "sin_palabra": m.get("total") or 0, "dias": m.get("retentionDays") or 0, "ejemplos": [str(x.get("commentText") or "")[:120] for x in m.get("samples") or [] if x.get("commentText")][:5]}
