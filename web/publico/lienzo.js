'use strict';
// Dibuja la edición en un lienzo. La vista previa y el MP4 usan este mismo dibujo: lo que se ve es lo que se exporta.
const Lienzo = (() => {
  const TAM = 82, LETRAS = 19, SEMI = .166, MEDIDAS = {'9:16': [1080, 1920], '4:5': [1080, 1350], '1:1': [1080, 1080], '16:9': [1920, 1080]};
  const TAMSUB = {frase: 64, caja: 72, acumula: 76, karaoke: 76, una: 120}, FUNDEN = {fundido: 1, subir: 1, bajar: 1, izquierda: 1, derecha: 1, zoom: 1, pop: 3};
  let E = null, letra = null;
  async function cargar() {
    if (E) return E;
    E = await (await fetch('/efectos.json')).json(); // si falla, el editor se puede volver a abrir
    try { letra = new FontFace('Outfit Enganxa', 'url(/letra.ttf)'); await letra.load(); document.fonts.add(letra); } catch { /* se usa la letra del panel */ }
    // Los filtros de color, con la misma matriz que FFmpeg.
    const caja = document.createElement('div'); caja.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; caja.setAttribute('aria-hidden', 'true');
    caja.innerHTML = `<svg width="0" height="0">${Object.entries(E.filtros).map(([k, f]) => `<filter id="f-${k}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${[0, 1, 2].map(i => f.m.slice(i * 3, i * 3 + 3).join(' ') + ' 0 0').join(' ')} 0 0 0 1 0"/><feComponentTransfer>${['R', 'G', 'B'].map(c => `<feFunc${c} type="linear" slope="${f.k}" intercept="${f.b}"/>`).join('')}</feComponentTransfer></filter>`).join('')}</svg>`;
    document.body.append(caja);
    E.dibujos = Object.fromEntries(Object.entries(E.formas).map(([k, ps]) => [k, ps.map(q => 'M' + q.map(x => x.join(' ')).join('L') + 'Z').join('')]));
    for (const k in E.formas) { const p = new Path2D(); for (const q of E.formas[k]) { q.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.closePath(); } E.formas[k] = p; }
    return E;
  }

  const entre = (ps, t) => { if (t <= ps[0][0]) return ps[0][1]; for (let i = 1; i < ps.length; i++) if (t < ps[i][0]) { const [a, x] = ps[i - 1], [b, y] = ps[i]; return x + (y - x) * (t - a) / (b - a); } return ps.at(-1)[1]; };
  function efecto(que, u, v) {
    const e = 1 - (1 - u) ** 3; v.o *= Math.min(1, u * (FUNDEN[que] || 1e9));
    if (que === 'pop') v.s *= entre([[0, .3], [.6, 1.12], [1, 1]], u);
    else if (que === 'subir') v.y += .06 * (1 - e);
    else if (que === 'bajar') v.y -= .06 * (1 - e);
    else if (que === 'izquierda') v.x -= .35 * (1 - e);
    else if (que === 'derecha') v.x += .35 * (1 - e);
    else if (que === 'zoom') v.s *= 1 + 1.2 * (1 - e);
    else if (que === 'giro') { v.r -= 90 * (1 - e); v.s *= .2 + .8 * e; }
    else if (que === 'voltear') v.w *= Math.max(.02, Math.sin(e * Math.PI / 2));
  }
  function curva(e, dur) {
    const te = e.entrada && e.entrada !== 'escribir' ? Math.min(.4, dur * .4) : 0, ts = e.salida ? Math.min(.35, dur * .4) : 0, ks = e.claves.length ? e.claves : [{...e, t: 0}], T = new Set([0, dur]);
    ks.forEach(k => k.t > 0 && k.t < dur && T.add(k.t)); for (let i = 0; i < 6; i++) { if (te) T.add(te * i / 5); if (ts) T.add(dur - ts * i / 5); }
    const sal = [];
    for (const t of [...T].sort((a, b) => a - b)) {
      if (sal.length && t - sal.at(-1)[0] < .004) continue;
      const v = {w: 1, o: e.opacidad}; for (const [a, b] of [['x', 'x'], ['y', 'y'], ['s', 'escala'], ['r', 'giro']]) v[a] = entre(ks.map(k => [k.t, k[b]]), t);
      if (te && t < te) efecto(e.entrada, t / te, v);
      if (ts && dur - t < ts) efecto(e.salida, (dur - t) / ts, v);
      sal.push([t, v]);
    }
    return sal;
  }
  function valores(e, dur, t) {
    const ks = curva(e, dur), v = {}; for (const k in ks[0][1]) v[k] = entre(ks.map(([a, q]) => [a, q[k]]), t);
    const p = 2 * Math.PI * t;
    if (e.bucle === 'pulso') v.s *= 1 + .07 * Math.sin(p / 1.1); else if (e.bucle === 'flotar') v.y += .012 * Math.sin(p / 2.4); else if (e.bucle === 'temblar') v.r += 4 * Math.sin(p / .24); else if (e.bucle === 'girar') v.r += 90 * t;
    return v;
  }
  function camara(c, d, t, sale) {
    const h = Math.min(SEMI, d / 2), z0 = c.zoom, f0 = c.foco_x, zm = Math.max(z0, 1.15), k = t / d;
    const [[a, x], [b, y]] = {acercar: [[z0, f0], [z0 * 1.12, f0]], alejar: [[z0 * 1.12, f0], [z0, f0]], izquierda: [[zm, .8], [zm, .2]], derecha: [[zm, .2], [zm, .8]]}[c.movimiento] || [[z0, f0], [z0, f0]];
    let z = a + (b - a) * k, f = x + (y - x) * k;
    for (const [que, q, lado] of [[c.transicion, t < h ? (1 - t / h) ** 3 : 0, 0], [sale, d - t < h ? (1 - (d - t) / h) ** 2 : 0, 1]]) { if (que === 'zoom') z *= 1 + .5 * q; else if (que === 'barrido') { z *= 1 + .6 * q; f += (lado - f) * q; } }
    return [z, f, c.foco_y];
  }
  function partir(texto, caben) {
    const sal = [];
    for (const l of texto.split('\n')) { let a = ''; for (const w of l.split(/\s+/).filter(Boolean)) if (a && a.length + 1 + w.length > caben) { sal.push(a); a = w; } else a = (a + ' ' + w).trim(); sal.push(a); }
    const r = sal.filter(Boolean); return r.length ? r : [''];
  }
  const oscuro = (h, k) => '#' + [1, 3, 5].map(i => Math.floor(parseInt(h.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
  function capas(e) {
    const c = e.color, b = {dx: 0, dy: 0, color: c, borde: 0, cborde: '#000000', blur: 0, o: 1};
    if (e.tipo === 'forma') return [...(e.brillo ? [{...b, borde: 14, cborde: c, blur: 16, o: .55}] : []), b];
    return {borde: [{...b, borde: 6}], limpio: [{...b, dy: 3, color: '#000000', borde: 3, blur: 9, o: .6}, b], caja: [{...b, borde: 20, cborde: e.fondo, caja: true}],
      neon: [{...b, borde: 16, cborde: c, blur: 18, o: .5}, {...b, borde: 6, cborde: c, blur: 5, o: .8}, {...b, color: '#FFFFFF'}],
      '3d': [...Array.from({length: 9}, (_, i) => ({...b, dx: (9 - i) * 1.4, dy: (9 - i) * 1.6, color: oscuro(c, .45), borde: 2, cborde: oscuro(c, .3)})), {...b, borde: 1.5, cborde: oscuro(c, .75)}]}[e.estilo];
  }
  const fuente = tam => `${tam / E.em}px "Outfit Enganxa", Outfit, sans-serif`;
  const vistas = (e, dur, t) => { const n = e.texto.replace(/\n/g, '').length; return e.entrada !== 'escribir' ? n : Math.min(n, Math.floor(t / Math.min(dur * .6, n / 18) * n + 1e-6) + 1); };

  // medida: tamaño sin escalar, para poder tocar los elementos
  function medida(c, e, tomas, W, H) {
    const k = Math.min(W, H) / 1080;
    if (e.tipo === 'forma') return [W / 4, W / 4];
    if (e.tipo === 'toma') { const t = tomas[e.toma]; return e.lleno ? [W, H] : [W, W * (t.alto || 1920) / (t.ancho || 1080)]; }
    c.font = fuente(TAM * k); const l = partir(e.texto, LETRAS); return [Math.max(...l.map(x => c.measureText(x).width)) + 20 * k, l.length * TAM * k + 10 * k];
  }
  function trazo(c, q, k, pinta) {
    c.globalAlpha *= q.o; c.lineJoin = 'round';
    if (q.blur) c.filter = `blur(${q.blur * k * .62}px)`;
    if (q.borde && !q.caja) { c.lineWidth = q.borde * 2; c.strokeStyle = q.cborde; pinta('stroke'); }
    c.fillStyle = q.color; pinta('fill');
  }
  function texto(c, e, dur, t, v, W, H, px) {
    const k = Math.min(W, H) / 1080, ls = partir(e.texto, LETRAS), n = vistas(e, dur, t);
    for (const q of capas(e)) {
      c.save(); c.globalAlpha = v.o; c.translate(v.x * W + q.dx * k * v.s, v.y * H + q.dy * k * v.s); c.rotate(v.r * Math.PI / 180); c.scale(v.s * v.w * k, v.s * k); c.font = fuente(TAM); c.textBaseline = 'alphabetic';
      const lineas = ls.map((l, i) => ({l, a: c.measureText(l).width, y: (i - ls.length / 2) * TAM}));
      if (q.caja) { c.fillStyle = q.cborde; let r = n; for (const l of lineas) { const x = l.l.slice(0, Math.max(0, r)); r -= l.l.length; if (x) c.fillRect(-l.a / 2 - q.borde, l.y - q.borde, c.measureText(x).width + 2 * q.borde, TAM + 2 * q.borde); } }
      trazo(c, q, k * v.s * px, m => { let r = n; for (const l of lineas) { const x = l.l.slice(0, Math.max(0, r)); r -= l.l.length; if (x) c[m + 'Text'](x, -l.a / 2, l.y + E.asc * TAM); } });
      c.restore();
    }
  }
  function forma(c, e, v, W, H, px) {
    const k = Math.min(W, H) / 1080, f = W / 4 / 200;
    for (const q of capas(e)) { c.save(); c.globalAlpha = v.o; c.translate(v.x * W, v.y * H); c.rotate(v.r * Math.PI / 180); c.scale(v.s * v.w * f, v.s * f); const b = q.borde * k / (v.s * f); trazo(c, {...q, borde: b}, k * px, m => c[m](E.formas[e.forma])); c.restore(); }
  }
  function subtitulos(c, s, gs, t, W, H, px) {
    const g = gs.find(g => t >= g.a && t < g.b); if (!g) return;
    const k = Math.min(W, H) / 1080, tam = (TAMSUB[s.estilo] || 92) * s.tamano, est = s.estilo;
    let j = 0; g.ws.forEach((x, i) => { if (t >= x.a) j = i; });
    let ps = est === 'una' ? [{...g.ws[j], t: g.ws[j].t}] : g.ws, z = 1;
    if (est === 'una') { z = entre([[0, .7], [.08, 1.1], [.14, 1]], t - g.ws[j].a); j = 0; }
    c.save(); c.translate(W / 2, s.y * H); c.scale(k * z, k * z); c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
    const f = i => est === 'salto' && i === j ? 1.16 : 1; c.font = fuente(tam);
    const esp = c.measureText(' ').width, an = ps.map((x, i) => c.measureText(x.t).width * f(i)), alto = Math.max(...ps.map((_, i) => f(i))) * tam, total = an.reduce((a, b) => a + b, 0) + esp * (ps.length - 1), base = -alto / 2 + E.asc * alto;
    if (est === 'caja') { c.fillStyle = '#101010'; c.fillRect(-total / 2 - 16, -tam / 2 - 16, total + 32, tam + 32); }
    for (const paso of ['stroke', 'fill']) {
      let x = -total / 2;
      ps.forEach((p, i) => {
        const viva = est !== 'frase' && (est === 'karaoke' ? i <= j : i === j), nada = est === 'acumula' && i > j; c.font = fuente(tam * f(i));
        if (!nada) {
          if (paso === 'stroke') { if (est !== 'caja') { const neon = est === 'neon' && viva; c.save(); if (neon) c.filter = `blur(${4.4 * k * px}px)`; c.strokeStyle = neon ? s.color : '#000'; c.lineWidth = (est === 'frase' ? 4.5 : neon ? 9 : 6) * 2; c.strokeText(p.t, x, base); c.restore(); } }
          else { c.fillStyle = viva ? s.color : '#fff'; c.fillText(p.t, x, base); }
        }
        x += an[i] + esp;
      });
    }
    c.restore();
  }
  const chico = document.createElement('canvas');
  function clip(c, k, fuenteV, d, t, sale, plan, W, H) {
    const vw = fuenteV?.videoWidth || fuenteV?.naturalWidth, vh = fuenteV?.videoHeight || fuenteV?.naturalHeight; c.fillStyle = '#000'; c.fillRect(0, 0, W, H); if (!vw) return;
    const [z, fx, fy] = camara(k, d, t, sale), entero = plan.encaje === 'entero', b = entero ? Math.min(W, H * vw / vh) : Math.max(W, H * vw / vh), w = b * z, h = b * vh / vw * z;
    c.save(); if (k.filtro) c.filter = `url(#f-${k.filtro})`;
    if (entero) { chico.width = W / 24 | 0; chico.height = H / 24 | 0; const q = chico.getContext('2d'), m = Math.max(chico.width / vw, chico.height / vh); q.filter = 'blur(2px)'; q.drawImage(fuenteV, (chico.width - vw * m) / 2, (chico.height - vh * m) / 2, vw * m, vh * m); c.imageSmoothingQuality = 'high'; c.drawImage(chico, 0, 0, W, H); c.fillStyle = '#0000001f'; c.fillRect(0, 0, W, H); }
    c.drawImage(fuenteV, (W - w) * (w > W ? fx : .5), (H - h) * (h > H ? fy : .5), w, h); c.restore();
    const m = Math.min(SEMI, d / 2), luz = {negro: '#000', destello: '#fff'};
    for (const [que, q] of [[k.transicion, 1 - t / m], [sale, 1 - (d - t) / m]]) if (luz[que] && q > 0) { c.globalAlpha = q; c.fillStyle = luz[que]; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
  }
  function encima(c, e, v, f, tomas, W, H) {
    const vw = f?.videoWidth || f?.naturalWidth, vh = f?.videoHeight || f?.naturalHeight; if (!vw) return;
    const [w, h] = medida(c, e, tomas, W, H); c.save(); c.globalAlpha = v.o; c.translate(v.x * W, v.y * H); c.rotate(v.r * Math.PI / 180); c.scale(v.s * v.w, v.s);
    if (e.lleno) { const m = Math.max(W / vw, H / vh), a = W / m, b = H / m; c.drawImage(f, (vw - a) / 2, (vh - b) / 2, a, b, -W / 2, -H / 2, W, H); } else c.drawImage(f, -w / 2, -h / 2, w, h);
    c.restore();
  }
  return {cargar, valores, medida, clip, encima, texto, forma, subtitulos, MEDIDAS, get E() { return E; }};
})();
