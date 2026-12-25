"""Pruebas de ideas, matriz, guiones, Apify y Cutframe, sin gastar ni salir a internet: python -X utf8 pruebas_crear.py"""
import json, os, tempfile, time
from pathlib import Path
from unittest import mock
tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
import zernio_falso
F = zernio_falso.Falso()
os.environ.update(ENGANXA_DATOS=tmp.name, ENGANXA_APIFY=F.url, MI_API_KEY="x", GEMINI_API_KEY="x", APIFY_TOKEN="x", ANTHROPIC_BASE_URL="x")
import apify, cutframe, ideas, matriz as m, nucleo as n
from trabajo import Trabajo
def falla(f, *a):
    try: f(*a)
    except n.ErrorEnganxa as e: return str(e)
    raise SystemExit(f"debió fallar: {a}")

# Apify: clave cifrada, tope de gasto, resultados reales y recientes
assert "conectado" in falla(apify.buscar, "tiktok", "x") and "token" in falla(apify.conectar, "clave-equivocada") and not apify.conectado()
assert apify.conectar("clave-de-prueba") == {"tope": 5, "uso": 1.0} and apify.conectado() and b"clave-de" not in (n.DATOS / "apify.clave").read_bytes()
ya = time.time(); tk = lambda i, **k: {"webVideoUrl": f"https://www.tiktok.com/@a/video/{i}", "text": f"texto {i}", "createTime": ya, "playCount": 100 * i, "diggCount": -1, "authorMeta": {"name": "a"}} | k
F.datos["tiktok"] = [tk(1), tk(2, createTime=ya - 90 * 86400), tk(3, webVideoUrl="javascript:alert(1)"), {"error": "x"}, tk(4, text="")]
F.datos["instagram"] = [{"url": "https://www.instagram.com/p/x/", "caption": "hola", "timestamp": "2099-01-01T00:00:00.000Z", "videoPlayCount": 7, "likesCount": 0, "ownerUsername": "b"}]
xs, g = apify.buscar("tiktok", "edición"); assert len(xs) == 1 and xs[0]["likes"] is None and xs[0]["vistas"] == 100 and g == 0.05
xs, _ = apify.buscar("instagram", "edición"); assert xs[0]["vistas"] == 7 and xs[0]["likes"] == 0
assert all("maxTotalChargeUsd=" in q and "maxItems=20" in q for _, q, _ in F.corridas) and 0 < apify.tope() < 0.25
k = len(F.corridas); assert apify.buscar("tiktok", "otra redacción", "edición")[1] == 0.0 and len(F.corridas) == k  # repetir no vuelve a pagar
F.fallo = "corrida"; assert "no terminó" in falla(apify.buscar, "tiktok", "x"); F.fallo = ""; apify.buscar("tiktok", "x"); assert len(F.corridas) == k + 2

# last30days no hereda claves
e = {k.upper() for k in ideas._entorno()}; assert not e & {"MI_API_KEY", "GEMINI_API_KEY", "APIFY_TOKEN", "ANTHROPIC_BASE_URL"} and "PATH" in e

# Matriz: rendimiento, evidencia, cuadrantes
def pieza(i, r, h="contraste", f="tutorial", e="curiosidad", u="a", **k): return {"id": f"tt_{i}", "red": "tiktok", "usuario": u, "titulo": f"t{i}", "rendimiento": r, "tipo_hook": h, "formato": f, "emocion": e, "duracion_rango": "16 a 30 s", "tema": "x", "hook": "h", "url": "u", "lista": True, "provisional": False} | k
ps = [pieza(i, 2.0 + i) for i in range(5)] + [pieza(10 + i, 0.5, "promesa", "lista") for i in range(5)] + [pieza(20, 9.0, "confesión", "historia")]
p = m.patrones(ps); fila = lambda k, v: next(x for x in p["filas"] if x["clave"] == k and x["valor"] == v)
assert p["mejor"]["tipo_hook"] == "contraste" and fila("tipo_hook", "promesa")["cuadro"] == "costumbre muerta" and fila("tipo_hook", "contraste")["cuadro"] == "saturación"
assert not fila("tipo_hook", "confesión")["vale"] and fila("tipo_hook", "confesión")["cuadro"] == "" and "Todavía no" in m.patrones(ps[:3])["frase"] and m.patrones([])["n"] == 0
s = lambda **k: m.simular({"tipo_hook": "contraste", "formato": "tutorial", "emocion": "sorpresa", "duracion_rango": "16 a 30 s"} | k, ps)
assert s()["nivel"] == "alta" and s(tipo_hook="promesa", formato="lista")["nivel"] == "baja" and "Sin evidencia" in s(tipo_hook="pregunta directa")["razon"]
assert m.simular({"tipo_hook": "contraste", "formato": "tutorial"}, ps[:3])["nivel"] == "media" and s(tipo_hook="confesión", formato="historia")["nivel"] == "baja"
assert m._de_lista("Confesion", m.HOOKS) == "confesión" and m._de_lista("otro", m.HOOKS) == "s/d" and m.hook_literal("Hola. Esto cambia todo. Fin.") == "Hola. Esto cambia todo."
assert m.copiadas("Así es CÓMO se hace un vídeo, bien hecho", ["asi es como se hace un video y ya"]) == ["asi es como se hace un video"] and not m.copiadas("así es como se", ["así es como se hace"])
assert m.palabras("Año, ¡Niño!") == ["año", "niño"]
g = m._guion({"hook": "h", "desarrollo": "d", "duracion": "abc", "piezas": ["tt_1", "mala"], "tipo_hook": "raro", "apuesta": "si"}, {"tt_1"}); assert g["piezas"] == ["tt_1"] and g["duracion"] == 5 or g["duracion"] == 0
assert m._guion({"hook": "h"}, set()) is None
assert "analizados" in falla(m.escribir, Trabajo(None, ""), "")

# Trabajo: de uno en uno y sin quedarse colgado
def lento(t, x):
    time.sleep(.2)
    if x: raise n.ErrorEnganxa("no salió")
t = Trabajo(lento, "paso"); t.empezar(1); assert "marcha" in falla(t.empezar, 1); time.sleep(.5); assert t.estado() == {"paso": "", "error": "no salió", "vez": 1}; t.empezar(0); assert t.error == ""

# Cutframe: una carpeta encontrada no se ejecuta sin confirmarla
with mock.patch.object(n, "RAIZ", Path(tmp.name) / "a" / "b"), mock.patch.object(Path, "home", lambda: Path(tmp.name) / "casa"):
    d = Path(tmp.name) / "Cutframe hallado"; d.mkdir(); (d / "cutframe.mjs").write_text("")
    assert cutframe.por_confirmar() == str(d) and "confirma" in falla(cutframe.carpeta) and cutframe.exportados() == [] and "ya no está" in falla(cutframe.confirmar, "C:/otra")
    cutframe.confirmar(str(d)); assert cutframe.carpeta() == d and not cutframe.por_confirmar()
# Cutframe: solo se leen los exportados de su carpeta
c = Path(tmp.name) / "Cutframe de prueba"; (c / "exportados").mkdir(parents=True); (c / "cutframe.mjs").write_text(""); (c / "exportados" / "a.mp4").write_bytes(b"x"); (c / "nota.mp4").write_bytes(b"x")
os.environ["ENGANXA_CUTFRAME"] = str(c); assert [x["nombre"] for x in cutframe.exportados()] == ["a.mp4"] and "ya no está" in falla(cutframe.exportado, "../nota.mp4")
print("Crear: todo bien")
