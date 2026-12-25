'use strict';
const Editar = (() => {
  let ed = sessionStorage.ed || '', proy = {id: ed}, sucio = false, datos = null, ref = null, borrador = '', pestana = 'videos', firma = '', vez = null, est = null, subiendo = 0, cola = Promise.resolve(), progreso = '';
  // Lo que se está editando
  let V = null, P = null, sel = null, lado = 'chat', t = 0, suena = false, px = 60, atras = [], adelante = [], previo = null, reloj = 0, enviando = null, cambiado = false, falloG = '';
  const ejemplos = ['Quita silencios y errores, con subtítulos grandes', 'Un reel de 30 segundos que empiece por lo más fuerte', 'Hazlo como el video de referencia'];
  const FPS = 30, visible = () => !!$('#pedir-ed') || !!$('.estudio'), estudio = () => !!$('.estudio');
  const ico = d => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const I = {chat: '<path d="M4 5h16v11H9l-5 4z"/>', medios: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9l5 3-5 3z"/>', texto: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>', elementos: '<path d="M12 3l2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8z"/>', subtitulos: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 15h6M16 15h1M7 11h2M12 11h5"/>', musica: '<path d="M9 18V5l11-2v13"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="17.500" cy="16" r="2.500"/>', ajustes: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    tocar: '<path d="M7 4l13 8-13 8z"/>', pausa: '<path d="M8 5v14M16 5v14"/>', deshacer: '<path d="M8 5L4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3"/>', rehacer: '<path d="M16 5l4 4-4 4M20 9H10a6 6 0 0 0 0 12h3"/>', dividir: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.500 8L20 18M8.500 16L20 6"/>', duplicar: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>', borrar: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', punto: '<path d="M12 4l8 8-8 8-8-8z"/>', menos: '<path d="M6 12h12"/>', mas: '<path d="M6 12h12M12 6v12"/>'};
  const pendiente = () => !!ed && !!est?.pendientes.includes(ed);
  const exportando = () => pendiente() && !!datos?.pasos.filter(p => p.rol === 'persona').at(-1)?.exportar;
  const bloqueado = () => pendiente() && !exportando() && !!datos?.pasos.length && datos.pasos.at(-1).rol === 'persona';
  const dura = s => s < 60 ? `${num(s)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
  const marcaT = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
  const lim = (x, a, b) => Math.min(Math.max(x, a), b), r3 = x => Math.round(x * 1000) / 1000;

  // ------------------------------------------------ tiempo: las mismas cuentas que edicion.py
  function piezas() { let c = 0; return P ? P.clips.map(k => { const n = Math.max(3, Math.round((k.hasta - k.desde) / k.velocidad * FPS)), p = {k, en: c / FPS, d: n / FPS}; c += n; return p; }) : []; }
  const total = ps => ps.length ? ps.at(-1).en + ps.at(-1).d : 0;
  const enPieza = (ps, s) => { let i = ps.findIndex(p => s < p.en + p.d - 1e-6); return i < 0 ? ps.length - 1 : i; };
  function inicioDe(e, ps) { const p = ps.find(p => p.k.id === e.clip); if (!p) return null; return p.en + lim((e.segundo - p.k.desde) / p.k.velocidad, 0, p.d - .05); }
  function anclar(e, s, ps) { const p = ps[enPieza(ps, s)]; e.clip = p.k.id; e.segundo = r3(lim(p.k.desde + (s - p.en) * p.k.velocidad, p.k.desde, p.k.hasta)); }
  const el = () => sel?.k === 'el' ? P?.elementos.find(e => e.id === sel.id) : null, clip = () => sel?.k === 'clip' ? P?.clips.find(c => c.id === sel.id) : null;
  const nuevoId = (l, x) => { let i = l.length + 1; while (l.some(e => e.id === x + i)) i++; return x + i; };

  // ------------------------------------------------ cambios, deshacer y guardar
  function empezar() { if (bloqueado()) { avisar('La IA está cambiando la edición. Espera a que termine o pulsa Parar.', true); return false; } previo ??= JSON.stringify(P); return true; }
  function terminar(dibujar = true) {
    if (previo === null) return; const a = previo; previo = null;
    if (P.clips.length > 1500 || P.elementos.length > 120 || P.elementos.some(e => e.claves?.length > 24)) { P = JSON.parse(a); avisar('Hasta 120 elementos por edición y 24 puntos de animación en cada uno.', true); return todo(); }
    for (const c of P.clips) c.velocidad = lim(c.velocidad, .25, Math.max(.25, (c.hasta - c.desde) / .1)); // nunca menos de 3 cuadros
    for (const e of P.elementos) { const m = V.tomas[e.toma]; if (m && m.tipo !== 'foto') e.segundos = r3(Math.min(e.segundos, Math.max(.2, m.duracion - e.desde))); }
    if (a !== JSON.stringify(P)) { atras.push(a); if (atras.length > 80) atras.shift(); adelante = []; programar(); }
    if (dibujar) todo();
  }
  const hacer = f => { if (P && empezar()) { f(piezas()); terminar(); } };
  function programar() { cambiado = true; falloG = ''; clearTimeout(reloj); reloj = setTimeout(() => guardar().catch(() => {}), 450); estadoG(); }
  async function guardar() {
    clearTimeout(reloj); if (enviando) await enviando.catch(() => {}); if (!cambiado || !V) return;
    const id = ed, va = JSON.stringify(P); cambiado = false; estadoG('Guardando');
    enviando = api(`/api/ediciones/${id}/plan`, {plan: P, rev: V.rev});
    try {
      const v = await enviando; if (id !== ed) return;
      const igual = JSON.stringify(P) === va && previo === null; V = {...v, plan: null}; if (igual) P = v.plan;
      estadoG(); if (igual) todo(false); else { lineas(); dibujar(); }
    } catch (x) { if (id === ed) { cambiado = true; falloG = x.message; estadoG(); avisar(x.message, true); } throw x; } finally { enviando = null; }
  }
  function estadoG(s) { const e = $('#guardado'); if (e) { e.textContent = falloG ? 'Sin guardar' : s || (cambiado ? 'Guardando' : P ? 'Guardado' : ''); e.classList.toggle('mal', !!falloG); } }
  function saltar(de, a) { if (!de.length || !empezar()) return; previo = null; a.push(JSON.stringify(P)); P = JSON.parse(de.pop()); if (!el() && !clip()) sel = sel?.k === 'sub' ? sel : null; programar(); todo(); }
  async function traer() {
    const id = ed, v = await api(`/api/ediciones/${id}/vista`); if (id !== ed || cambiado || previo !== null || enviando) return;
    if (P && v.plan && V && v.rev !== V.rev) { atras.push(JSON.stringify(P)); adelante = []; }
    V = {...v, plan: null}; P = v.plan; if (!el() && !clip()) sel = sel?.k === 'sub' ? sel : null; t = lim(t, 0, Math.max(0, total(piezas()) - .04));
  }

  // ------------------------------------------------ reproducción
  const piscina = [], capasV = new Map(); let lienzo = null, ctx = null, cuadro = 0, antes = 0, musica = null;
  const dir = i => `/edicion/${ed}/${i}.mp4`;
  function video(src) { const v = document.createElement('video'); v.src = src; v.preload = 'auto'; v.playsInline = true; for (const e of ['seeked', 'loadeddata']) v.addEventListener(e, () => suena || dibujar()); return v; }
  function deClip(p, uso) { // tres reproductores que se turnan: el que suena, el siguiente y el anterior
    let x = piscina.find(x => x.id === p.k.id && x.toma === p.k.toma);
    if (!x) {
      x = piscina.length < 3 ? null : piscina.reduce((a, b) => a.uso < b.uso ? a : b);
      if (!x) piscina.push(x = {v: video(dir(p.k.toma))}); else { x.v.pause(); if (x.toma !== p.k.toma) x.v.src = dir(p.k.toma); }
      Object.assign(x, {id: p.k.id, toma: p.k.toma}); x.v.currentTime = p.k.desde;
    }
    x.uso = uso; return x.v;
  }
  const lleva = (v, s, hol) => { if (v.readyState && !v.seeking && Math.abs(v.currentTime - s) > hol) v.currentTime = s; };
  function deCapa(e) {
    let x = capasV.get(e.id); if (x && x.toma !== e.toma) { x.v.pause?.(); capasV.delete(e.id); x = null; }
    if (!x) { const m = V.tomas[e.toma]; let v; if (m?.png) { v = new Image(); v.onload = () => suena || dibujar(); v.src = `/edicion/${ed}/${e.toma}.png`; } else v = video(dir(e.toma)); x = {v, toma: e.toma}; capasV.set(e.id, x); }
    return x.v;
  }
  function callar() { piscina.forEach(x => x.v.pause()); capasV.forEach(x => x.v.pause?.()); musica?.pause(); }
  function soltar() { callar(); suena = false; piscina.forEach(x => { x.v.removeAttribute('src'); x.v.load(); }); piscina.length = 0; capasV.clear(); if (musica) musica.removeAttribute('src'); musica = null; }
  function dibujar() {
    if (!lienzo?.isConnected || !P || !Lienzo.E) return;
    const W = lienzo.width, H = lienzo.height, ps = piezas(), i = enPieza(ps, t), p = ps[i]; if (!p) return;
    cuadro++; const dt = t - p.en, v = deClip(p, cuadro), s = Math.min(p.k.desde + dt * p.k.velocidad + .008, p.k.hasta - .01);
    if (ps[i + 1] && p.d - dt < 2.5) deClip(ps[i + 1], cuadro - .5);
    v.playbackRate = p.k.velocidad; v.volume = Math.min(1, p.k.volumen); v.muted = p.k.sin_sonido;
    piscina.forEach(x => x.v !== v && !x.v.paused && x.v.pause());
    if (suena) { lleva(v, s, .16 * Math.max(1, p.k.velocidad)); if (v.paused) v.play().catch(() => {}); } else { v.pause(); lleva(v, s, .012); }
    if (v.readyState >= 2) Lienzo.clip(ctx, p.k, v, p.d, dt, ps[i + 1]?.k.transicion || '', P, W, H);
    const fin = total(ps), vivos = [];
    for (const e of P.elementos) {
      const en = inicioDe(e, ps); if (en === null) continue; const d = Math.min(e.segundos, fin - en), q = t - en, dentro = q >= 0 && q < d && d >= .1;
      if (e.tipo === 'toma' || e.tipo === 'sonido') {
        if (q > -1.5 && q < d + .3) {
          const f = deCapa(e); if (f.play) { const foto = V.tomas[e.toma].tipo === 'foto', z = foto ? 0 : e.desde + Math.max(0, q); f.muted = e.tipo === 'toma'; f.volume = Math.min(1, e.volumen ?? 1); if (suena && dentro && !foto) { lleva(f, z, .18); if (f.paused) f.play().catch(() => {}); } else { f.pause(); lleva(f, z, .012); } }
          if (dentro && e.tipo === 'toma') Lienzo.encima(ctx, e, Lienzo.valores(e, d, q), f, V.tomas, W, H);
        } else if (capasV.has(e.id)) { capasV.get(e.id).v.pause?.(); capasV.delete(e.id); }
      } else if (dentro) vivos.push([e, d, q]);
    }
    if (P.subtitulos) Lienzo.subtitulos(ctx, P.subtitulos, V.rotulos, t, W, H, 1);
    for (const [e, d, q] of vivos) { const u = Lienzo.valores(e, d, q); e.tipo === 'texto' ? Lienzo.texto(ctx, e, d, q, u, W, H, 1) : Lienzo.forma(ctx, e, u, W, H, 1); }
    const m = P.musica; if (m) { if (!musica || musica.dataset.t !== m.toma) { musica?.pause(); musica = new Audio(dir(m.toma)); musica.loop = true; musica.dataset.t = m.toma; } musica.volume = m.volumen; if (suena) { const du = V.tomas[m.toma].duracion; lleva(musica, m.desde + t < du ? m.desde + t : (m.desde + t) % du, .4); if (musica.paused) musica.play().catch(() => {}); } else musica.pause(); } else if (musica) { musica.pause(); musica = null; }
    cabeza(); caja();
    return v;
  }
  function paso(ahora) {
    if (!suena) return; if (!lienzo?.isConnected) return parar();
    const v = dibujar(), fin = total(piezas()); if (v && v.readyState >= 3 && !v.seeking) t += Math.min(.1, (ahora - antes) / 1000); antes = ahora;
    if (t >= fin) { t = 0; return parar(); } requestAnimationFrame(paso);
  }
  function parar() { suena = false; callar(); boton(); dibujar(); }
  function tocar() { if (!P) return; if (suena) return parar(); suena = true; antes = performance.now(); boton(); requestAnimationFrame(paso); }
  const boton = () => { const b = $('#tocar'); if (b) { b.innerHTML = ico(suena ? I.pausa : I.tocar); b.setAttribute('aria-label', suena ? 'Pausar' : 'Reproducir'); } };
  function ir(s, seguirlo) { t = lim(s, 0, Math.max(0, total(piezas()) - .03)); dibujar(); if (seguirlo) alCabezal(); }
  function medir() {
    const e = $('.escena'); if (!e || !lienzo || !P) return; const [w, h] = Lienzo.MEDIDAS[P.formato], m = Math.min((e.clientWidth - 24) / w, (e.clientHeight - 24) / h), q = $('#marco');
    if (m <= 0) return; q.style.width = `${w * m}px`; q.style.height = `${h * m}px`; const c = Math.min(1, Math.max(.34, m * Math.min(2, devicePixelRatio))), W = Math.round(w * c / 2) * 2, H = Math.round(h * c / 2) * 2;
    if (lienzo.width !== W || lienzo.height !== H) { lienzo.width = W; lienzo.height = H; } dibujar();
  }

  // ------------------------------------------------ mover, escalar y girar sobre la imagen
  function estado(e) { const ps = piezas(), en = inicioDe(e, ps); if (en === null) return null; const d = Math.min(e.segundos, total(ps) - en), q = t - en; return q >= 0 && q < d ? {en, d, q, v: Lienzo.valores({...e, bucle: '', entrada: '', salida: ''}, d, q)} : null; }
  function caja() {
    const b = $('#asa'); if (!b) return; const e = el(), s = e && e.tipo !== 'sonido' && !suena ? estado(e) : null; b.hidden = !s; if (!s) return;
    const q = $('#marco'), f = q.clientWidth / lienzo.width, [w, h] = Lienzo.medida(ctx, e, V.tomas, lienzo.width, lienzo.height);
    b.style.width = `${Math.max(22, w * f * s.v.s)}px`; b.style.height = `${Math.max(22, h * f * s.v.s)}px`; b.style.left = `${s.v.x * 100}%`; b.style.top = `${s.v.y * 100}%`; b.style.transform = `translate(-50%,-50%) rotate(${s.v.r}deg)`;
  }
  function poner(e, c) { // con puntos de animación, el cambio va al punto de este instante
    if (!e.claves.length) return Object.assign(e, c); const s = estado(e); if (!s) return; const k = Math.round(s.q * 100) / 100; let p = e.claves.find(x => Math.abs(x.t - k) < .06);
    if (!p) { p = {t: k, x: s.v.x, y: s.v.y, escala: s.v.s, giro: s.v.r}; e.claves.push(p); e.claves.sort((a, b) => a.t - b.t); } Object.assign(p, c);
  }
  function tocado(x, y) {
    const W = lienzo.width, H = lienzo.height, l = P.elementos.filter(e => e.tipo !== 'sonido'), orden = [...l.filter(e => e.tipo === 'toma'), ...l.filter(e => e.tipo !== 'toma')].reverse();
    for (const e of orden) { const s = estado(e); if (!s) continue; const [w, h] = Lienzo.medida(ctx, e, V.tomas, W, H), a = -s.v.r * Math.PI / 180, dx = x * W - s.v.x * W, dy = y * H - s.v.y * H, X = dx * Math.cos(a) - dy * Math.sin(a), Y = dx * Math.sin(a) + dy * Math.cos(a); if (Math.abs(X) < Math.max(w * s.v.s / 2, 14) && Math.abs(Y) < Math.max(h * s.v.s / 2, 14)) return {k: 'el', id: e.id}; }
    if (P.subtitulos && Math.abs(y - P.subtitulos.y) < .045 && V.rotulos.some(g => t >= g.a && t < g.b)) return {k: 'sub'};
    return {k: 'clip', id: piezas()[enPieza(piezas(), t)].k.id};
  }
  function arrastrar(ev, mueve, fin) {
    const m = e => { e.preventDefault(); mueve(e); }, f = () => { removeEventListener('pointermove', m); removeEventListener('pointerup', f); removeEventListener('pointercancel', f); fin?.(); };
    addEventListener('pointermove', m, {passive: false}); addEventListener('pointerup', f); addEventListener('pointercancel', f);
  }
  function enEscena(ev) {
    if (!P || ev.button) return; const m = $('#marco'), R = m.getBoundingClientRect(), pos = e => [(e.clientX - R.left) / R.width, (e.clientY - R.top) / R.height], [x0, y0] = pos(ev), asa = ev.target.closest('[data-asa]')?.dataset.asa;
    ev.preventDefault(); document.activeElement?.blur(); if (suena) parar();
    if (!asa) { const n = tocado(x0, y0); if (n.k !== sel?.k || n.id !== sel?.id) elegir(n, true); }
    if (sel?.k === 'sub') { const y = P.subtitulos.y; if (!empezar()) return; return arrastrar(ev, e => { P.subtitulos.y = r3(lim(y + pos(e)[1] - y0, .05, .95)); dibujar(); }, terminar); }
    const e = el(), c = clip(); if (c) { const f = [c.foco_x, c.foco_y]; if (!empezar()) return; return arrastrar(ev, e => { const [x, y] = pos(e); c.foco_x = r3(lim(f[0] - (x - x0), 0, 1)); c.foco_y = r3(lim(f[1] - (y - y0), 0, 1)); dibujar(); }, terminar); }
    const s = e && estado(e); if (!s || !empezar()) return; const cx = R.left + s.v.x * R.width, cy = R.top + s.v.y * R.height, d0 = Math.hypot(ev.clientX - cx, ev.clientY - cy), g = $('#guias');
    arrastrar(ev, z => {
      if (asa === 'escala') poner(e, {escala: r3(lim(s.v.s * Math.hypot(z.clientX - cx, z.clientY - cy) / Math.max(8, d0), .05, 6))});
      else if (asa === 'giro') { let a = Math.atan2(z.clientX - cx, cy - z.clientY) * 180 / Math.PI; a += Math.round((s.v.r - a) / 360) * 360; for (const q of [-360, -270, -180, -90, 0, 90, 180, 270, 360]) if (Math.abs(a - q) < 4) a = q; poner(e, {giro: Math.round(a * 10) / 10}); }
      else { const [x, y] = pos(z); let X = lim(s.v.x + x - x0, -.5, 1.5), Y = lim(s.v.y + y - y0, -.5, 1.5); const ix = Math.abs(X - .5) < .014, iy = Math.abs(Y - .5) < .009; if (ix) X = .5; if (iy) Y = .5; g.className = `${ix ? 'gx' : ''} ${iy ? 'gy' : ''}`; poner(e, {x: r3(X), y: r3(Y)}); }
      dibujar();
    }, () => { g.className = ''; terminar(); });
  }

  // ------------------------------------------------ línea de tiempo
  const minis = new Map(); let colaM = Promise.resolve();
  function mini(i) {
    if (minis.has(i)) return minis.get(i); const m = {l: []}, de = ed; minis.set(i, m); const T = V.tomas[i]; if (!T || T.tipo === 'audio') return m;
    colaM = colaM.then(async () => { // de una en una, para no frenar la vista previa
      if (de !== ed) return minis.delete(i); const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = `/edicion/${de}/${i}.mp4`; const n = T.tipo === 'foto' ? 1 : lim(Math.ceil(T.duracion / 1.5), 2, 40), esp = e => new Promise((ok, mal) => { v.addEventListener(e, ok, {once: true}); v.addEventListener('error', mal, {once: true}); setTimeout(mal, 6000); });
      try { await esp('loadeddata'); for (let k = 0; k < n; k++) { const s = T.duracion * (k + .3) / n, w = esp('seeked'); v.currentTime = s; await w; const c = document.createElement('canvas'); c.height = 60; c.width = Math.round(60 * v.videoWidth / v.videoHeight); c.getContext('2d').drawImage(v, 0, 0, c.width, 60); m.l.push([s, c]); } } catch { /* sin miniaturas */ }
      v.removeAttribute('src'); v.load(); if (de === ed) tiras();
    }); return m;
  }
  function tiras() {
    document.querySelectorAll('.pista-clips canvas').forEach(c => { const k = P?.clips.find(x => x.id === c.dataset.de); if (!k) return; const m = mini(k.toma).l, w = c.width = Math.min(6000, Math.round(c.parentElement.clientWidth)); c.height = 56; if (!m.length) return; const g = c.getContext('2d'), a = Math.max(24, 56 * m[0][1].width / m[0][1].height);
      for (let x = 0; x < w; x += a) { const s = k.desde + (x + a / 2) / w * (k.hasta - k.desde), q = m.reduce((p, z) => Math.abs(z[0] - s) < Math.abs(p[0] - s) ? z : p); g.drawImage(q[1], x, 0, a, 56); } });
  }
  const nombreEl = e => e.tipo === 'texto' ? e.texto.replace(/\n/g, ' ') : e.tipo === 'forma' ? NOMBRES[e.forma] : V.tomas[e.toma]?.nombre || '';
  const NOMBRES = {flecha: 'Flecha', circulo: 'Círculo', disco: 'Disco', subrayado: 'Subrayado', estrella: 'Estrella', destello: 'Destello', explosion: 'Explosión', corazon: 'Corazón', rayo: 'Rayo', check: 'Bien', cruz: 'Cruz', globo: 'Globo', barra: 'Barra'};
  function carriles(l, ps, fin) { const c = [], pos = new Map(); for (const [e, en] of l.map(e => [e, inicioDe(e, ps)]).filter(x => x[1] !== null).sort((a, b) => a[1] - b[1])) { let i = c.findIndex(f => f <= en + .01); if (i < 0) i = c.push(0) - 1; const d = Math.min(e.segundos, fin - en); c[i] = en + d; pos.set(e.id, [en, d, i]); } return [pos, c.length]; }
  function lineas() {
    const L = $('#linea'); if (!L || !P) return; const ps = piezas(), fin = total(ps), W = fin * px, vis = P.elementos.filter(e => e.tipo !== 'sonido'), son = P.elementos.filter(e => e.tipo === 'sonido');
    const [pv, nv] = carriles(vis, ps, fin), [pq, ns] = carriles(son, ps, fin), cada = [.5, 1, 2, 5, 10, 30, 60].find(x => x * px >= 62) || 60, marcas = [];
    for (let s = 0; s <= fin; s += cada) marcas.push(`<i style="left:${s * px}px">${s < 60 ? `${s} s` : marcaT(s).slice(0, -2)}</i>`);
    const barra = (e, [en, d, c]) => `<button type="button" class="pieza ${e.tipo}${sel?.id === e.id && sel.k === 'el' ? ' elegida' : ''}" data-el="${e.id}" style="left:${en * px}px;width:${Math.max(10, d * px)}px;top:${c * 32}px" aria-label="${esc(nombreEl(e))}"><span class="tira-i" data-borde="i"></span><span class="n">${esc(nombreEl(e))}</span>${(e.claves || []).map(k => `<b class="rombo" style="left:${k.t * px}px"></b>`).join('')}<span class="tira-d" data-borde="d"></span></button>`;
    L.style.width = `${W + 50}px`;
    L.innerHTML = `<div class="regla">${marcas.join('')}</div>${nv ? `<div class="pista" style="height:${nv * 32}px">${vis.filter(e => pv.has(e.id)).map(e => barra(e, pv.get(e.id))).join('')}</div>` : ''}
<div class="pista-clips">${ps.map((p, i) => `<div class="clip${sel?.k === 'clip' && sel.id === p.k.id ? ' elegida' : ''}" role="button" tabindex="0" data-clip="${p.k.id}" aria-label="Clip ${i + 1}, ${dec(p.d)} segundos" style="left:${p.en * px}px;width:${Math.max(6, p.d * px - 2)}px"><canvas data-de="${p.k.id}"></canvas><span class="tira-i" data-borde="i"></span><span class="n">${p.k.velocidad !== 1 ? dec(p.k.velocidad) + '× ' : ''}${p.k.sin_sonido ? 'sin sonido' : ''}</span>${p.k.transicion ? '<b class="une" title="Transición"></b>' : ''}<span class="tira-d" data-borde="d"></span></div>`).join('')}</div>
${ns ? `<div class="pista" style="height:${ns * 32}px">${son.filter(e => pq.has(e.id)).map(e => barra(e, pq.get(e.id))).join('')}</div>` : ''}${P.musica ? `<div class="pista" style="height:32px"><button type="button" class="pieza musica" data-lado="musica" style="left:0;width:${W}px"><span class="n">${esc(V.tomas[P.musica.toma]?.nombre)}</span></button></div>` : ''}<div id="cabezal"></div>`;
    tiras(); cabeza();
  }
  function cabeza() { const c = $('#cabezal'); if (c) c.style.transform = `translateX(${t * px}px)`; const r = $('#reloj'); if (r) r.textContent = `${marcaT(t)} / ${marcaT(total(piezas()))}`; if (suena) alCabezal(); }
  function alCabezal() { const z = $('.tiempo'); if (!z) return; const x = t * px; if (x < z.scrollLeft + 20 || x > z.scrollLeft + z.clientWidth - 60) z.scrollLeft = Math.max(0, x - 80); }
  function enLinea(ev) {
    const L = $('#linea'); if (!P || ev.button || !L.contains(ev.target)) return; const X = e => (e.clientX - L.getBoundingClientRect().left) / px, x0 = X(ev), borde = ev.target.closest('[data-borde]')?.dataset.borde, be = ev.target.closest('[data-el]'), bc = ev.target.closest('[data-clip]');
    if (ev.target.closest('[data-lado]')) return;
    document.activeElement?.blur();
    if (!be && !bc) { if (suena) parar(); ir(x0); return arrastrar(ev, e => ir(X(e))); }
    ev.preventDefault(); const cual = be ? {k: 'el', id: be.dataset.el} : {k: 'clip', id: bc.dataset.clip};
    const tactil = ev.pointerType === 'touch', ya = sel?.k === cual.k && sel.id === cual.id; elegir(cual); if (tactil && !ya) return; // en el móvil, el primer toque solo elige
    if (suena) parar(); if (!empezar()) return; let movio = false; const ps = piezas(), umbral = e => movio ||= Math.abs(X(e) - x0) * px > 4;
    if (be) {
      const e = el(), en = inicioDe(e, ps), d = e.segundos, fin = total(ps), cortes = [0, t, ...ps.map(p => p.en), fin], iman = s => { const c = cortes.reduce((a, b) => Math.abs(b - s) < Math.abs(a - s) ? b : a); return Math.abs(c - s) * px < 7 ? c : s; };
      return arrastrar(ev, z => { if (!umbral(z)) return; const dx = X(z) - x0; if (borde === 'd') e.segundos = r3(lim(iman(en + d + dx) - en, .2, 600)); else if (borde === 'i') { const s = lim(iman(en + dx), 0, en + d - .2); anclar(e, s, ps); e.segundos = r3(en + d - s); if ('desde' in e && !V.tomas[e.toma].png && V.tomas[e.toma].tipo !== 'foto') e.desde = r3(Math.max(0, JSON.parse(previo).elementos.find(q => q.id === e.id).desde + s - en)); } else anclar(e, lim(iman(en + dx), 0, fin - .1), ps); lineas(); dibujar(); }, () => { terminar(); if (!movio && (t < en || t >= en + d)) ir(en + Math.min(.6, d / 2)); });
    }
    const c = clip(), i = P.clips.indexOf(c), o = {...c}, T = V.tomas[c.toma];
    if (borde) return arrastrar(ev, z => { if (!umbral(z)) return; const dx = (X(z) - x0) * c.velocidad, min = .15 * c.velocidad; if (borde === 'd') c.hasta = r3(lim(o.hasta + dx, o.desde + min, T.duracion)); else c.desde = r3(lim(o.desde + dx, 0, o.hasta - min)); lineas(); const p = piezas()[i]; ir(borde === 'd' ? p.en + p.d - .04 : p.en); }, terminar);
    const elC = bc.dataset.clip; let destino = i;
    arrastrar(ev, z => { if (!umbral(z)) return; const n = L.querySelector(`[data-clip="${elC}"]`); n.classList.add('vuela'); n.style.transform = `translateX(${(X(z) - x0) * px}px)`; destino = ps.filter((p, k) => k !== i && X(z) > p.en + p.d / 2).length; L.querySelectorAll('.clip').forEach(q => q.classList.remove('hueco-i')); L.querySelectorAll('.clip:not(.vuela)')[destino]?.classList.add('hueco-i'); }, () => {
      if (!movio) { previo = null; return ir(lim(x0, ps[i].en, ps[i].en + ps[i].d - .03)); } P.clips.splice(destino, 0, P.clips.splice(i, 1)[0]); terminar();
    });
  }
  const ajustarPx = () => { const z = $('.tiempo'), f = total(piezas()); if (z && f) px = lim((z.clientWidth - 60) / f, 6, 200); };

  // ------------------------------------------------ órdenes
  const orden = {
    dividir: () => hacer(ps => { const i = enPieza(ps, t), p = ps[i], s = r3(p.k.desde + (t - p.en) * p.k.velocidad), e = el(); if (e) { const en = inicioDe(e, ps); if (t > en + .15 && t < en + e.segundos - .15) { const q = structuredClone(e), d = t - en; q.id = nuevoId(P.elementos, 'e'); q.segundos = r3(e.segundos - d); q.entrada = ''; anclar(q, t, ps); if ('desde' in q && V.tomas[q.toma].tipo !== 'foto') q.desde = r3(q.desde + d); q.claves = q.claves ? q.claves.filter(k => k.t >= d).map(k => ({...k, t: r3(k.t - d)})) : undefined; e.segundos = r3(d); if (e.claves) e.claves = e.claves.filter(k => k.t <= d); if ('salida' in e) e.salida = ''; P.elementos.splice(P.elementos.indexOf(e) + 1, 0, q); return; } }
      if (t - p.en < .12 || p.en + p.d - t < .12) return; const n = {...p.k, id: nuevoId(P.clips, 'c'), desde: s, transicion: ''}; p.k.hasta = s; P.clips.splice(i + 1, 0, n); P.elementos.forEach(e => { if (e.clip === p.k.id && e.segundo >= s) e.clip = n.id; }); sel = {k: 'clip', id: n.id}; }),
    borrar: () => hacer(() => { if (el()) P.elementos = P.elementos.filter(e => e.id !== sel.id); else if (clip()) { if (P.clips.length < 2) return avisar('Es el único clip. Añade otro antes de quitarlo.', true); P.elementos = P.elementos.filter(e => e.clip !== sel.id); P.clips = P.clips.filter(c => c.id !== sel.id); } else if (sel?.k === 'sub') P.subtitulos = null; sel = null; t = lim(t, 0, total(piezas()) - .04); }),
    duplicar: () => hacer(ps => { const e = el(), c = clip(); if (e) { const q = structuredClone(e); q.id = nuevoId(P.elementos, 'e'); if ('x' in q) { q.x = lim(q.x + .05, 0, 1); q.y = lim(q.y + .04, 0, 1); } else anclar(q, Math.min(inicioDe(e, ps) + e.segundos, total(ps) - .2), ps); P.elementos.push(q); sel = {k: 'el', id: q.id}; } else if (c) { const q = {...c, id: nuevoId(P.clips, 'c'), transicion: ''}; P.clips.splice(P.clips.indexOf(c) + 1, 0, q); sel = {k: 'clip', id: q.id}; } }),
    deshacer: () => saltar(atras, adelante), rehacer: () => saltar(adelante, atras), tocar,
    menos: () => { px = lim(px / 1.5, 4, 300); lineas(); alCabezal(); }, mas: () => { px = lim(px * 1.5, 4, 300); lineas(); alCabezal(); }, ajustar: () => { ajustarPx(); lineas(); },
    punto: () => { const e = el(), s = e && 'claves' in e && estado(e); if (!s) return avisar('Elige un texto, una forma o una toma y pon el cabezal encima.', true); hacer(() => { const k = Math.round(s.q * 100) / 100, i = e.claves.findIndex(x => Math.abs(x.t - k) < .06); if (i >= 0) e.claves.splice(i, 1); else { e.claves.push({t: k, x: r3(s.v.x), y: r3(s.v.y), escala: r3(s.v.s), giro: r3(s.v.r)}); e.claves.sort((a, b) => a.t - b.t); } }); },
    pausas: () => hacer(() => { P.pausas = .35; P.clips.forEach(c => { c.exacto = false; c.quitar_pausas = true; }); }),
    zooms: () => hacer(() => { P.clips.forEach((c, i) => c.zoom = i % 2 ? 1.12 : 1); }),
    lleno: () => hacer(() => { const e = el(); e.lleno = !e.lleno; Object.assign(e, e.lleno ? {x: .5, y: .5, escala: 1, giro: 0, claves: []} : {escala: .5}); }),
    delante: () => hacer(() => { const e = el(); P.elementos = [...P.elementos.filter(x => x !== e), e]; }), detras: () => hacer(() => { const e = el(); P.elementos = [e, ...P.elementos.filter(x => x !== e)]; }),
    sinpuntos: () => hacer(() => { el().claves = []; }), 'sin-subs': () => hacer(() => { P.subtitulos = null; }), 'sin-musica': () => hacer(() => { P.musica = null; }),
    exportar: async () => { await guardar(); await api(`/api/ediciones/${ed}/exportar`, {}); est = (await api('/api/estado')).editor; lado = 'chat'; await refrescar(true); mirar(); }
  };
  const base = () => ({x: .5, y: .5, escala: 1, giro: 0, opacidad: 1, entrada: 'pop', salida: 'fundido', bucle: '', claves: [], color: '#FFFFFF', fondo: '#2B2BFF'});
  function meter(e, ps) { const f = total(ps); e.id = nuevoId(P.elementos, 'e'); anclar(e, Math.min(t, f - .2), ps); e.segundos = r3(Math.min(e.segundos, Math.max(.4, f - Math.min(t, f - .2)))); P.elementos.push(e); sel = {k: 'el', id: e.id}; lado = 'ajustes'; }
  const anadirTexto = estilo => hacer(ps => meter({...base(), tipo: 'texto', texto: 'Tu texto', estilo, segundos: 3, y: .25, color: estilo === 'neon' || estilo === '3d' ? '#D4FF3A' : '#FFFFFF', entrada: {neon: 'fundido', '3d': 'voltear'}[estilo] || 'pop'}, ps));
  const anadirForma = forma => hacer(ps => meter({...base(), tipo: 'forma', forma, brillo: false, segundos: 2, y: .4, color: forma === 'corazon' || forma === 'cruz' ? '#FF3355' : '#D4FF3A'}, ps));
  function usarToma(i, como) {
    const T = V.tomas[i]; hacer(ps => {
      if (como === 'clip') { const c = {id: nuevoId(P.clips, 'c'), toma: i, desde: 0, hasta: T.tipo === 'foto' ? Math.min(3, T.duracion) : T.duracion, velocidad: 1, volumen: 1, zoom: 1, foco_x: .5, foco_y: .4, movimiento: T.tipo === 'foto' ? 'acercar' : '', filtro: '', transicion: '', sin_sonido: false, quitar_pausas: true, exacto: true}; P.clips.push(c); sel = {k: 'clip', id: c.id}; t = total(piezas()) - piezas().at(-1).d; }
      else if (como === 'encima') meter({...base(), tipo: 'toma', toma: i, desde: 0, lleno: false, escala: .5, segundos: Math.min(4, T.duracion)}, ps);
      else if (como === 'musica') { P.musica = {toma: i, volumen: .15, desde: 0}; lado = 'musica'; }
      else meter({tipo: 'sonido', toma: i, desde: 0, volumen: .8, segundos: Math.min(T.duracion, 5)}, ps);
    });
  }
  function elegir(n, desdeEscena) { sel = n; if (n?.k === 'sub') lado = 'subtitulos'; else if (n && (n.k === 'el' || lado !== 'chat')) lado = 'ajustes'; panel(); document.querySelectorAll('#linea .elegida').forEach(x => x.classList.remove('elegida')); $(`#linea [data-${n?.k}="${n?.id}"]`)?.classList.add('elegida'); dibujar(); }

  // ------------------------------------------------ panel lateral
  const barraR = (n, p, v, a, b, paso, ver) => `<label class="ctl"><span>${n}<output>${ver(v)}</output></span><input type="range" data-p="${p}" min="${a}" max="${b}" step="${paso}" value="${v}"></label>`;
  const pc = x => `${Math.round(x * 100)} %`, op = (n, p, v, o, vacio) => `<label class="ctl"><span>${n}</span><select data-p="${p}">${vacio ? `<option value="">${vacio}</option>` : ''}${Object.entries(o).map(([k, q]) => `<option value="${k}"${k === v ? ' selected' : ''}>${q}</option>`).join('')}</select></label>`;
  const colorC = (n, p, v) => `<div class="ctl"><span>${n}</span><div class="colores">${['#FFFFFF', '#0B0B0D', '#D4FF3A', '#2B2BFF', '#FF3355', '#FFC933'].map(c => `<button type="button" data-color="${c}" data-en="${p}" aria-label="${n} ${c}" aria-pressed="${c === v}" style="--c:${c}"></button>`).join('')}<input type="color" data-p="${p}" value="${v}" aria-label="${n}, otro"></div></div>`;
  const FILTROS = {vivo: 'Vivo', calido: 'Cálido', frio: 'Frío', cine: 'Cine', suave: 'Suave', byn: 'Blanco y negro', retro: 'Retro'};
  const bot = (o, x, c = '') => `<button type="button" class="${c}" data-o="${o}">${x}</button>`, vacioT = '<p class="sub">Todavía no hay edición. Pídesela a la IA en el chat o empieza a mano.</p><button type="button" class="si" data-o2="empezar">Editar a mano</button>';
  function ajustes() {
    const e = el(), c = clip(), E = Lienzo.E;
    if (c) return `<h2>Clip</h2>${barraR('Velocidad', 'velocidad', c.velocidad, .25, 4, .05, x => dec(+x) + '×')}${barraR('Volumen', 'volumen', c.volumen, 0, 2, .05, pc)}<label class="marca"><input type="checkbox" data-p="sin_sonido"${c.sin_sonido ? ' checked' : ''}> Sin sonido</label>${barraR('Zoom', 'zoom', c.zoom, 1, 3, .01, pc)}<p class="sub">Arrastra la imagen para encuadrarla.</p>${op('Movimiento', 'movimiento', c.movimiento, E.movimientos, 'Quieto')}${op('Filtro', 'filtro', c.filtro, FILTROS, 'Sin filtro')}${P.clips.indexOf(c) ? op('Transición con el clip anterior', 'transicion', c.transicion, E.transiciones, 'Corte directo') : ''}`;
    if (e) return `<h2>${{texto: 'Texto', forma: 'Elemento', toma: 'Toma encima', sonido: 'Sonido'}[e.tipo]}</h2>${e.tipo === 'texto' ? `<textarea data-p="texto" rows="2" maxlength="160" aria-label="Texto">${esc(e.texto)}</textarea>${op('Estilo', 'estilo', e.estilo, E.textos)}` : ''}${e.tipo === 'sonido' ? barraR('Volumen', 'volumen', e.volumen, 0, 2, .05, pc) : ''}${['toma', 'sonido'].includes(e.tipo) && V.tomas[e.toma]?.tipo !== 'foto' ? barraR('Empieza en', 'desde', e.desde, 0, Math.max(.1, V.tomas[e.toma].duracion - .2), .1, x => dec(+x) + ' s') : ''}${e.tipo === 'sonido' ? '' : `${e.tipo !== 'toma' ? colorC('Color', 'color', e.color) : ''}${e.estilo === 'caja' ? colorC('Fondo', 'fondo', e.fondo) : ''}${e.tipo === 'forma' ? `<label class="marca"><input type="checkbox" data-p="brillo"${e.brillo ? ' checked' : ''}> Resplandor</label>` : ''}${e.tipo === 'toma' ? bot('lleno', e.lleno ? 'Hacerla ventana' : 'Que tape todo el cuadro') : ''}
${op('Entrada', 'entrada', e.entrada, e.tipo === 'texto' ? E.entradas : Object.fromEntries(Object.entries(E.entradas).filter(x => x[0] !== 'escribir')), 'De golpe')}${op('Salida', 'salida', e.salida, Object.fromEntries(Object.entries(E.entradas).filter(x => x[0] !== 'escribir')), 'De golpe')}${op('Mientras está', 'bucle', e.bucle, E.bucles, 'Quieto')}
${barraR('Tamaño', 'escala', e.escala, .1, 4, .01, pc)}${barraR('Giro', 'giro', e.giro, -180, 180, 1, x => Math.round(x) + '°')}${barraR('Opacidad', 'opacidad', e.opacidad, .05, 1, .05, pc)}
<div class="ctl"><span>Animar entre puntos</span><p class="sub">Fija un punto, mueve el cabezal, cambia el elemento de sitio o tamaño y se animará entre los dos.</p><div class="acc">${bot('punto', 'Fijar o quitar punto aquí')}${e.claves.length ? bot('sinpuntos', `Quitar los ${e.claves.length}`) : ''}</div></div><div class="acc">${bot('delante', 'Traer delante')}${bot('detras', 'Llevar detrás')}</div>`}`;
    return `<h2>Ajustes del video</h2>${op('Formato', 'formato', P.formato, {'9:16': 'Vertical 9:16', '4:5': 'Publicación 4:5', '1:1': 'Cuadrado 1:1', '16:9': 'Horizontal 16:9'})}${op('Si la toma no cabe', 'encaje', P.encaje, {llenar: 'Recortarla para llenar', entero: 'Entera, con fondo desenfocado'})}<label class="marca"><input type="checkbox" data-p="limpiar_voz"${P.limpiar_voz ? ' checked' : ''}> Limpiar el ruido de la voz al exportar</label><div class="ctl"><span>De un toque, sin gastar IA</span><div class="acc">${bot('pausas', 'Quitar silencios')}${bot('zooms', 'Alternar zoom en los cortes')}</div></div><p class="sub">Toca un clip o un elemento para cambiarlo.</p>`;
  }
  const muestra = {borde: '-webkit-text-stroke:5px #000;paint-order:stroke fill', limpio: 'text-shadow:0 2px 8px #000', caja: 'background:#2B2BFF;padding:2px 10px', neon: 'text-shadow:0 0 4px #D4FF3A,0 0 14px #D4FF3A,0 0 26px #D4FF3A', '3d': 'color:#D4FF3A;text-shadow:1px 1px 0 #5f7219,2px 2px 0 #5f7219,3px 3px 0 #5f7219,4px 4px 0 #5f7219'};
  const vistasP = {
    chat: () => `<div id="hilo-ed">${hilo()}</div><div id="marcha">${marcha()}</div>${formulario(false)}`,
    medios: () => `<h2>Medios</h2><label class="boton mas-tomas">Añadir videos, fotos o audio<input type="file" data-tomas multiple accept="video/*,image/*,audio/*"></label><div id="tomas-ed">${tomas()}</div>`,
    texto: () => `<h2>Texto</h2><p class="sub">Aparece donde está el cabezal.</p><div class="muestras">${Object.entries(Lienzo.E.textos).map(([k, n]) => `<button type="button" data-texto="${k}"><span style="${muestra[k]}">Aa</span>${n}</button>`).join('')}</div>`,
    elementos: () => `<h2>Elementos</h2><p class="sub">Aparece donde está el cabezal. Con «Medios» puedes poner encima tus fotos y videos.</p><div class="muestras formas">${Object.entries(Lienzo.E.dibujos).map(([k, d]) => `<button type="button" data-forma="${k}" aria-label="${NOMBRES[k]}" title="${NOMBRES[k]}"><svg viewBox="-110 -110 220 220" aria-hidden="true"><path d="${d}"/></svg></button>`).join('')}</div>`,
    subtitulos: () => { const s = P.subtitulos; if (!Object.values(V.tomas).some(x => x.voz)) return '<h2>Subtítulos</h2><p class="sub">En estas tomas no se reconoció ninguna voz.</p>'; return `<h2>Subtítulos</h2><div class="muestras">${Object.entries(Lienzo.E.subtitulos).map(([k, n]) => `<button type="button" data-subs="${k}" aria-pressed="${s?.estilo === k}"><span class="s-${k}">hola <b>tú</b></span>${n}</button>`).join('')}</div>${s ? `${colorC('Color de la palabra', 'sub.color', s.color)}${barraR('Tamaño', 'sub.tamano', s.tamano, .5, 2, .05, pc)}${barraR('Altura', 'sub.y', s.y, .05, .95, .01, pc)}<label class="marca"><input type="checkbox" data-p="sub.mayusculas"${s.mayusculas ? ' checked' : ''}> En mayúsculas</label>
<form id="corregir-ed"><label>Está mal escrito<input name="a" maxlength="80" required></label><label>Lo correcto<input name="b" maxlength="40" required></label><button>Corregir</button></form>${Object.entries(P.correcciones).map(([a, b]) => `<div class="toma"><span>${esc(a)} → ${esc(b)}</span><button type="button" data-sin-corr="${esc(a)}" aria-label="Quitar corrección">×</button></div>`).join('')}${bot('sin-subs', 'Quitar subtítulos', 'no')}` : ''}`; },
    musica: () => { const m = P.musica, l = Object.entries(V.tomas).filter(([, x]) => x.tipo !== 'foto'); return `<h2>Música</h2>${m ? `<p>${esc(V.tomas[m.toma]?.nombre)}</p>${barraR('Volumen', 'mus.volumen', m.volumen, 0, 1, .01, pc)}${barraR('Empieza en', 'mus.desde', m.desde, 0, Math.max(.1, V.tomas[m.toma].duracion - 1), .5, x => dec(+x) + ' s')}<p class="sub">Al exportar baja sola cuando hablas.</p>${bot('sin-musica', 'Quitar música', 'no')}` : ''}<label class="boton mas-tomas">Subir música o un efecto<input type="file" data-tomas multiple accept="audio/*,video/*"></label>${l.filter(([, x]) => x.tipo === 'audio').map(([i, x]) => `<div class="medio"><span>${esc(x.nombre)}</span><div class="acc"><button type="button" data-usa="${i}" data-como="musica">De fondo</button><button type="button" data-usa="${i}" data-como="sonido">En el cabezal</button></div></div>`).join('') || '<p class="sub">Usa música que tengas permiso para publicar.</p>'}`; }, ajustes
  };
  function panel() {
    const p = $('#lado-ed'); if (!p) return; const f = p.querySelector('#pedir-ed textarea'); if (f) borrador = f.value;
    document.querySelectorAll('[data-lado][role=tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.lado === lado));
    const y = p.dataset.v === lado ? p.scrollTop : 0; p.dataset.v = lado; p.className = 'v-' + lado; p.innerHTML = lado === 'chat' || lado === 'medios' || P ? vistasP[lado]() : vacioT;
    if (lado === 'chat') { const h = $('#hilo-ed'), b = () => h.scrollTop = h.scrollHeight; b(); setTimeout(b, 500); } else p.scrollTop = y;
  }
  function todo(conPanel = true) { if (!estudio()) return; if (conPanel && lado !== 'chat') panel(); lineas(); medir(); botones(); }
  function botones() { const q = (o, x) => document.querySelectorAll(`[data-o="${o}"]`).forEach(b => b.disabled = x); q('deshacer', !atras.length); q('rehacer', !adelante.length); q('exportar', !P || pendiente()); for (const o of ['dividir', 'tocar', 'mas', 'menos', 'ajustar']) q(o, !P); for (const o of ['borrar', 'duplicar']) q(o, !el() && !clip()); $('.estudio')?.classList.toggle('ocupado', bloqueado()); }

  // ------------------------------------------------ chat y tomas
  const tomas = () => (datos?.tomas || []).map(x => { const lista = estudio() && x.estado === 'lista' && P; return `<div class="toma${x.estado === 'fallo' ? ' fallo-t' : ''}"><span title="${esc(x.nombre)}">${esc(x.nombre)}${x.estado === 'fallo' ? ': ' + esc(x.error) : x.estado === 'lista' ? `, ${x.tipo === 'foto' ? 'foto' : dura(x.duracion)}` : ', preparando'}</span><button type="button" data-quitar-toma="${x.id}" aria-label="Quitar ${esc(x.nombre)}">×</button>${lista ? `<div class="acc">${x.tipo !== 'audio' ? `<button type="button" data-usa="${x.id}" data-como="clip">Al final</button><button type="button" data-usa="${x.id}" data-como="encima">Encima</button>` : `<button type="button" data-usa="${x.id}" data-como="musica">Música</button>`}${x.tipo !== 'foto' ? `<button type="button" data-usa="${x.id}" data-como="sonido">Solo sonido</button>` : ''}</div>` : ''}</div>`; }).join('') + (progreso ? `<div class="toma"><span style="padding:8px 10px 8px 0">${esc(progreso)}</span></div>` : '');
  function hilo() {
    const ps = datos?.pasos || [], ult = ps.filter(p => p.video).at(-1)?.id;
    return ps.map(p => p.rol === 'persona' ? `<article class="m persona"><p>${esc(p.texto)}${p.ref ? '\n(Con referencia)' : ''}</p></article>`
      : p.rol === 'error' ? `<article class="m"><p class="mal">${esc(p.texto)}</p></article>`
      : `<article class="m enganxa"><p>${esc(p.texto)}</p>${p.video ? `<div class="vers"><video controls playsinline preload="metadata" poster="/edicion/${ed}/${p.video}.jpg" src="/edicion/${ed}/${p.video}.mp4"></video></div>` : ''}<div class="acc">${p.video ? `<button class="${p.id === ult ? 'si' : ''}" data-ed-cal="${p.id}">Programar</button><a class="boton" href="/api/ediciones/${ed}/${p.id}/bajar" download>Descargar, ${dura(p.duracion)}</a><button data-ed-cut="${p.id}">Abrir en Cutframe</button>` : ''}${p.version ? `<button data-ed-volver="${p.id}">Volver a esta versión</button>` : ''}</div></article>`).join('') || '<p class="sub">Pide la edición con tus palabras o empieza a mano. Todo lo que cambie la IA lo verás aquí al lado y podrás retocarlo.</p>';
  }
  const marcha = () => pendiente() && datos?.pasos.length && datos.pasos.at(-1).rol === 'persona' ? `<p class="paso" role="status">${esc(est.ed === ed && est.paso || 'En cola')}… <button type="button" data-ed-parar>Parar</button></p>` : '';
  const refTxt = () => ref ? `<div class="toma"><span>Referencia: ${esc(ref.nombre)}</span><button type="button" data-sin-ref aria-label="Quitar referencia">×</button></div>` : '';
  const formulario = v => `<form id="pedir-ed">${v ? `<div class="soltar"><button type="button" data-ed-ref>${ref?.foto ? `<img src="${ref.foto}" alt="">` : ico('<path d="M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 6 6l1-1"/>')}<span>Referencia</span></button><label>${ico('<path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4"/>')}<span>Suelta tus tomas aquí</span><span class="sub">Videos, fotos o música, hasta 2 GB cada uno</span><input type="file" data-tomas multiple accept="video/*,image/*,audio/*"></label></div><div class="tomas" id="tomas-ed">${tomas()}</div>` : ''}
<div id="ref-ed">${refTxt()}</div><div class="enlace-ref" id="enlace-ref" hidden><input type="url" aria-label="Enlace de TikTok de referencia" placeholder="Pega un enlace de TikTok"><button type="button" data-poner-ref>Usar</button></div>
<textarea name="texto" rows="2" maxlength="4000" aria-label="Qué quieres hacer" placeholder="${v ? 'Una edición rápida de 30 segundos, con subtítulos grandes' : 'Más corto, otro inicio, una flecha cuando digo…'}">${esc(borrador)}</textarea>
<div class="pie-ed">${v ? ejemplos.map(x => `<button type="button" data-ejemplo>${x}</button>`).join('') : '<button type="button" data-ed-ref>Referencia</button>'}<span class="hueco"></span>${v && datos?.tomas.length ? '<button type="button" data-o2="empezar">Editar a mano</button>' : ''}<button class="si">${v ? 'Editar' : 'Pedir'}</button></div></form>`;

  async function galeria() {
    const g = $('#galeria'); if (!g) return;
    if (pestana === 'mios') {
      const l = await api('/api/ediciones');
      g.innerHTML = l.length ? `<div class="rejilla">${l.map(p => `<div class="proy"><button class="v" data-proyecto="${p.id}"><span class="foto">${p.portada ? `<img loading="lazy" src="/edicion/${p.id}/${p.portada}.jpg" alt="">` : ''}</span><span class="t">${esc(p.nombre)}</span><small>${fecha(p.tocada)}</small></button><button class="no" data-borrar-ed="${p.id}">Borrar</button></div>`).join('')}</div>` : '<p>Tus proyectos aparecerán aquí.</p>';
    } else {
      const l = (await api('/api/videos')).filter(v => v.analisis && v.multiplicador >= 1.5).sort((a, b) => b.multiplicador - a.multiplicador).slice(0, 10);
      g.innerHTML = l.length ? `<p class="sub">Elige uno para imitar su ritmo y su estilo de textos con tus tomas.</p><div class="rejilla">${l.map(v => `<button class="v" data-usar-ref="${v.id}" data-n="@${esc(v.usuario)}"><span class="foto"><img loading="lazy" src="/media/${v.id}.jpg" alt=""><b class="${v.nivel}">${dec(v.multiplicador)}×</b></span><span class="t">${esc(v.titulo) || 'Sin texto'}</span><small>@${esc(v.usuario)}, ${dura(v.duracion || 0)}</small></button>`).join('')}</div>` : '<p>Cuando analices videos en Cuentas, los que mejor funcionaron saldrán aquí para usarlos de referencia.</p>';
    }
  }
  const vacia = () => !datos?.pasos.length && !datos?.rev && !P;
  const her = (o, i, n) => `<button type="button" data-o="${o}" aria-label="${n}" title="${n}">${ico(I[i])}</button>`;
  async function pagina() {
    if (ed) try { datos = await api('/api/ediciones/' + ed); if (!V || cambiado === false) { await Lienzo.cargar(); await traer(); } } catch (x) { if (cambiado) throw x; avisar(x.message, true); ed = ''; proy = {id: ''}; datos = null; V = P = null; delete sessionStorage.ed; }
    firma = JSON.stringify(datos); const v = vacia();
    setTimeout(() => { if (v) return galeria().catch(() => {}); montarEstudio(); });
    if (!v) return `<div class="estudio"><div class="barra-ed"><button type="button" data-ed-nuevo title="Tus proyectos">${ico('<path d="M14 6l-6 6 6 6"/>')}<span>Proyectos</span></button><h1>${esc(datos.nombre)}</h1><span id="guardado" class="sub" role="status"></span><span class="hueco"></span>${her('deshacer', 'deshacer', 'Deshacer (Ctrl+Z)')}${her('rehacer', 'rehacer', 'Rehacer (Ctrl+Mayús+Z)')}<button type="button" class="si" data-o="exportar">Exportar</button></div>
<div class="escena"><div id="marco"><canvas id="lienzo" role="img" aria-label="Vista previa"></canvas><div id="guias"></div><div id="asa" hidden><i data-asa="giro"></i><i data-asa="escala"></i></div></div><p id="sin-plan" class="sub" hidden></p></div>
<section class="lateral" aria-label="Herramientas"><div class="solapas" role="tablist">${[['chat', 'Chat'], ['medios', 'Medios'], ['texto', 'Texto'], ['elementos', 'Elementos'], ['subtitulos', 'Subtítulos'], ['musica', 'Música'], ['ajustes', 'Ajustes']].map(([k, n]) => `<button type="button" role="tab" data-lado="${k}" aria-selected="${k === lado}">${ico(I[k])}<span>${n}</span></button>`).join('')}</div><div id="lado-ed"></div></section>
<div class="abajo"><div class="mandos">${her('dividir', 'dividir', 'Cortar aquí (S)')}${her('duplicar', 'duplicar', 'Duplicar (Ctrl+D)')}${her('borrar', 'borrar', 'Borrar (Supr)')}${her('punto', 'punto', 'Fijar punto de animación (K)')}<span class="hueco"></span><button type="button" id="tocar" data-o="tocar" aria-label="Reproducir">${ico(I.tocar)}</button><span id="reloj"></span><span class="hueco"></span>${her('menos', 'menos', 'Alejar la línea de tiempo')}<button type="button" data-o="ajustar">Ajustar</button>${her('mas', 'mas', 'Acercar la línea de tiempo')}</div><div class="tiempo"><div id="linea"></div></div></div></div>`;
    return `<div class="edi vacia"><h1 class="lema">Suelta tus tomas y pide la edición</h1>${formulario(true)}<div class="pestanas"><button data-pes="videos" aria-pressed="${pestana === 'videos'}">Videos que funcionaron</button><button data-pes="mios" aria-pressed="${pestana === 'mios'}">Mis proyectos</button></div><div id="galeria"></div></div>`;
  }
  let mirador = null;
  function montarEstudio() {
    lienzo = $('#lienzo'); if (!lienzo) return; ctx = lienzo.getContext('2d'); $('#marco').addEventListener('pointerdown', enEscena); $('#linea').addEventListener('pointerdown', enLinea);
    mirador?.disconnect(); mirador = new ResizeObserver(() => { medir(); }); mirador.observe($('.escena')); panel(); ajustarPx(); sinPlan(); todo(false); estadoG();
  }
  function sinPlan() { const s = $('#sin-plan'); if (!s) return; s.hidden = !!P; $('#marco').hidden = !P; s.textContent = pendiente() ? 'La IA está preparando la edición. La verás aquí.' : 'Todavía no hay edición. Pídela en el chat.'; }
  async function refrescar(forzar) {
    if (!ed || !visible()) return;
    const antes = vacia(), d = await api('/api/ediciones/' + ed); if (d.id !== ed) return;
    datos = d; const f = JSON.stringify(d), sinP = !P;
    if (d.rev && d.rev !== V?.rev && !cambiado && !enviando && previo === null || Object.keys(V?.tomas || {}).length !== d.tomas.filter(x => x.estado === 'lista').length && !cambiado && !enviando) { await Lienzo.cargar(); await traer(); if (estudio()) { if (sinP && P) { ajustarPx(); t = 0; } todo(); } }
    if (antes !== vacia()) { borrador = $('#pedir-ed textarea')?.value || borrador; return pintar(); }
    const m = $('#marcha'); if (m) m.innerHTML = marcha(); mostrar(); if (estudio()) { sinPlan(); botones(); }
    if (forzar) panel(); if (f === firma) return; firma = f;
    const h = $('#hilo-ed'); if (!h) return; const nuevo = document.createElement('div'); nuevo.innerHTML = hilo();
    // Solo se cambia lo distinto, para no cortar un video que se está viendo.
    [...nuevo.children].forEach((x, i) => { const y = h.children[i]; if (!y) h.append(x); else if (y.outerHTML !== x.outerHTML && !y.querySelector('video')) y.replaceWith(x); else if (y.querySelector('.acc') && y.querySelector('.acc').innerHTML !== x.querySelector('.acc')?.innerHTML) y.querySelector('.acc').replaceWith(x.querySelector('.acc')); });
    setTimeout(() => h.scrollTo({top: h.scrollHeight}), 150);
  }
  const mostrar = () => { const e = $('#tomas-ed'); if (e) { const h = tomas(); if (e.dataset.h !== h) { e.innerHTML = h; e.dataset.h = h; } } };
  function subir(f, id) {
    return new Promise((ok, mal) => {
      const x = new XMLHttpRequest();
      x.open('POST', `/api/ediciones/subida?ed=${id}&nombre=${encodeURIComponent(f.name)}`); x.setRequestHeader('X-Enganxa', '1');
      x.upload.onprogress = v => { progreso = `${f.name}: ${Math.round(v.loaded / v.total * 100)} %`; mostrar(); };
      x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch {} x.status === 200 ? ok(j) : mal(new Error(j.error || 'No se pudo añadir la toma.')); };
      x.onerror = () => mal(new Error('No se pudo añadir la toma. Comprueba que Enganxa siga abierto.'));
      x.send(f);
    });
  }
  function anadir(fs) {
    const l = [...fs]; if (!l.length) return;
    const p = proy; // el lote va a este proyecto aunque se abra otro mientras sube
    subiendo++; if (estudio() && !['medios', 'musica'].includes(lado)) { lado = 'medios'; panel(); }
    cola = cola.then(async () => {
      try {
        if (!p.id) { p.id = (await api('/api/ediciones', {})).id; if (p === proy) sessionStorage.ed = ed = p.id; }
        for (const f of l) { await subir(f, p.id); progreso = ''; await refrescar(); }
        const f = $('#pedir-ed'); if (f && vacia() && p === proy && !$('[data-o2]')) { borrador = f.querySelector('textarea').value; await pintar(); }
      } catch (x) { avisar(x.message, true); } finally { progreso = ''; subiendo--; mostrar(); mirar(); }
    });
  }
  async function enviar(form) {
    if (form?.id === 'corregir-ed') { const f = new FormData(form); return hacer(() => { P.correcciones = {...P.correcciones, [f.get('a').trim()]: f.get('b').trim()}; }); }
    const e = $('#pedir-ed textarea'), b = $('#pedir-ed .si'), texto = e.value, p = proy, r = ref, n = b.textContent; b.disabled = true;
    try {
      if (subiendo) { b.textContent = 'Subiendo tomas'; await cola; }
      if (!p.id) throw new Error('Añade primero al menos una toma.');
      await guardar(); await api(`/api/ediciones/${p.id}/mensaje`, {texto, ref: r?.valor || ''});
      if (p !== proy) return mirar();
      borrador = ''; ref = null; e.value = '';
      est = (await api('/api/estado')).editor; if (estudio()) { await refrescar(true); } else await pintar(); mirar();
    } catch (x) { avisar(x.message, true); } finally { b.disabled = false; b.textContent = n; }
  }
  const ponerRef = r => { ref = r; borrador = $('#pedir-ed textarea').value; if (estudio()) return panel(); return pintar(); };
  async function abrirEd(i) {
    if (cambiado || enviando) try { await guardar(); } catch { if (!confirm('El último cambio no se pudo guardar. ¿Salir de todas formas?')) return; }
    soltar(); minis.clear(); ed = i; proy = {id: i}; datos = V = P = sel = ref = previo = null; cambiado = false; atras = []; adelante = []; t = 0; lado = 'chat'; borrador = ''; if (i) sessionStorage.ed = i; else delete sessionStorage.ed; await pintar(); scrollTo(0, 0);
  }

  async function pulsar(d, b) {
    if (d.o) { await orden[d.o]?.(); }
    else if (d.o2 === 'empezar') { if (subiendo) { avisar('Terminando de subir tus tomas'); await cola; avisar(''); } const v = await api(`/api/ediciones/${ed}/empezar`, {}); V = {...v, plan: null}; P = v.plan; lado = 'ajustes'; await pintar(); }
    else if (d.lado) { lado = d.lado; panel(); }
    else if (d.texto) anadirTexto(d.texto);
    else if (d.forma) anadirForma(d.forma);
    else if (d.usa) usarToma(d.usa, d.como);
    else if (d.subs) hacer(() => { P.subtitulos = {y: .74, color: '#D4FF3A', mayusculas: false, tamano: 1, ...P.subtitulos, estilo: d.subs}; sel = {k: 'sub'}; });
    else if (d.color) hacer(() => { asignar(d.en, d.color); });
    else if ('sinCorr' in d) hacer(() => { const c = {...P.correcciones}; delete c[d.sinCorr]; P.correcciones = c; });
    else if ('ejemplo' in d) { const e = $('#pedir-ed textarea'); e.value = b.textContent; e.focus(); }
    else if ('edRef' in d) { const e = $('#enlace-ref'); e.hidden = !e.hidden; if (!e.hidden) e.querySelector('input').focus(); }
    else if ('ponerRef' in d) { const u = $('#enlace-ref input').value.trim(); if (!/^https:\/\/[\w.]*tiktok\.com\//.test(u)) throw new Error('Pega un enlace de TikTok.'); await ponerRef({valor: u, nombre: 'enlace de TikTok'}); }
    else if (d.usarRef) { await ponerRef({valor: d.usarRef, nombre: d.n, foto: `/media/${d.usarRef}.jpg`}); scrollTo(0, 0); }
    else if ('sinRef' in d) await ponerRef(null);
    else if (d.pes) { pestana = d.pes; document.querySelectorAll('[data-pes]').forEach(x => x.setAttribute('aria-pressed', x.dataset.pes === pestana)); await galeria(); }
    else if (d.proyecto) await abrirEd(d.proyecto);
    else if ('edNuevo' in d) { pestana = 'mios'; await abrirEd(''); }
    else if (d.borrarEd) { if (confirm('¿Borrar este proyecto con sus tomas y versiones? Tus archivos originales no se tocan. No se puede deshacer.')) { await api(`/api/ediciones/${d.borrarEd}/borrar`, {}); if (ed === d.borrarEd) await abrirEd(''); else await galeria(); } }
    else if (d.quitarToma) { await guardar(); await api(`/api/ediciones/${ed}/quitar`, {toma: d.quitarToma}); await refrescar(); }
    else if ('edParar' in d) await api(`/api/ediciones/${ed}/parar`, {});
    else if (d.edVolver) { await guardar(); const a = JSON.stringify(P), v = await api(`/api/ediciones/${ed}/restaurar`, {paso: +d.edVolver}); atras.push(a); adelante = []; V = {...v, plan: null}; P = v.plan; sel = null; t = 0; todo(); }
    else if (d.edCut) { b.disabled = true; avisar('Llevando el video a Cutframe'); try { await api(`/api/ediciones/${ed}/cutframe`, {paso: +d.edCut}); avisar(''); location.hash = 'manual'; } finally { b.disabled = false; } }
    else if (d.edCal) { b.disabled = true; avisar('Preparando el video'); try { const a = await api(`/api/ediciones/${ed}/calendario`, {paso: +d.edCal}); avisar(a.aviso || '', !!a.aviso); history.pushState(null, '', '#calendario'); await pintar(); Cal.con(a); } finally { b.disabled = false; } }
    else return false;
    return true;
  }
  function asignar(p, v) {
    const [a, b] = p.split('.'); if (a === 'sub') P.subtitulos[b] = v; else if (a === 'mus') P.musica[b] = v; else if (['formato', 'encaje', 'limpiar_voz'].includes(p)) P[p] = v;
    else if (['x', 'y', 'escala', 'giro'].includes(p) && el()) poner(el(), {[p]: v}); else { const o = el() || clip(); if (o) o[p] = v; }
  }
  async function seguir(s) {
    const cambio = vez !== null && vez !== s.editor.vez || JSON.stringify(est) !== JSON.stringify(s.editor); vez = s.editor.vez; est = s.editor;
    if (cambio) sucio = true;
    if (visible() && sucio) { sucio = false; await refrescar(); }
  }
  document.addEventListener('input', e => { const p = e.target.dataset?.p; if (!p || !P || !e.target.closest('#lado-ed')) return; if (!empezar()) return panel(); const x = e.target; asignar(p, x.type === 'checkbox' ? x.checked : x.type === 'range' ? +x.value : x.type === 'color' ? x.value.toUpperCase() : x.value); const o = x.closest('.ctl')?.querySelector('output'); if (o) o.textContent = p === 'velocidad' ? dec(+x.value) + '×' : p === 'giro' ? x.value + '°' : /desde$/.test(p) ? dec(+x.value) + ' s' : pc(+x.value); if (p === 'velocidad' || p === 'texto') lineas(); if (p === 'formato') medir(); else dibujar(); });
  document.addEventListener('change', e => { if (e.target.matches('[data-tomas]')) { anadir(e.target.files); e.target.value = ''; } else if (e.target.dataset.p && P) terminar(e.target.type !== 'range' && e.target.tagName !== 'TEXTAREA'); });
  document.addEventListener('dragover', e => { if (visible() && e.dataTransfer?.types.includes('Files')) { e.preventDefault(); $('.edi,.estudio').classList.add('encima-de'); } });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) $('.edi,.estudio')?.classList.remove('encima-de'); });
  document.addEventListener('drop', e => { if (!visible() || !e.dataTransfer.files.length) return; e.preventDefault(); $('.edi,.estudio').classList.remove('encima-de'); anadir(e.dataTransfer.files); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.matches('#pedir-ed textarea')) { e.preventDefault(); return $('#pedir-ed').requestSubmit(); }
    if (!estudio() || !P || e.target.matches('textarea,select,input:not([type=range]):not([type=checkbox])') || document.querySelector('dialog[open]')) return;
    const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), o = c ? {z: e.shiftKey ? 'rehacer' : 'deshacer', y: 'rehacer', d: 'duplicar'}[k] : {s: 'dividir', delete: 'borrar', backspace: 'borrar', k: 'punto', ' ': e.target.matches('button,a,[role=button]') && !e.target.closest('#linea') ? '' : 'tocar'}[k];
    if (o) { e.preventDefault(); orden[o](); } else if (!c && (k === 'arrowleft' || k === 'arrowright') && !e.target.matches('input,[role=tab]')) { e.preventDefault(); if (suena) parar(); ir(t + (k === 'arrowleft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / FPS), true); }
    else if (k === 'enter' && e.target.dataset.clip) elegir({k: 'clip', id: e.target.dataset.clip}); else if (k === 'escape' && sel) elegir(null);
  });
  document.addEventListener('click', e => { const b = e.target.closest('#linea [data-el]'); if (b && !e.detail) elegir({k: 'el', id: b.dataset.el}); }); // con teclado
  addEventListener('beforeunload', e => { if (cambiado || enviando) { guardar().catch(() => {}); e.preventDefault(); } });
  addEventListener('hashchange', () => { if (suena) parar(); });
  return {pagina, pulsar, enviar, seguir, _: () => ({P, V, t, sel, piscina, ir, dibujar})};
})();
