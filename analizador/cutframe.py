"""Cutframe dentro de Enganxa: lo arranca, le pasa videos y recoge lo exportado."""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import tempfile
import urllib.request
from pathlib import Path

import nucleo as n

def _indicada() -> Path | None:
    if os.environ.get("ENGANXA_CUTFRAME"):
        return Path(os.environ["ENGANXA_CUTFRAME"])
    nota = n.DATOS / "cutframe.txt"
    return Path(nota.read_text("utf-8").strip()) if nota.is_file() else None


def por_confirmar() -> str:
    """La carpeta de Cutframe que hay en los sitios habituales. No se ejecuta hasta que la persona la confirma."""
    if _indicada():
        return ""
    casa = Path.home()
    for b in (n.RAIZ.parent.parent, casa / "Downloads", casa / "Documents", casa / "Desktop"):
        for p in ("Cutframe*", "*/Cutframe*"):
            for d in sorted(b.glob(p)):
                if (d / "cutframe.mjs").is_file():
                    return str(d)
    return ""


def confirmar(ruta: str) -> None:
    if not ruta or ruta != por_confirmar():
        raise n.ErrorEnganxa("Esa carpeta de Cutframe ya no está ahí. Vuelve a abrir esta pestaña.")
    n.DATOS.mkdir(parents=True, exist_ok=True)
    (n.DATOS / "cutframe.txt").write_text(ruta, "utf-8")


def carpeta() -> Path:
    d = _indicada()
    if d and (d / "cutframe.mjs").is_file():
        return d
    raise n.ErrorEnganxa(f"Cutframe ya no está en {d}. Si lo moviste, borra {n.DATOS / 'cutframe.txt'} y vuelve a intentarlo." if d
                         else "Abre primero la pestaña Cutframe y confirma su carpeta." if por_confirmar() else "No encuentro Cutframe en este PC. Deja su carpeta en Descargas o Documentos.")


def _orden(*a, limite=60) -> str:
    c = carpeta()
    motor = c / "motor" / ("node.exe" if os.name == "nt" else "node")
    try:
        r = subprocess.run([str(motor) if motor.is_file() else "node", str(c / "cutframe.mjs"), *a, "--como", "Enganxa"], cwd=c, capture_output=True, timeout=limite, creationflags=n.SIN_VENTANA)
    except subprocess.TimeoutExpired:
        raise n.ErrorEnganxa("Cutframe tarda en responder. Inténtalo de nuevo.") from None
    except OSError:
        raise n.ErrorEnganxa("No se pudo arrancar Cutframe.") from None
    if r.returncode:
        raise n.ErrorEnganxa("Cutframe: " + (r.stderr.decode("utf-8", "replace").strip().removeprefix("Error: ")[:240] or "no respondió"))
    return r.stdout.decode("utf-8", "replace").strip()


def arrancar(puerto: int) -> dict:
    """Lo pone en marcha sin abrir su ventana. «dentro»: si acepta mostrarse en este panel."""
    m = re.search(r"http://127\.0\.0\.1:\d+/", _orden("abrir", "--sin", "ventana"))
    if not m:
        raise n.ErrorEnganxa("Cutframe no dijo en qué dirección está.")
    try:
        with urllib.request.urlopen(m[0], timeout=10) as r:
            permiso = r.headers.get("Content-Security-Policy") or ""
    except OSError:
        raise n.ErrorEnganxa("Cutframe arrancó, pero no responde.") from None
    return {"url": m[0], "dentro": f"http://127.0.0.1:{puerto}" in permiso}


def ventana() -> None:
    _orden("abrir")


def mandar(archivo: Path, nombre: str) -> None:
    """Añade el video a los medios del proyecto abierto. No toca la línea de tiempo."""
    limpio = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", Path(nombre).stem).strip(" .")[:80] or "video"
    with tempfile.TemporaryDirectory(prefix="enganxa_") as t:
        f = Path(t) / f"{limpio}.mp4"
        try:
            os.link(archivo, f)
        except OSError:

            shutil.copyfile(archivo, f)
        _orden("medio", str(f), limite=300)


def exportados() -> list[dict]:
    try:
        d = carpeta() / "exportados"
    except n.ErrorEnganxa:
        return []
    fs = [(f.name, f.stat()) for f in d.iterdir() if f.is_file() and f.suffix.lower() in (".mp4", ".mov", ".webm", ".mkv") and f.stat().st_size] if d.is_dir() else []
    return [{"nombre": x, "peso": s.st_size, "fecha": s.st_mtime} for x, s in sorted(fs, key=lambda y: -y[1].st_mtime)[:30]]


def exportado(nombre: str) -> Path:
    if nombre not in {x["nombre"] for x in exportados()}:  # solo lo que está en esa carpeta
        raise n.ErrorEnganxa("Ese video ya no está en los exportados de Cutframe.")
    return carpeta() / "exportados" / nombre
