"""Pruebas de las cuentas de Instagram, contra un Zernio de mentira: python -X utf8 pruebas_reels.py"""
import json, os, sqlite3, subprocess, tempfile, time
from pathlib import Path
tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
import zernio_falso
F = zernio_falso.Falso(); os.environ.update(ENGANXA_DATOS=tmp.name, ENGANXA_ZERNIO=F.url)
import nucleo as n, reels, zernio as z, matriz, mcp_enganxa as m
def falla(f, *a):
    try: f(*a)
    except n.ErrorEnganxa as e: return str(e)
    raise SystemExit(f"debió fallar: {a}")

# Una base de antes de Instagram se actualiza sin perder nada
v0 = sqlite3.connect(n.BD); v0.executescript(n.ESQUEMA.replace(", extra TEXT", "")); v0.execute("INSERT INTO cuentas(id,red,usuario,propia) VALUES(1,'tiktok','prueba_ig',1)")
v0.execute("INSERT INTO videos VALUES('tt_1',1,'https://www.tiktok.com/@prueba_ig/video/1','viejo',30,?,900,1,1,1,1,1)", (time.time() - 9e5,)); v0.commit(); v0.close()
con = n.conectar(); n.conectar().close(); assert n.video(con, "tt_1")["titulo"] == "viejo" and n.video(con, "tt_1")["extra"] == {}

V = os.path.join(tmp.name, "v.mp4"); subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=s=180x320:r=10:d=4", "-pix_fmt", "yuv420p", V], check=True); F.video = Path(V).read_bytes()
dia = lambda d: time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime(time.time() - d * 86400))
def suyo(i, vistas, dias=9, **k):
    p = {"mediaProductType": "REELS", "content": f"reel {i} #a", "videoDurationSeconds": 20, "isSharedToFeed": True, "mediaItems": [{"type": "video", "url": F.url + "/video.mp4"}]} | k.pop("post", {})
    return {"platformPostId": str(i), "platformPostUrl": f"https://www.instagram.com/reel/{i}/", "publishedAt": dia(dias) + ".000Z", "metrics": {"views": vistas, "likes": 5, "comments": 1, "shares": 2, "saves": 3, "skipRate": 60, "averageWatchTime": 4000, "reach": 90} | k, "post": p}
F.reels = [suyo(i, 200) for i in range(1, 7)] + [suyo(7, 900, skipRate=40), suyo(8, 5000, post={"isSharedToFeed": False}), suyo(9, 9, post={"mediaProductType": "FEED"}), suyo(10, None)]
def ajeno(i, vistas, **k): return {"id": str(i), "mediaProductType": "REELS", "caption": f"ajeno {i}", "permalink": f"https://www.instagram.com/reel/a{i}/", "timestamp": dia(8) + "+0000", "viewCount": vistas, "likeCount": 10, "commentsCount": 2, "mediaUrl": F.url + "/video.mp4"} | k
F.ajenas["ana.b"] = [ajeno(100 + i, 1000 + i) for i in range(7)] + [ajeno(107, 9000, mediaUrl=None), ajeno(108, None, mediaProductType="FEED"), ajeno(109, 1, mediaUrl=F.url + "/salto")]

mia = n.agregar_cuenta(con, "@Prueba_IG", True, "", "instagram"); assert mia != 1
assert "conecta antes" in falla(n.actualizar_cuenta, con, mia) and "conecta" in con.execute("SELECT error FROM cuentas WHERE id=?", (mia,)).fetchone()[0]
z.conectar("clave-de-prueba")

# La propia: varias páginas, sin fotos, sin los que no tienen vistas, y los de prueba aparte
assert n.actualizar_cuenta(con, mia) == 8; vs = {v["id"]: v for v in n.videos_de(con, mia)}
assert vs["ig_7"]["multiplicador"] == 4.5 and vs["ig_7"]["nivel"] == "destaca" and vs["ig_8"]["aparte"] and vs["ig_1"]["normal"] == 200 and vs["ig_7"]["duracion"] == 20 and abs(vs["ig_1"]["dias"] - 9) < .1
s = " ".join(x["texto"] for x in n.video(con, "ig_7")["senales"]); assert "se va el 40 %" in s and "retiene mejor" in s and "reel de prueba" in n.video(con, "ig_8")["senales"][0]["texto"]
assert "ig_8" not in n.por_analizar(con, mia) and "ig_7" in n.por_analizar(con, mia) and "40 %" in n.encargo(con, "porque", "ig_7") and "en Instagram" in n.encargo(con, "estrategia")
f = next(r for r in n.patrones(con, [mia])["rasgos"] if r["clave"] == "abandono"); assert f["n_arriba"] == 1

