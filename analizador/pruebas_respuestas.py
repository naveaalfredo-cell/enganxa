"""Pruebas de las respuestas automáticas, contra un Zernio de mentira: python -X utf8 pruebas_respuestas.py"""
import json, os, tempfile
tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
import zernio_falso
F = zernio_falso.Falso(); os.environ.update(ENGANXA_DATOS=tmp.name, ENGANXA_ZERNIO=F.url)
import nucleo as n, respuestas as r, zernio as z
def H(i): return r.una(i)["huella"]
def falla(f, *a):
    try: f(*a)
    except n.ErrorEnganxa as e: return str(e)
    raise SystemExit(f"debió fallar: {a}")
B = {"envio": "1", "cuenta": "z1", "palabras": "Guía, quiero,  GUÍA", "mensaje": "Hola {nombre}, toma", "boton": "Abrir", "enlace": "https://ejemplo.com/g?x=1", "publicas": "¡Enviado, {Nombre}!\n\nMira tus mensajes", "en_dm": True, "seguir": True, "activa": True}
assert "conectado" in falla(r.lista) and "cuenta" in falla(r.guardar, B); z.conectar("clave-de-prueba")
assert not F.autos and r.lista() == []

# Crear: lo que sale hacia Zernio y lo que vuelve al panel
r.guardar(B); r.guardar(B); assert len(F.autos) == 1, "repetir el envío no crea otra"
a, v = next(iter(F.autos.values())), r.lista()[0]
assert a["keywords"] == ["guía", "guia", "quiero"] and a["matchMode"] == "word" and a["dmMessage"] == "Hola {{first_name}}, toma" and a["buttons"] == [{"type": "url", "title": "Abrir", "url": "https://ejemplo.com/g?x=1"}]
assert a["commentReply"] == "¡Enviado, {{first_name}}!" and a["commentReplyVariations"] == ["Mira tus mensajes"] and a["audience"] == {"followerStatus": "follower", "whenUnknown": "verify"} and a["followGate"]["message"] == a["followGate"]["notFollowingMessage"] and a["alsoMatchInDms"] and "platformPostId" not in a and a["isActive"]
assert v["editable"] and v["mensaje"] == "Hola {nombre}, toma" and v["publicas"][0] == "¡Enviado, {nombre}!" and v["seguir"] and v["usuario"] == "prueba_ig" and v["cifras"]["enviados"] == 2 and r._sin_tilde("ñandú pingüino") == "ñandu pinguino"

# Lo que no debe pasar
for cambio, texto in (({"palabras": " , "}, "palabra clave"), ({"palabras": "a"}, "2 y 40"), ({"mensaje": ""}, "mensaje privado"), ({"enlace": ""}, "botón necesita"), ({"enlace": "http://x.com"}, "https"), ({"enlace": "javascript:alert(1)"}, "https"),
                      ({"enlace": "https://x.com/a b"}, "https"), ({"boton": "x" * 21}, "20"), ({"mensaje": "x" * 641}, "640"), ({"mensaje": "x" * 632 + "{nombre}"}, "640"), ({"aviso_seguir": "x" * 632 + "{nombre}"}, "640"), ({"publicas": "x" * 301}, "300"), ({"video": "../../x"}, "lista"), ({"cuenta": "z9"}, "cuenta"), ({"cuenta": "z2", "publicas": ""}, "TikTok")):
    assert texto in falla(r.guardar, B | cambio), cambio
assert len(F.autos) == 1 and r.cuerpo(B | {"palabras": "sí"}, "instagram")["keywords"] == ["sí"]

# TikTok: solo pública. Un video no puede tener dos activas
r.guardar(B | {"cuenta": "z2", "envio": "2"}); t = r.lista()[1]; assert t["red"] == "tiktok" and not t["mensaje"] and t["publicas"] and t["editable"]
ps = r.publicaciones("z1", True); assert ps[0]["id"].isdigit() and ps[0]["cuando"] == "2026-12-20" and "cuentas" in falla(r.publicaciones, "zz")
r.guardar(B | {"envio": "3", "video": ps[0]["id"], "titulo": ps[0]["titulo"]}); assert "Ya hay otra" in falla(r.guardar, B | {"envio": "4", "video": ps[0]["id"]})
r.guardar(B | {"envio": "4", "video": ps[0]["id"], "activa": False}); x = r.lista()[-1]; assert not x["activa"] and "Ya hay otra" in falla(r.activar, x["id"], True)

