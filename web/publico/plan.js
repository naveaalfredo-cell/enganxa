'use strict';
// El plan de una edición: qué trozos, textos y elementos lleva. Son las mismas cuentas que analizador/edicion.py.
// Solo deja pasar lo que el editor sabe hacer, venga de la IA o de la línea de tiempo.
const Plan = (() => {
  const FPS = 30, MAX_FINAL = 300, MAX_CLIPS = 1500, MAX_ELEMENTOS = 120, MAX_CLAVES = 24, FORMATOS = {'9:16': 1, '4:5': 1, '1:1': 1, '16:9': 1}, ALTURAS = {arriba: .2, centro: .52, abajo: .74};
  const SUBS = {palabra: [15, 3], salto: [15, 3], una: [15, 1], acumula: [22, 5], karaoke: [26, 6], neon: [15, 3], caja: [22, 4], frase: [34, 7]};
  let E = null;
  const esObj = x => !!x && typeof x === 'object' && !Array.isArray(x), red = (x, n) => Math.round((x + Number.EPSILON) * 10 ** n) / 10 ** n;
  const num = (x, a, b, si) => { if (typeof x !== 'number' && (typeof x !== 'string' || !x.trim())) return si; x = +x; return x === x ? Math.min(Math.max(x, a), b) : si; };
  const txt = (x, largo, saltos) => String(x || '').replace(saltos ? /[{}\\\x00-\x09\x0b-\x1f]/g : /[{}\\\x00-\x1f]/g, ' ').replace(/\n{2,}/g, '\n').trim().slice(0, largo);
  const color = (x, si) => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x.toUpperCase() : si, de = (x, t, si = '') => typeof x === 'string' && (Array.isArray(t) ? t.includes(x) : Object.hasOwn(t, x)) ? x : si;
  function ide(x, usados, letra) { x = typeof x === 'string' && /^[a-z0-9]{1,24}$/.test(x) && !usados.has(x) ? x : ''; for (let k = usados.size + 1; !x || usados.has(x); k++) x = letra + k; usados.add(x); return x; }

  function clip(c, t) {
    const a = num(c.desde, 0, t.duracion, 0), b = num(c.hasta, 0, t.duracion, t.duracion); if (b - a < .03) return null;
    const v = Math.max(.25, Math.min(num(c.velocidad, .25, 4, 1), (b - a) / .1)); // nunca más corto que 3 cuadros
    return {id: '', toma: String(c.toma), desde: red(a, 3), hasta: red(b, 3), velocidad: red(v, 3), volumen: red(num(c.volumen, 0, 2, 1), 2), zoom: red(num(c.zoom, 1, 3, 1), 3), foco_x: red(num(c.foco_x, 0, 1, .5), 3), foco_y: red(num(c.foco_y, 0, 1, .4), 3),
      movimiento: c.acercar === true ? 'acercar' : de(c.movimiento, E.movimientos), filtro: de(c.filtro, E.filtros), transicion: de(c.transicion, E.transiciones), sin_sonido: c.sin_sonido === true, quitar_pausas: c.quitar_pausas !== false, exacto: c.exacto === true};
  }
  function elemento(x, tomas, c) {
    const tipo = de(x.tipo, ['texto', 'forma', 'toma', 'sonido']), t = Object.hasOwn(tomas, String(x.toma)) ? tomas[x.toma] : null, desde = () => red(num(x.desde, 0, Math.max(0, t.duracion - .2), 0), 3); if (!tipo) return null;
    const e = {id: '', tipo, clip: c.id, segundo: red(num(x.segundo, c.desde, c.hasta, c.desde), 3), segundos: red(num(x.segundos, .2, MAX_FINAL, 2), 3)};
    if ((tipo === 'toma' || tipo === 'sonido') && t && t.tipo !== 'foto') e.segundos = red(Math.min(e.segundos, Math.max(.2, t.duracion - desde())), 3);
    if (tipo === 'sonido') return !t || t.tipo === 'foto' ? null : {...e, toma: String(x.toma), desde: desde(), volumen: red(num(x.volumen, 0, 2, .8), 2)};
    const lugar = (d, s) => ({x: red(num(d.x, -.5, 1.5, s.x), 4), y: red(num(d.y, -.5, 1.5, s.y), 4), escala: red(num(d.escala, .05, 6, s.escala), 4), giro: red(num(d.giro, -1080, 1080, s.giro), 2)});
    Object.assign(e, lugar(x, {x: .5, y: .5, escala: tipo === 'toma' ? .5 : 1, giro: 0}), {opacidad: red(num(x.opacidad, .05, 1, 1), 2), entrada: de(x.entrada, E.entradas), salida: de(x.salida, E.entradas), bucle: de(x.bucle, E.bucles)}); if (e.salida === 'escribir') e.salida = 'fundido';
    const ks = new Map((Array.isArray(x.claves) ? x.claves : []).slice(0, MAX_CLAVES).filter(esObj).map(k => [red(num(k.t, 0, e.segundos, 0), 2), k])); e.claves = [...ks.keys()].sort((a, b) => a - b).map(t => ({t, ...lugar(ks.get(t), e)}));
    if (tipo === 'toma') return !t || t.tipo === 'audio' ? null : {...e, toma: String(x.toma), desde: desde(), lleno: x.lleno === true};
    Object.assign(e, {color: color(x.color, tipo === 'texto' ? '#FFFFFF' : '#D4FF3A'), fondo: color(x.fondo, '#2B2BFF')});
    if (tipo === 'forma') return de(x.forma, E.formas) ? {...e, forma: x.forma, brillo: x.brillo === true} : null;
    const texto = txt(x.texto, 160, true); return texto ? {...e, texto, estilo: de(x.estilo, E.textos, 'borde')} : null;
  }
  function revisar(p, tomas, actual) {
    p = {...actual, ...(esObj(p) ? p : {})}; for (const k of ['clips', 'elementos']) if (p[k] === 'igual' && actual) p[k] = actual[k];
    const lista = k => Array.isArray(p[k]) ? p[k].filter(esObj) : [], dic = k => esObj(p[k]) ? p[k] : {}, tiene = i => Object.hasOwn(tomas, String(i)) ? tomas[i] : null, clips = [], elementos = []; let usados = new Set();
    for (const c of lista('clips').slice(0, MAX_CLIPS)) { const t = tiene(c.toma), x = t && t.tipo !== 'audio' && clip(c, t); if (x) { x.id = ide(c.id, usados, 'c'); clips.push(x); } }
    if (!clips.length) throw new Error('No quedó ningún trozo de tus tomas en la edición. Dímelo de otra forma.');
    const por = new Map(clips.map(c => [c.id, c])); usados = new Set();
    for (const x of lista('elementos').slice(0, MAX_ELEMENTOS)) { const c = por.get(String(x.clip)), e = c && elemento(x, tomas, c); if (e) { e.id = ide(x.id, usados, 'e'); elementos.push(e); } }
    const s = dic('subtitulos'), m = dic('musica'), mt = tiene(m.toma);
    return {formato: de(p.formato, FORMATOS, '9:16'), encaje: p.encaje === 'entero' ? 'entero' : 'llenar', clips, pausas: p.pausas ? red(num(p.pausas, .15, 2, 0), 2) : 0, zoom_alterno: p.zoom_alterno === true, limpiar_voz: p.limpiar_voz === true,
      subtitulos: de(s.estilo, SUBS) ? {estilo: s.estilo, y: red(num(s.y, .05, .95, ALTURAS[de(s.posicion, ALTURAS, 'abajo')]), 3), color: color(s.color, '#D4FF3A'), mayusculas: s.mayusculas === true, tamano: red(num(s.tamano, .5, 2, 1), 2)} : null,
      correcciones: Object.fromEntries(Object.entries(dic('correcciones')).slice(0, 120).map(([a, b]) => [txt(a, 80), txt(b, 40)]).filter(([a, b]) => a && b && a !== '__proto__')), elementos,
      musica: mt && mt.tipo !== 'foto' ? {toma: String(m.toma), volumen: red(num(m.volumen, 0, 1, .15), 2), desde: red(num(m.desde, 0, Math.max(0, mt.duracion - .5), 0), 2)} : null};
  }
  // La IA no ve el resultado: si un texto suyo cae sobre los subtítulos, se sube un poco.
  function separar(p) { const s = p.subtitulos; if (s) for (const e of p.elementos) if (e.tipo === 'texto' && !e.claves.length && Math.abs(e.y - s.y) < .1) e.y = red(s.y > .3 ? s.y - .15 : s.y + .15, 3); return p; }
  // Los clips ya ajustados a las palabras y sin pausas, con su lugar en el video final.
  function trozos(p, tomas) {
    const sal = []; let fuera = 0;
    for (const c of p.clips) {
      const t = tomas[c.toma], ws = t.palabras || [], suena = ws.length ? ws : t.habla || [], v = c.velocidad; let a = c.desde, b = c.hasta;
      if (!c.exacto) for (const w of ws) { if (w.a < a && a < w.b) a = a - w.a < w.b - a ? w.a : w.b; if (w.a < b && b < w.b) b = w.b - b < b - w.a ? w.b : w.a; } // no partir una palabra
      const dentro = suena.filter(w => w.a >= a - .02 && w.b <= b + .02); let partes = [[a, b]];
      if (p.pausas && c.quitar_pausas && dentro.length) {
        partes = [[Math.max(a, dentro[0].a - .1), 0]];
        for (let i = 1; i < dentro.length; i++) { const w = dentro[i - 1], x = dentro[i]; if (x.a - w.b > p.pausas) { const medio = (w.b + x.a) / 2; partes.at(-1)[1] = Math.min(w.b + .12, medio); partes.push([Math.max(x.a - .08, medio), 0]); } }
        partes.at(-1)[1] = Math.min(b, dentro.at(-1).b + .2);
      }
      partes.forEach(([x, y], k) => {
        let n = Math.round((Math.min(y, t.duracion) - x) / v * FPS); if (n < 3 && !c.exacto) return; n = Math.max(3, n);
        sal.push({...c, a: x, b: x + n / FPS * v, cuadros: n, en: fuera / FPS, zoom: c.zoom * (p.zoom_alterno && sal.length % 2 ? 1.12 : 1), transicion: k ? '' : c.transicion}); fuera += n;
      });
    }
    if (!sal.length || fuera / FPS < .5) throw new Error('La edición quedaría vacía. Dime qué parte quieres conservar.');
    if (fuera / FPS > MAX_FINAL) throw new Error('La edición pasaría de 5 minutos. Déjala más corta.');
    return sal;
  }
  // Un clip por cada trozo real: es lo que se ve y se toca en la línea de tiempo.
  function aplanar(p, tomas) {
    const ts = trozos(p, tomas), usados = new Set(), origen = new Map(), clips = []; if (ts.length > MAX_CLIPS) throw new Error(`Salen más de ${MAX_CLIPS} cortes. Pide que quite solo las pausas más largas.`);
    for (const t of ts) { const i = ide(t.id, usados, 'c'), {a, b, cuadros, en, ...c} = t; if (!origen.has(t.id)) origen.set(t.id, []); origen.get(t.id).push([t, i]); clips.push({...c, id: i, desde: red(a, 3), hasta: red(Math.min(b, tomas[t.toma].duracion), 3), zoom: red(Math.min(t.zoom, 3), 3), exacto: true}); }
    const elementos = [];
    for (const e of p.elementos) {
      const l = origen.get(e.clip); if (!l) continue; let x = l.find(([t]) => t.a <= e.segundo && e.segundo < t.b); x = x ? [x[1], e.segundo] : (x = l.find(([t]) => t.a > e.segundo)) ? [x[1], x[0].a] : [l.at(-1)[1], l.at(-1)[0].b - .05];
      elementos.push({...e, clip: x[0], segundo: red(x[1], 3)});
    }
    return {...p, clips, elementos, pausas: 0, zoom_alterno: false};
  }
  const dura = ts => ts.at(-1).en + ts.at(-1).cuadros / FPS;
  // Dónde cae cada elemento en el video final: [elemento, segundo, cuánto dura].
  function colocados(p, ts) {
    const total = dura(ts), por = new Map(ts.map(t => [t.id, t])), sal = [];
    for (const e of p.elementos) { const t = por.get(e.clip); if (!t) continue; const en = t.en + Math.min(Math.max((e.segundo - t.a) / t.velocidad, 0), t.cuadros / FPS - .05); if (total - en >= .1) sal.push([e, en, Math.min(e.segundos, total - en)]); }
    return sal;
  }
  function corregir(ws, cambios) {
    const claves = new Map(Object.entries(cambios).map(([a, b]) => [Matriz.palabras(a).join(' '), b])), largo = Math.max(0, ...[...claves.keys()].map(k => k.split(' ').length)), sal = [];
    for (let i = 0; i < ws.length;) {
      let juntas = [], mejor = null;
      for (let j = i; j < ws.length; j++) { juntas = [...juntas, ...Matriz.palabras(ws[j].t)]; if (juntas.length > largo || ws[j].clip !== ws[i].clip) break; if (juntas.length && claves.has(juntas.join(' '))) mejor = [j, claves.get(juntas.join(' '))]; }
      if (mejor) { const [j, t] = mejor, cola = ws[j].t.match(/[.,;:?!…]*$/)[0]; sal.push({...ws[i], t: cola ? t.replace(/[.,;:?!…]+$/, '') + cola : t, b: ws[j].b}); i = j + 1; } else sal.push(ws[i++]);
    }
    return sal;
  }
  // Los subtítulos agrupados: [{a, b, ws: [{t, a}]}] en segundos del video final.
  function rotulos(p, ts, tomas) {
    const s = p.subtitulos, total = dura(ts); if (!s) return []; const [largo, cuantas] = SUBS[s.estilo], ws = [], grupos = []; let hilo = 0, antes = null, g = [];
    for (const t of ts) { if (t.sin_sonido || !t.volumen) continue; for (const x of tomas[t.toma].palabras || []) { const m = (x.a + x.b) / 2; if (t.a <= m && m < t.b) { if (antes && (antes[0] !== t.toma || !(x.a - antes[1] >= -.05 && x.a - antes[1] < 1.5))) hilo++; antes = [t.toma, x.b]; ws.push({t: x.t, a: t.en + (Math.max(x.a, t.a) - t.a) / t.velocidad, b: t.en + (Math.min(x.b, t.b) - t.a) / t.velocidad, clip: hilo}); } } }
    for (const x of corregir(ws, p.correcciones)) {
      x.t = txt(s.mayusculas ? x.t.toUpperCase() : x.t, 40);
      if (g.length && (g.length >= cuantas || g.map(y => y.t).join(' ').length + x.t.length + 1 > largo || x.a - g.at(-1).b > .6 || x.clip !== g.at(-1).clip || /[.?!…]$/.test(g.at(-1).t))) { grupos.push(g); g = []; } g.push(x);
    }
    if (g.length) grupos.push(g);
    return grupos.map((g, i) => ({a: red(g[0].a, 3), b: red(Math.min(g.at(-1).b + .25, i + 1 < grupos.length ? grupos[i + 1][0].a : total, total), 3), ws: g.map(x => ({t: x.t, a: red(x.a, 3)}))}));
  }
  // Lo que se dice, con sus segundos, en líneas cortas.
  function frases(ws) { const sal = []; let l = []; ws.forEach((w, i) => { l.push(w); if (i + 1 === ws.length || /[.?!…]$/.test(w.t) || ws[i + 1].a - w.b > .5 || l.length >= 14) { sal.push(`[${l[0].a.toFixed(2)}-${l.at(-1).b.toFixed(2)}] ${l.map(x => x.t).join(' ')}`); l = []; } }); return sal.join('\n'); }
  const SOBRA = {velocidad: 1, volumen: 1, zoom: 1, foco_x: .5, foco_y: .4, movimiento: '', filtro: '', transicion: '', sin_sonido: false, quitar_pausas: true, exacto: true, giro: 0, opacidad: 1, entrada: '', salida: '', bucle: '', brillo: false, lleno: false};
  const corto = x => Object.fromEntries(Object.entries(x).filter(([k, v]) => k === 'claves' ? v.length : !Object.hasOwn(SOBRA, k) || SOBRA[k] !== v)), resumido = p => ({...p, clips: p.clips.map(corto), elementos: p.elementos.map(corto)});
  function renombrar(p, m) { p = structuredClone(p); for (const x of [...p.clips, ...p.elementos, ...(p.musica ? [p.musica] : [])]) if ('toma' in x) x.toma = m[x.toma] || ''; return p; }
  return {FPS, usar: e => { E = e; }, revisar, separar, trozos, aplanar, dura, colocados, rotulos, frases, resumido, renombrar};
})();
