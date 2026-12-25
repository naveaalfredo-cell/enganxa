"""Pruebas del calendario con un Instagram de mentira: python -X utf8 pruebas_calendario.py"""
import os, subprocess, tempfile, time
from contextlib import closing
tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
import meta_falsa
F = meta_falsa.Falsa()
os.environ.update(ENGANXA_DATOS=tmp.name, ENGANXA_GRAPH=F.url, ENGANXA_SUBIDA=F.url)
import calendario as c, instagram as ig, nucleo as n

con, P = c.conectar(), c.Publicador(); c.CARPETA.mkdir(parents=True)
def falla(f, *a):
    try: f(*a)
    except n.ErrorEnganxa as e: return str(e)
    raise SystemExit(f"debió fallar: {a}")
def video(nombre="v", *extra, t=4):
    f = os.path.join(tmp.name, nombre + ".mp4")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"testsrc=s=360x640:r=30:d={t}", "-f", "lavfi", "-i", f"sine=d={t}", "-pix_fmt", "yuv420p", *extra, f], check=True)
    return f
def nueva(dentro=0, **k):
    return c.guardar(con, {"archivo": c.preparar(V, "v")["archivo"], "texto": "hola #reel", "cuando": time.time() + dentro, "cuenta": "900"} | k)
def cambiar(i, **k): return c.guardar(con, {"id": i, "rev": ver(i)["rev"], "cuenta": "900"} | k)
def ver(i): return dict(con.execute("SELECT * FROM publicaciones WHERE id=?", (i,)).fetchone())
def poner(i, **k): con.execute(f"UPDATE publicaciones SET {','.join(x + '=?' for x in k)} WHERE id=?", (*k.values(), i)); con.commit()
def girar(i, veces=8):
    for _ in range(veces):
        poner(i, espera=0); P.vuelta(con)
    return ver(i)

# Video: lo que ya vale se copia; lo que no, se convierte
V = video()
assert not c.preparar(V, "v")["recodificado"]
r = c.preparar(video("raro", "-c:v", "mpeg4", "-r", "15"), "raro"); m = c.medir(c.CARPETA / f"{r['archivo']}.mp4")
assert r["recodificado"] and c._vale(m) and abs(m["duracion"] - 4) < .3, m
falla(c.preparar, video("corto", t=1), "corto")
open(os.path.join(tmp.name, "x.txt"), "w").write("no soy un video"); falla(c.preparar, os.path.join(tmp.name, "x.txt"), "x")

# Conexión
assert ig.cuenta() is None and "Conecta" in falla(nueva)
i = c.guardar(con, {"archivo": c.preparar(V, "v")["archivo"], "texto": "sin conectar"}); assert ver(i)["estado"] == "borrador"; c.borrar(con, i)
assert "caducó" in falla(ig.conectar, "1", "s", "viejo")
F.permisos.remove("instagram_content_publish"); assert "instagram_content_publish" in falla(ig.conectar, "1", "s", "corto"); F.permisos.append("instagram_content_publish")
F.paginas = 0; falla(ig.conectar, "1", "s", "corto")
F.paginas = 2; assert len(ig.conectar("1", "s", "corto")["elegir"]) == 2 and ig.cuenta() is None
assert ig.conectar("1", "s", "corto", "900") == {"usuario": "prueba0"} and set(ig.cuenta()) == {"id", "usuario", "aviso"}
crudo = ig.FICHERO.read_bytes(); assert b"PAGINA0" not in crudo and b"prueba0" not in crudo

# Límites
for malo in ({"texto": "a" * 2201}, {"texto": "#a " * 31}, {"texto": "@a " * 21}, {"prueba": "OTRO"}, {"archivo": "../../x"}, {"cuando": time.time() - 9999}): falla(lambda k: nueva(**k), malo)

# Reel normal y Trial Reel
i = nueva(); p = girar(i); d = list(F.reservas.values())[-1]
assert p["estado"] == "publicada" and p["enlace"].startswith("https://www.instagram.com/reel/") and d["datos"]["share_to_feed"] and "trial_params" not in d["datos"] and d["peso"] > 1000
assert not (c.CARPETA / f"{p['archivo']}.mp4").exists() and (c.CARPETA / f"{p['archivo']}.jpg").exists()
i = nueva(prueba="MANUAL", portada=2); assert girar(i)["estado"] == "publicada"; d = list(F.reservas.values())[-1]["datos"]
assert d["trial_params"] == {"graduation_strategy": "MANUAL"} and d["thumb_offset"] == 2000

