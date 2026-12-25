"""Pruebas de publicar con Zernio, contra un Zernio de mentira: python -X utf8 pruebas_zernio.py"""
import json, os, subprocess, tempfile, time
tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
import zernio_falso
F = zernio_falso.Falso()
os.environ.update(ENGANXA_DATOS=tmp.name, ENGANXA_ZERNIO=F.url)
import calendario as c, claves, nucleo as n, zernio as z

con, P = c.conectar(), c.Publicador(); c.CARPETA.mkdir(parents=True)
def falla(f, *a, **k):
    try: f(*a, **k)
    except n.ErrorEnganxa as e: return str(e)
    raise SystemExit(f"debió fallar: {a} {k}")
V = os.path.join(tmp.name, "v.mp4")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=s=360x640:r=30:d=4", "-pix_fmt", "yuv420p", V], check=True)
TT = {"permiso": True, "comentarios": True}
def nueva(dentro=7200, **k): return c.guardar_en(con, {"archivo": c.preparar(V, "v")["archivo"], "texto": "hola #reel", "cuando": time.time() + dentro, "cuentas": ["z1"]} | k)
def ver(i): return dict(con.execute("SELECT * FROM publicaciones WHERE id=?", (i,)).fetchone())
def poner(i, **k): con.execute(f"UPDATE publicaciones SET {','.join(x + '=?' for x in k)} WHERE id=?", (*k.values(), i)); con.commit()
def girar(i, veces=3):
    for _ in range(veces): poner(i, espera=0); P.vuelta(con)
    return ver(i)
def cambiar(i, **k): return c.guardar_en(con, {"id": i, "rev": ver(i)["rev"], "cuentas": ["z1"], "cuando": time.time() + 7200} | k)

# Conexión: la clave no se guarda legible ni se devuelve
assert "Conecta" in falla(nueva) and "clave" in falla(z.conectar, "corta") and "acepta" in falla(z.conectar, "otra-clave-mala")
assert z.conectar(" clave-de-prueba ") == {"cuentas": 2} and "clave-de-prueba" not in json.dumps(z.estado()) and b"clave-de" not in (n.DATOS / "zernio.clave").read_bytes()
assert z.enlazar("tiktok").startswith("https://www.tiktok.com/") and "red" in falla(z.enlazar, "otra")

# Se manda en cuanto se programa y lo publica Zernio a su hora
i, = nueva(); p = girar(i); d = F.posts[p["contenedor"]]["datos"]
assert p["estado"] == "agendada" and d["platforms"][0] == {"platform": "instagram", "accountId": "z1", "platformOptions": {"thumbOffset": 0, "shareToFeed": True}} and d["scheduledFor"].endswith("Z") and F.creados == 1
girar(i); assert ver(i)["estado"] == "agendada" and F.creados == 1
poner(i, cuando=time.time() - 5); F.posts[p["contenedor"]].update(status="published", platforms=[{"platformPostUrl": "https://www.instagram.com/reel/x/"}])
p = girar(i); assert p["estado"] == "publicada" and p["enlace"].endswith("/x/") and not (c.CARPETA / f"{p['archivo']}.mp4").exists()
assert "no se puede" in falla(cambiar, i)

# Trial Reel e Instagram + TikTok a la vez
i, = nueva(prueba="SS_PERFORMANCE", portada=2); p = girar(i); o = F.posts[p["contenedor"]]["datos"]["platforms"][0]["platformOptions"]
assert o == {"thumbOffset": 2000, "trialParams": {"graduationStrategy": "SS_PERFORMANCE"}}
antes = con.execute("SELECT COUNT(*) FROM publicaciones").fetchone()[0]
assert "autorizas" in falla(nueva, cuentas=["z1", "z2"]) and con.execute("SELECT COUNT(*) FROM publicaciones").fetchone()[0] == antes
a, b = nueva(cuentas=["z1", "z2"], prueba="MANUAL", tiktok=TT); girar(a); girar(b)
o = F.posts[ver(b)["contenedor"]]["datos"]["platforms"][0]["platformOptions"]
assert ver(b)["prueba"] == "" and ver(a)["prueba"] == "MANUAL" and o["expressConsentGiven"] and o["allowComment"] and not o["allowDuet"] and o["privacyLevel"] == "PUBLIC_TO_EVERYONE" and ver(a)["archivo"] != ver(b)["archivo"]

# Se pierde la respuesta: no se crea dos veces
antes = F.creados; i, = nueva(); F.fallo = "respuesta"; P.vuelta(con); assert ver(i)["estado"] == "enviando"
assert "enviando" in falla(cambiar, i) and "enviando" in falla(c.borrar, con, i) and "enviándose" in falla(c.desconectar_zernio, con)
assert girar(i)["estado"] == "agendada" and F.creados == antes + 1

