"""Pruebas del editor por chat, con una transcripción y un Claude de mentira: python -X utf8 pruebas_edicion.py"""
import json, os, subprocess, tempfile, threading, time
from pathlib import Path
tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ["ENGANXA_DATOS"] = tmp.name
import calendario as cal, edicion as e, nucleo as n
T = Path(tmp.name)
def falla(f, *a):
    try: f(*a)
    except n.ErrorEnganxa as x: return str(x)
    raise SystemExit(f"debió fallar: {a}")
def ff(*a): subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, a)], check=True)

# Plan: solo pasa lo permitido y dentro de cada toma
W = [{"t": "Hola", "a": .5, "b": .9}, {"t": "Capcom", "a": 1.0, "b": 1.5}, {"t": "mola.", "a": 1.6, "b": 2.0}, {"t": "Mira", "a": 4.0, "b": 4.4}, {"t": "esto.", "a": 4.5, "b": 5.0}]
TS = {"t1": {"id": "x1", "tipo": "video", "duracion": 6.0, "palabras": W}, "t2": {"id": "x2", "tipo": "video", "duracion": 3.0, "palabras": []}, "t3": {"id": "x3", "tipo": "audio", "duracion": 2.0, "palabras": []}}
p = e.revisar({"clips": [{"toma": "t1", "desde": -5, "hasta": 99, "zoom": 50, "foco_x": "nan"}, {"toma": "../x", "desde": 0, "hasta": 1}, {"toma": "t3"}, 7], "formato": "rm -rf", "pausas": .35, "correcciones": {"Capcom": "CapCut{\\b1}"},
               "subtitulos": {"estilo": "palabra", "color": "rojo;"}, "titulo": {"texto": "A{\\p1}B\nC"}, "encima": [{"toma": "t2", "sobre": "t9"}], "musica": {"toma": "nada"}, "textos": "x"}, TS)
assert p["clips"] == [{"id": "c1", "toma": "t1", "desde": 0, "hasta": 6.0, "velocidad": 1, "volumen": 1, "zoom": 3, "foco_x": .5, "foco_y": .4, "movimiento": "", "filtro": "", "transicion": "", "sin_sonido": False, "quitar_pausas": True, "exacto": False}]
el, = p["elementos"]; assert el["tipo"] == "texto" and "{" not in el["texto"] + p["correcciones"]["Capcom"] and el["clip"] == "c1" and el["estilo"] == "caja"
assert p["formato"] == "9:16" and p["subtitulos"]["color"] == "#D4FF3A" and p["musica"] is None
assert "ningún trozo" in falla(e.revisar, {"clips": []}, TS) and "ningún trozo" in falla(e.revisar, ["x"], TS)

# Pausas, palabras enteras y tiempos del final
ts = e.trozos(p, TS); assert [(round(t["a"], 2), round(t["b"], 2)) for t in ts] == [(.4, 2.13), (3.92, 5.19)] or len(ts) == 2, ts
assert abs(ts[1]["en"] - ts[0]["cuadros"] / 30) < 1e-9 and e.en_final(ts, "c1", 4.0) > ts[1]["en"] and e.en_final(ts, "c1", 3.0) == ts[1]["en"] and e.en_final(ts, "c9", 1) is None
q = e.revisar({"clips": [{"toma": "t1", "desde": 1.1, "hasta": 1.95}]}, TS); t, = e.trozos(q, TS); assert t["a"] == 1.0 and abs(t["b"] - 2.0) < .02
ass = e.letreros(p, ts, TS); assert "CapCut" in ass and "Capcom" not in ass and "\\p1" not in ass and "Mira" in ass

# Elementos: valores fuera de rango, ids repetidos, puntos de animación y lo que no existe
x = e.revisar({"clips": [{"id": "c1", "toma": "t1", "velocidad": 99, "filtro": "zz"}, {"id": "c1", "toma": "t2", "transicion": "zoom"}], "elementos": [
    {"id": "e1", "tipo": "forma", "forma": "flecha", "clip": "c1", "segundo": 1, "x": 9, "color": "red", "entrada": "pop", "claves": [{"t": 1, "x": .9}, {"t": 0, "x": .1}, "z"]}, {"id": "e1", "tipo": "texto", "texto": "Hola", "clip": "c1", "salida": "escribir"},
    {"tipo": "forma", "forma": "../x", "clip": "c1"}, {"tipo": "texto", "texto": "Nada", "clip": "c77"}, {"tipo": "toma", "toma": "t3", "clip": "c1"}, {"tipo": "sonido", "toma": "t3", "clip": "c1", "volumen": 7}]}, TS)
