"""Genera los SVG de la marca Enganxa. Uso: python generar.py <outfit.woff2>"""
import sys, math, pathlib
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
AZUL, LIMA, LILA, BLANCO, NEGRO = '#2B2BFF', '#D4FF3A', '#8A8AFF', '#FFFFFF', '#0B0B0D'
S = pathlib.Path(__file__).parent / 'svg'
f = TTFont(sys.argv[1])
if 'fvar' in f: f = instantiateVariableFont(f, {'wght': 600})
gs, cm, em = f.getGlyphSet(), f.getBestCmap(), f['head'].unitsPerEm

def play(p=((60, 8), (87, 23), (60, 38)), r=3):
    d, n = [], len(p)
    for i in range(n):
        (x1, y1), (x2, y2) = p[i], p[(i + 1) % n]; l = math.hypot(x2 - x1, y2 - y1)
        nx, ny = (y2 - y1) / l * r, -(x2 - x1) / l * r
        d.append(f"{'A3 3 0 0 1 ' if i else 'M'}{x1+nx:.3f} {y1+ny:.3f}L{x2+nx:.3f} {y2+ny:.3f}")
    x1, y1 = d[0][1:].split('L')[0].split()
    return ''.join(d) + f'A3 3 0 0 1 {x1} {y1}z'
ANZUELO = 'M76 44V62A31 31 0 0 1 14 62V46A6 6 0 0 1 26 46V62A19 19 0 0 0 64 62V44A6 6 0 0 1 76 44z' \
          'M24.112 41.631L41.112 57.631A6 6 0 0 1 32.888 66.369L15.888 50.369A6 6 0 0 1 24.112 41.631z'
PLAY = play()

def palabra(x, base, t):
    k, d = t / em, ''
    for c in 'Enganxa':
        g = cm[ord(c)]; pen = SVGPathPen(gs, ntos=lambda v: f'{v:.2f}'.rstrip('0').rstrip('.'))
        gs[g].draw(TransformPen(pen, (k, 0, 0, -k, x, base))); d += pen.getCommands(); x += gs[g].width * k - .02 * t
    return d, x
PAL, FIN = palabra(108.6, 67.2, 54.5)
def svg(n, vb, cuerpo): (S / f'{n}.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{cuerpo}</svg>\n', encoding='utf-8')
def simb(a, p): return f'<path fill="{a}" d="{ANZUELO}"/><path fill="{p}" d="{PLAY}"/>'
for n, a, p in (('fondo-azul', BLANCO, LIMA), ('fondo-blanco', AZUL, LILA), ('fondo-negro', LIMA, LILA), ('todo-blanco', BLANCO, BLANCO), ('todo-negro', NEGRO, NEGRO)):
    svg(f'logo-{n}', f'8 0 {FIN-8+4:.1f} 97', simb(a, p) + f'<path fill="{a}" d="{PAL}"/>')
    svg(f'simbolo-{n}', '6 -1 92 98', simb(a, p))
# icono y perfil: símbolo centrado sobre azul (centro óptico 52,48.5)
for n, e in (('icono-app', 1.48), ('foto-perfil', 1.25)):
    lado = 100 * 2 / e
    svg(n, f'{52-lado/2:.2f} {48.5-lado/2:.2f} {lado:.2f} {lado:.2f}', f'<path fill="{AZUL}" d="M-60-60H170V170H-60z"/>' + simb(BLANCO, LIMA))