# Envío dudoso y tarde: se busca en Zernio antes de decidir
i2, = nueva(); F.fallo = "respuesta"; P.avanzar(con, con.execute("SELECT * FROM publicaciones WHERE id=?", (i2,)).fetchone()); poner(i2, subido=time.time() - 90000)
F.fallo = "clave"; assert girar(i2)["estado"] == "enviando"; F.fallo = ""; antes = F.creados; assert girar(i2)["estado"] == "agendada" and F.creados == antes; c.borrar(con, i2)
i2, = nueva(); F.fallo = "red"; poner(i2, estado="enviando", subido=time.time() - 90000, media="x"); F.fallo = ""; assert girar(i2)["estado"] == "perdida" and F.creados == antes; c.borrar(con, i2)
# Varias cuentas: o todas o ninguna
real, veces = c.foto, con.execute("SELECT COUNT(*) FROM publicaciones").fetchone()[0]
g = c._destino; c._destino = lambda d, dur, pr: g(d, dur, pr) if pr != "MANUAL" or d["cuenta"] == "z1" else falla(None); 
try: nueva(cuentas=["z1", "z2"], prueba="MANUAL", tiktok=TT); raise SystemExit("debió fallar")
except TypeError: pass
c._destino = g; con.commit(); assert con.execute("SELECT COUNT(*) FROM publicaciones").fetchone()[0] == veces

# Cambiar o quitar la retira de Zernio; si ya salió, no se finge
viejo = ver(i)["contenedor"]; cambiar(i, texto="otro"); assert viejo not in F.posts and girar(i)["estado"] == "agendada" and F.posts[ver(i)["contenedor"]]["datos"]["content"] == "otro"
post = ver(i)["contenedor"]; F.posts[post]["status"] = "publishing"; assert "publicando" in falla(c.borrar, con, i) and ver(i)["estado"] == "agendada"
F.posts[post]["status"] = "scheduled"; poner(i, cuando=time.time() + 30); assert "minuto" in falla(c.borrar, con, i); poner(i, cuando=time.time() + 7200)
F.fallo = "clave"; falla(c.borrar, con, i); assert ver(i)["estado"] == "agendada"; F.fallo = ""
c.borrar(con, i); assert post not in F.posts

# Editar mientras se sube: no queda nada suelto en Zernio
i, = nueva(); vieja = ver(i); cambiar(i, texto="nuevo"); antes = F.creados; P.avanzar(con, con.execute("SELECT * FROM publicaciones WHERE id=?", (i,)).fetchone()) ; assert F.creados == antes + 1
i, = nueva(); vieja = con.execute("SELECT * FROM publicaciones WHERE id=?", (i,)).fetchone(); cambiar(i, texto="nuevo"); antes = F.creados; P.avanzar(con, vieja); assert F.creados == antes and ver(i)["estado"] == "programada"

# Se envía justo mientras se cambia o se quita: no puede quedar una copia programada allí
real = c._retirar
def cruce(p): real(p); c._retirar = real; P.avanzar(con, p)
for f in (cambiar, lambda i: c.borrar(con, i)):
    poner(i, estado="programada", contenedor="", rev=ver(i)["rev"] + 1); c._retirar = cruce; falla(f, i); assert ver(i)["estado"] == "agendada" and ver(i)["contenedor"] in F.posts
poner(i, estado="fallida"); F.fallo = "clave"; c.borrar(con, i); F.fallo = ""; i, = nueva()

# Fallos: subida, rechazo, sin red, borrada allí, no publicada
F.fallo = "subida"; p = girar(i, 2); assert p["estado"] == "programada" and p["intentos"] == 2; F.fallo = ""; assert girar(i)["estado"] == "agendada"
i, = nueva(); F.fallo = "rechazo"; p = girar(i); assert p["estado"] == "fallida" and "200 followers" in p["error"]; F.fallo = ""
cambiar(i); p = girar(i); assert p["estado"] == "agendada"
poner(i, cuando=time.time() - 5); F.fallo = "clave"; assert girar(i)["estado"] == "agendada"; F.fallo = ""
F.posts[p["contenedor"]].update(status="failed", platforms=[{"error": {"message": "video too short"}}]); p = girar(i); assert p["estado"] == "fallida" and "too short" in p["error"]
i, = nueva(); p = girar(i); del F.posts[p["contenedor"]]; poner(i, cuando=time.time() - 5); assert "borró" in girar(i)["error"]
i, = nueva(); poner(i, cuando=time.time() - 3700); antes = F.creados; assert girar(i)["estado"] == "perdida" and F.creados == antes

# Desconectar: lo programado vuelve a borrador y sale de Zernio
i, = nueva(); post = girar(i)["contenedor"]; F.cuentas, guarda = [], F.cuentas; assert "otra cuenta" in falla(c.conectar_zernio, con, "clave-de-prueba"); F.cuentas = guarda
assert c.desconectar_zernio(con) == 0 and post not in F.posts and ver(i)["estado"] == "borrador" and not z.estado()["conectado"]
z.conectar("clave-de-prueba"); cambiar(i); girar(i); F.fallo = "clave"; assert c.desconectar_zernio(con) == 1 and "zernio.com" in ver(i)["error"]
con.close(); print("Zernio: todo bien")