# Se sube antes, pero no se publica antes de su hora; y no se toca lo que queda lejos
antes = len(F.publicados); i = nueva(300); lejos = nueva(7200); assert girar(i)["estado"] == "lista" and len(F.publicados) == antes and ver(lejos)["estado"] == "programada"
reserva = ver(i)["contenedor"]; cambiar(i, texto="otro texto", cuando=time.time()); assert ver(i)["contenedor"] == ""
assert girar(i)["contenedor"] != reserva and list(F.reservas.values())[-1]["datos"]["caption"] == "otro texto" and len(F.publicados) == antes + 1
assert "no se puede cambiar" in falla(lambda _: cambiar(i, texto="tarde"), 0)

# La respuesta se pierde después de publicar: no se publica dos veces
i = nueva(); F.fallo = "respuesta"; antes = len(F.publicados); assert girar(i, 10)["estado"] == "publicada" and len(F.publicados) == antes + 1
# Se cierra Enganxa justo al publicar, antes de mandar la orden: al volver, sale una sola vez
i = nueva(); 
while ver(i)["estado"] != "lista": poner(i, espera=0); P.avanzar(con, ver(i))
poner(i, estado="publicando"); antes = len(F.publicados); assert girar(i, 3)["estado"] == "publicada" and len(F.publicados) == antes + 1
# Sin internet reintenta solo; con el PC apagado demasiado tiempo, pregunta
i = nueva(); F.fallo = "red"; p = girar(i, 3); assert p["estado"] == "programada" and p["intentos"] == 3 and "solo" in p["error"]
F.fallo = ""; assert girar(i)["estado"] == "publicada"
i = nueva(); poner(i, cuando=time.time() - 3700); antes = len(F.publicados); assert girar(i)["estado"] == "perdida" and len(F.publicados) == antes
# Editar o quitar mientras se sube: gana la persona
i = nueva(); vieja = ver(i); cambiar(i, texto="nuevo", cuando=time.time() + 7200); P.avanzar(con, vieja); assert ver(i)["estado"] == "programada" and ver(i)["contenedor"] == ""
c.borrar(con, i); P.avanzar(con, vieja) if (c.CARPETA / f"{vieja['archivo']}.mp4").exists() else None; assert not con.execute("SELECT 1 FROM publicaciones WHERE id=?", (i,)).fetchone()
# Rechazos definitivos
i = nueva(prueba="MANUAL"); F.fallo = "trial"; p = girar(i); assert p["estado"] == "fallida" and "Trial reels" in p["error"]
i = nueva(); F.fallo = ""; girar(i, 1); F.fallo = "clave"; p = girar(i, 2); assert p["estado"] == "fallida" and "conectar" in p["error"].lower(); F.fallo = ""
i = nueva(); poner(i, estado="publicando"); falla(c.borrar, con, i); falla(c.desconectar, con); poner(i, estado="lista")
c.desconectar(con); assert ig.cuenta() is None and ver(i)["estado"] == "borrador" and ver(lejos)["estado"] == "borrador"

# Revisión de Codex: cuenta cambiada, video repetido, edición vieja, cancelar tarde, respuesta sin confirmar, subida lenta
ig.conectar("1", "s", "corto", "900")
assert "cambió" in falla(lambda _: nueva(cuenta="901"), 0)
i = nueva(7200); falla(lambda _: nueva(archivo=ver(i)["archivo"]), 0)
v = ver(i)["rev"]; cambiar(i, texto="a"); assert "cambió" in falla(c.guardar, con, {"id": i, "rev": v, "texto": "b"}) and ver(i)["texto"] == "a"
i = nueva(); F.fallo = "sin id"; antes = len(F.publicados); assert girar(i, 10)["estado"] == "publicada" and len(F.publicados) == antes + 1
falla(c.borrar, con, i); c.borrar(con, i, True)
i = nueva(); c.Publicador("publicar").vuelta(con); assert ver(i)["estado"] == "programada"; c.Publicador("subir").vuelta(con); assert ver(i)["estado"] == "procesando"
con.close(); print("Calendario: todo bien")