# Una ajena: sin guardados ni duración hasta analizarla
aj = n.agregar_cuenta(con, "https://www.instagram.com/ana.b/"); assert n.actualizar_cuenta(con, aj) == 9
v = n.video(con, "ig_100"); assert v["duracion"] == 0 and v["t_guardados"] is None and v["t_likes"] and "Duración: sin dato" in n.encargo(con, "hooks", "ig_100")
r = n.resumen_cuenta(con, aj); assert r["nombre"] == "Ana B" and r["duracion"] is None and r["t_guardados"] is None and "ig_107" not in n.por_analizar(con, aj)
callado = lambda a: {"words": [], "text": "", "language_code": "es"}
assert n.analizar_video(con, "ig_106", callado)["duracion"] == 4 and n.video(con, "ig_106")["duracion"] == 4 and (n.MEDIA / "ig_106_tira.jpg").is_file()  # está en la segunda página
n.actualizar_cuenta(con, aj); assert n.video(con, "ig_106")["duracion"] == 4 and n.video(con, "ig_106")["analisis"], "volver a leer no borra lo medido"
assert "no deja descargar" in falla(n.analizar_video, con, "ig_107", callado) and "302" in falla(n.analizar_video, con, "ig_109", callado)
assert n.analizar_video(con, "ig_1", callado) and n.video(con, "ig_1")["duracion"] == 20
F.ajenas["ana.b"] = []; assert "no muestra reels" in falla(n.actualizar_cuenta, con, aj)
no = n.agregar_cuenta(con, "nadie", red="instagram"); assert "profesionales" in falla(n.actualizar_cuenta, con, no)

# Los videos solo se bajan de los servidores de Instagram
F.reels[0]["post"]["mediaItems"] = [{"type": "image", "url": "x"}]; n.actualizar_cuenta(con, mia); assert not n.video(con, "ig_1")["extra"]["bajable"]
r = n.resumen_cuenta(con, mia); assert r["aparte"] == 1 and r["videos"] == 8 and r["mejor"]["id"] == "ig_7"

# Si la cuenta deja de estar conectada, lo que Instagram ya no da se conserva; al volver, se completa
F.ajenas["prueba_ig"] = [ajeno(7, 950), ajeno(8, 5100), ajeno(50, 300)]; cs = F.cuentas[0]["username"]; F.cuentas[0]["username"] = "otra"; z.refrescar(); n.actualizar_cuenta(con, mia)
v = n.video(con, "ig_7"); assert (v["vistas"], v["guardados"], v["duracion"], v["extra"]["abandono"]) == (950, 3, 20, 40) and n.video(con, "ig_8")["aparte"] and n.video(con, "ig_50")["duracion"] == 0
F.cuentas[0]["username"] = cs; z.refrescar(); F.reels.insert(0, suyo(50, 310)); n.actualizar_cuenta(con, mia); assert n.video(con, "ig_50")["duracion"] == 20

del os.environ["ENGANXA_ZERNIO"]; assert "no es suya" in falla(reels.bajar, "prueba_ig", "2", Path(tmp.name)); os.environ["ENGANXA_ZERNIO"] = F.url
assert reels.CDN.search("scontent-lhr6-1.cdninstagram.com") and not reels.CDN.search("cdninstagram.com.malo.com") and not reels.CDN.search("malocdninstagram.com")

# El mismo usuario en las dos redes no se confunde
assert len(m._cuentas(con, "prueba_ig")) == 2 and m._cuentas(con, "@prueba_ig", "instagram") == [mia]
x = json.loads(m.videos(con, {"usuario": "prueba_ig", "red": "instagram", "limite": 50})[0]["text"].split("\n", 1)[1]); assert {i["red"] for i in x} == {"instagram"} and any(i.get("reel_de_prueba") for i in x) and x[0]["abandono"] == 60
assert len(m._todas(con, {"red": "tiktok"})) == 1 and len(m._todas(con, {})) == 4
assert "indica la red" in falla(m.analizar_c, con, {"usuario": "prueba_ig"}); matriz.piezas(con)
con.close(); print("Reels: todo bien")