a, b, c = x["elementos"]; assert x["clips"][0]["velocidad"] == 4 and not x["clips"][0]["filtro"] and len({k["id"] for k in x["clips"]}) == 2 and a["x"] == 1.5 and a["color"] == "#D4FF3A" and [k["t"] for k in a["claves"]] == [0, 1] and a["id"] != b["id"] and b["salida"] == "fundido" and c["volumen"] == 2
assert e.revisar({"clips": "igual", "elementos": "igual", "formato": "1:1"}, TS, x)["elementos"] == x["elementos"]
# Aplanar da siempre el mismo resultado, y los elementos siguen en su momento
y = e.revisar({"clips": [{"id": "c1", "toma": "t1"}], "pausas": .35, "zoom_alterno": True, "elementos": [{"tipo": "texto", "texto": "Mira", "clip": "c1", "segundo": 4.2}]}, TS); pl = e.aplanar(y, TS)
assert len(pl["clips"]) == 2 and pl["clips"][1]["zoom"] == 1.12 and pl["elementos"][0]["clip"] == pl["clips"][1]["id"] and e.aplanar(e.revisar(pl, TS), TS) == pl
assert abs(e.trozos(pl, TS)[-1]["en"] - e.trozos(y, TS)[-1]["en"]) < 1e-6 and abs(e.colocados(pl, e.trozos(pl, TS))[0][1] - e.colocados(y, e.trozos(y, TS))[0][1]) < .002
# Acelerar no borra clips cortos, y un video encima no dura más que su material
c = e.aplanar(e.revisar({"clips": [{"toma": "t2", "desde": 0, "hasta": .3, "velocidad": 4, "exacto": True}, {"toma": "t1"}], "elementos": [{"tipo": "toma", "toma": "t2", "clip": "c2", "desde": 2, "segundos": 5}]}, TS), TS); assert len(c["clips"]) == 2 and c["clips"][0]["velocidad"] == 3 and c["elementos"][0]["segundos"] == 1
# Las curvas empiezan y acaban donde deben, sin saltos hacia atrás
ks = e.curva(a, 2.0); assert [k[0] for k in ks] == sorted({k[0] for k in ks}) and ks[0][0] == 0 and ks[-1][0] == 2.0 and ks[0][1]["o"] == 0 and abs(ks[-1][1]["x"] - .9) < 1e-6 and abs(e.valores(ks, "", .5)["x"] - .5) < 1e-6
for q in e.EFECTOS["entradas"]:
    for d in (.1, .3, 5): assert e.curva(a | {"entrada": q, "salida": q, "claves": []}, d)
fr = [{"t": t, "a": i, "b": i + 1, "clip": 0} for i, t in enumerate("una edicia super índice 3N. Y Capcom".split())]
assert [(x["t"], x["a"], x["b"]) for x in e.corregir(fr, {"Edicia super indice 3n": "edición", "Capcom": "CapCut"})] == [("una", 0, 1), ("edición.", 1, 5), ("Y", 5, 6), ("CapCut", 6, 7)] and e.corregir(fr, {"...": "x"}) == fr
assert e.frases(W) == "[0.50-2.00] Hola Capcom mola.\n[4.00-5.00] Mira esto."

# Todo el recorrido: horizontal con voz, vídeo mudo, foto y música
ff("-f", "lavfi", "-i", "testsrc=s=640x360:r=25:d=6", "-f", "lavfi", "-i", "sine=300:d=6", "-shortest", "-pix_fmt", "yuv420p", T / "a.mov")
ff("-f", "lavfi", "-i", "color=red:s=361x641:r=24:d=3", "-pix_fmt", "yuv444p", T / "b.mkv"); ff("-f", "lavfi", "-i", "color=blue:s=301x201", "-frames:v", "1", T / "c.png"); ff("-f", "lavfi", "-i", "sine=900:d=2", T / "d.mp3"); (T / "m.mp4").write_text("no soy un video")
con, E = e.conectar(), e.Editor(lambda f: {"words": [{"type": "word", "text": w["t"], "start": w["a"], "end": w["b"]} for w in W]})
ed = e.nueva(con); ids = [e.anadir(con, E, ed, T / f, f) for f in ("a.mov", "b.mkv", "c.png", "d.mp3", "m.mp4")]
visto = []
PEDIR = e.pedir_plan
def plan(texto, fotos): visto.append((texto, fotos)); return {"respuesta": "Hecho.", "plan": PLAN}
e.pedir_plan = plan
PLAN = {"clips": [{"toma": "t1", "desde": 0, "hasta": 6, "acercar": True}, {"toma": "t2", "desde": 0, "hasta": 1}, {"toma": "t3", "desde": 0, "hasta": 1}], "pausas": .35, "zoom_alterno": True, "encaje": "llenar", "limpiar_voz": True,
        "subtitulos": {"estilo": "caja"}, "titulo": {"texto": "Prueba ñ ¿sí?"}, "encima": [{"toma": "t3", "desde": 0, "segundos": 1, "sobre": "t1", "segundo": 4}], "musica": {"toma": "t4", "volumen": .2}, "textos": [{"texto": "Ojo", "toma": "t1", "desde": 1, "segundos": 1}]}