# Cambiar quita de verdad lo que se vació; pausar y borrar
E = {"id": v["id"], "palabras": ["sí", "guía"], "mensaje": "Nuevo", "publicas": "", "activa": False}
assert "ha cambiado" in falla(r.guardar, E) and "ha cambiado" in falla(r.guardar, E | {"huella": "x"})
# Los textos para seguidores puestos en zernio.com se conservan si aquí no se tocan
F.autos[v["id"]]["followGate"] = {"message": "Sígueme", "buttonLabel": "Listo"}; g = r.una(v["id"])
r.guardar(E | {"huella": g["huella"], "seguir": True, "aviso_seguir": g["aviso_seguir"]}); assert F.autos[v["id"]]["followGate"] == {"message": "Sígueme", "buttonLabel": "Listo"}
r.guardar(E | {"huella": H(v["id"]), "seguir": True, "aviso_seguir": "Otro"}); assert F.autos[v["id"]]["followGate"] == {"message": "Otro", "buttonLabel": "Listo"}
F.autos[v["id"]]["stats"]["triggered"] += 1; h = H(v["id"]); F.autos[v["id"]]["stats"]["triggered"] += 1; assert h == H(v["id"]), "las cifras no cuentan"
r.guardar(E | {"huella": h}); assert F.autos[v["id"]]["keywords"] == ["sí", "guía"], "no se añaden palabras a las que ya estaban"; a = F.autos[v["id"]]
assert a["buttons"] == [] and a["commentReply"] == "" and a["commentReplyVariations"] == [] and a["audience"] == {"followerStatus": "any"} and a["alsoMatchInDms"] is False and a["isActive"] is False and a["platformPostId"] is None and a["accountId"] == "z1"
r.activar(v["id"], True); assert F.autos[v["id"]]["isActive"]; r.activar(v["id"], False); r.borrar(x["id"]); assert x["id"] not in F.autos and "ya no está" in falla(r.borrar, x["id"])

# Lo montado en zernio.com con más piezas se ve pero no se pisa desde aquí
for k, w in (("publicReplyPolicy", "always"), ("repeatPolicy", "every_comment"), ("repeatPolicy", {"mode": "every_comment"}), ("actions", {"hideComment": True}), ("typoTolerance", True), ("template", {"type": "generic"}), ("matchMode", "contains"), ("trigger", "story_reply"), ("excludeKeywords", ["no"]), ("keywords", []), ("buttons", [{"type": "postback", "title": "x"}]), ("audience", {"followerStatus": "non_follower"})):
    antes = dict(F.autos[v["id"]]); F.autos[v["id"]][k] = w; assert not r.lista()[0]["editable"] and "zernio.com" in falla(r.guardar, {"id": v["id"], "palabras": "hola", "mensaje": "x"}), k; F.autos[v["id"]] = antes

# Actividad y averías
F.logs[v["id"]] = [{"commenterUsername": "ana", "commentText": "<b>guia</b>", "status": "failed", "error": "closed", "createdAt": "2026-12-24T10:00:00Z"}, {"status": "raro"}]
d = r.actividad(v["id"]); assert d["filas"][0]["mal"] and d["filas"][1]["quien"] == "alguien" and d["sin_palabra"] == 4 and d["ejemplos"] == ["me encanta"]
F.fallo = "respuesta"; k = len(F.autos); assert "no se sabe" in falla(r.guardar, B | {"envio": "9"}); r.guardar(B | {"envio": "9"}); assert len(F.autos) == k + 1
F.fallo = "sin_bandeja"; assert "Inbox access" in falla(r.lista); F.fallo = "clave"; assert "clave" in falla(r.lista); F.fallo = "red"; F.fallo = ""
z.claves.borrar("zernio"); assert "conectado" in falla(r.lista)
print("Respuestas: todo bien")