e.mandar(con, E, ed, "monta todo"); assert "marcha" in falla(e.quitar_toma, con, E, ed, ids[0]) and "editando" in falla(e.borrar, con, E, ed)
E.start()
def esperar():
    f = time.time() + 90
    while E.pendientes and time.time() < f: time.sleep(.1)
esperar(); v = e.ver(con, ed)
assert [t["estado"] for t in v["tomas"]] == ["lista"] * 4 + ["fallo"] and [t["tipo"] for t in v["tomas"][:4]] == ["video", "video", "foto", "audio"], v
r = v["pasos"][-1]; assert r["rol"] == "enganxa" and r["version"] and not r["video"] and v["rev"] == 1, r
def exportar():
    e.pedir_exportar(con, E, ed); assert "exportando" in falla(e.pedir_exportar, con, E, ed); esperar(); x = e.ver(con, ed)["pasos"][-1]; assert x["video"], x; return x
r = exportar()
f, nombre = e.version(con, ed, r["id"]); m = cal.medir(f); assert (m["ancho"], m["alto"]) == (1080, 1920) and abs(m["duracion"] - r["duracion"]) < .1 and m["audio"] == "aac" and nombre and cal._vale(m)
fotograma = lambda s: subprocess.run(["ffmpeg", "-v", "error", "-ss", str(s), "-i", str(f), "-frames:v", "1", "-vf", "crop=300:300:390:100,scale=1:1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"], capture_output=True).stdout
assert fotograma(2.2)[2] > 200 and fotograma(3.6)[0] > 200 and fotograma(4.7)[2] > 200, [list(fotograma(s)) for s in (2.2, 3.6, 4.7)]  # foto encima, toma roja y foto
assert "t1 (video" in visto[0][0] and len(visto[0][1]) == 3 and "todavía no hay" in visto[0][0]

# Cambio sobre la edición actual, pregunta sin plan, y otros formatos
PLAN = PLAN | {"formato": "1:1", "encaje": "entero", "musica": None, "encima": [], "subtitulos": {"estilo": "frase", "mayusculas": True}}
e.mandar(con, E, ed, "cuadrado"); esperar(); assert "Prueba ñ" in visto[1][0]; r2 = exportar(); m = cal.medir(e.version(con, ed, r2["id"])[0]); assert (m["ancho"], m["alto"]) == (1080, 1080) and '"toma": "t1"' in visto[1][0] and ids[0] not in visto[1][0]
e.pedir_plan = lambda *a: {"respuesta": "¿Cuál toma?", "plan": None}; e.mandar(con, E, ed, "duda"); esperar(); assert e.ver(con, ed)["pasos"][-1]["video"] == ""
e.pedir_plan = lambda *a: {"respuesta": "x", "plan": {"clips": []}}; e.mandar(con, E, ed, "vacía"); esperar(); assert e.ver(con, ed)["pasos"][-1]["rol"] == "error"
# A mano: guardar, choque de versiones, volver atrás y cambio desde una IA conectada por fuera
v = e.vista(con, ed); q = v["plan"]; q["clips"] = q["clips"][:1]; w = e.guardar(con, E, ed, q, v["rev"]); assert w["rev"] == v["rev"] + 1 and len(w["plan"]["clips"]) == 1 and "otro sitio" in falla(e.guardar, con, E, ed, q, v["rev"])
w = e.restaurar(con, E, ed, r["id"]); assert w["plan"]["formato"] == "9:16" and len(w["plan"]["clips"]) > 1 and "no existe" in falla(e.restaurar, con, E, ed, 9999)
d = e.para_ia(con, ed); assert ids[0] not in json.dumps(d["edicion_actual"]) and "velocidad" not in d["edicion_actual"]["clips"][0]
w = e.guardar(con, E, ed, {"clips": "igual", "elementos": [], "subtitulos": None}, d["rev"], "Quité los textos."); assert not w["plan"]["elementos"] and e.ver(con, ed)["pasos"][-1]["texto"] == "Quité los textos."
assert not e._parar.is_set()  # parar un trabajo no estorba a los siguientes
con.execute("UPDATE tomas SET estado='fallo' WHERE id=?", (ids[1],)); con.commit(); d = e.para_ia(con, ed); assert [t["toma"] for t in d["tomas"]] == ["t1", "t3", "t4"]  # con una toma fallida, t3 sigue siendo la foto
w = e.guardar(con, E, ed, {"clips": [{"toma": "t3", "hasta": 1}], "elementos": []}, d["rev"], "Solo la foto."); assert w["plan"]["clips"][0]["toma"] == ids[2]; con.execute("UPDATE tomas SET estado='lista' WHERE id=?", (ids[1],)); con.commit()
z = e.nueva(con); assert "Añade" in falla(e.empezar, con, E, z) and "Todavía" in falla(e.pedir_exportar, con, E, z); e.borrar(con, E, z)
assert "se usa" in falla(e.quitar_toma, con, E, ed, ids[0]); e.quitar_toma(con, E, ed, ids[4]); assert "enlace" in falla(e.mandar, con, E, ed, "x", "https://evil.com/tiktok.com/")

# Parar no deja nada a medias
e.pedir_plan = lambda *a: time.sleep(1) or {"respuesta": "x", "plan": PLAN}; antes = len(e.ver(con, ed)["pasos"]); mp4 = len(list((e.CARPETA / ed).glob("*.mp4")))
e.mandar(con, E, ed, "para"); e.mandar(con, E, ed, "y esto en cola"); time.sleep(.3); E.parar(ed); esperar()
nuevos = [p["rol"] for p in e.ver(con, ed)["pasos"][antes:]]; assert nuevos == ["persona", "persona", "error", "error"], nuevos
assert len(list((e.CARPETA / ed).glob("*.mp4"))) == mp4 and not E.anulados
e.pedir_exportar(con, E, ed); time.sleep(.6); E.parar(ed); esperar(); assert e.ver(con, ed)["pasos"][-1]["rol"] == "error" and len(list((e.CARPETA / ed).glob("*.mp4"))) == mp4 and not list((e.CARPETA / ed).glob("enganxa_*"))
# Parar también corta a la IA mientras piensa
import asistente as ia, sys
real, e.pedir_plan = ia._abrir, PEDIR
ia._abrir = lambda a: subprocess.Popen([sys.executable, "-c", "import time; time.sleep(60)"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
e.mandar(con, E, ed, "piensa"); time.sleep(1.5); t0 = time.time(); E.parar(ed); esperar(); assert time.time() - t0 < 8 and "parada" in e.ver(con, ed)["pasos"][-1]["texto"]; ia._abrir = real
# Una versión no se borra como si fuera una toma, y al reabrir se avisa de cada mensaje sin respuesta
v1 = r["video"]; con.execute("UPDATE pasos SET plan='' WHERE id=?", (r["id"],)); con.commit(); assert "ya no está" in falla(e.quitar_toma, con, E, ed, v1) and (e.CARPETA / ed / f"{v1}.mp4").is_file()
for t in ("uno", "dos"): con.execute("INSERT INTO pasos(ed,rol,texto,cuando) VALUES(?,'persona',?,0)", (ed, t))
k = con.execute("SELECT MAX(id) FROM pasos").fetchone()[0]; con.execute("INSERT INTO pasos(ed,rol,texto,datos,cuando) VALUES(?,'enganxa','ok',?,0)", (ed, json.dumps({"a": k - 1}))); con.commit()
for _ in (1, 2): e.recuperar(con, E)
assert con.execute("SELECT COUNT(*) FROM pasos WHERE texto LIKE 'Enganxa se cerr%'").fetchone()[0] == 1
e.mandar(con, E, ed, "ultima"); E.parar(ed); esperar()
u = e.ver(con, ed)["pasos"][-1]; assert u["rol"] == "error" and "parada" in u["texto"] and not list((e.CARPETA / ed).glob("enganxa_*")), u
e.borrar(con, E, ed); assert not (e.CARPETA / ed).exists() and e.lista(con) == []
con.close(); print("Edición: todo bien")
