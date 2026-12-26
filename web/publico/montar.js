'use strict';
// Crea el MP4 en el propio navegador: pinta cada cuadro con el mismo Lienzo de la vista previa, lo codifica y le pone el sonido.
const Montar = (() => {
  const FPS = 30, HZ = 48000, CODIGOS = ['avc1.640028', 'avc1.4d0028', 'avc1.42002a', 'avc1.42e028'];
  const conf = (codec, w, h, hardwareAcceleration) => ({codec, width: w, height: h, framerate: FPS, bitrate: 12e6, latencyMode: 'quality', avc: {format: 'avc'}, hardwareAcceleration}), AAC = {codec: 'mp4a.40.2', sampleRate: HZ, numberOfChannels: 2, bitrate: 192000};
  const vale = (C, c) => C.isConfigSupported(c).then(r => r.supported, () => false);
  async function elegir(w, h) { for (const m of ['no-preference', 'prefer-software']) for (const c of CODIGOS) { const x = conf(c, w, h, m); if (await vale(VideoEncoder, x)) return x; } return null; }
  async function falta() { const no = 'Este navegador no puede crear el MP4. Abre Enganxa en Chrome o Edge actualizado, en un ordenador, y añade allí tus tomas.'; return typeof VideoEncoder === 'undefined' || typeof AudioEncoder === 'undefined' || !await vale(AudioEncoder, AAC) || !await elegir(1080, 1920) ? no : ''; }
  const respiro = () => new Promise(ok => { const c = new MessageChannel(); c.port1.onmessage = () => ok(); c.port2.postMessage(0); });

  // ---------------------------------------------------------------- sonido
  // Cambia la velocidad sin cambiar el tono: junta ventanas de 40 ms buscando dónde encajan mejor.
  function tempo([L, R], v, n) {
    if (v === 1) return [L, R]; const V = 1920, H = 960, B = 480, l = new Float32Array(n + V), r = new Float32Array(n + V), m = L.length, at = (x, i) => i >= 0 && i < m ? x[i] : 0; let sigue = 0;
    for (let k = 0, o = 0; o < n; k++, o += H) {
      const ideal = Math.round(o * v); let mejor = ideal;
      if (k) { let alto = -Infinity; for (let d = -B; d <= B; d += 4) { let s = 0, e = 1e-6; for (let i = 0; i < H; i += 8) { const a = at(L, ideal + d + i) + at(R, ideal + d + i); s += a * (at(L, sigue + i) + at(R, sigue + i)); e += a * a; } s /= Math.sqrt(e); if (s > alto) { alto = s; mejor = ideal + d; } } }
      for (let i = 0; i < V; i++) { const g = !k && i < H ? 1 : .5 - .5 * Math.cos(2 * Math.PI * i / V); l[o + i] += g * at(L, mejor + i); r[o + i] += g * at(R, mejor + i); } sigue = mejor + H;
    }
    return [l.subarray(0, n), r.subarray(0, n)];
  }
  function filtro(x, [b0, b1, b2, a1, a2], y = x) { let p = 0, q = 0; for (let i = 0; i < x.length; i++) { const v = x[i], s = b0 * v + p; p = b1 * v - a1 * s + q; q = b2 * v - a2 * s; y[i] = s; } return y; }
  function sobre([L, R], paso) { const n = Math.ceil(L.length / paso), e = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; const f = Math.min(L.length, (i + 1) * paso); for (let j = i * paso; j < f; j++) s += L[j] * L[j] + R[j] * R[j]; e[i] = Math.sqrt(s / 2 / paso); } return e; }
  const ganar = (cs, g, paso) => { for (const x of cs) for (let i = 0; i < x.length; i++) { const k = i / paso, a = k | 0, b = Math.min(a + 1, g.length - 1); x[i] *= g[a] + (g[b] - g[a]) * (k - a); } };
  function limpiar(cs) { // quita el retumbo y baja el ruido de fondo entre frases
    const w = 2 * Math.PI * 80 / HZ, a = Math.sin(w) / Math.SQRT2, c = Math.cos(w), d = 1 + a; for (const x of cs) filtro(x, [(1 + c) / 2 / d, -(1 + c) / d, (1 + c) / 2 / d, -2 * c / d, (1 - a) / d]);
    const P = 480, e = sobre(cs, P), o = [...e].filter(x => x > 1e-5).sort((x, y) => x - y), ruido = o[o.length * .1 | 0] || 0, g = new Float32Array(e.length); let z = 1; for (let i = 0; i < e.length; i++) { const cerca = Math.max(e[i], e[i + 1] || 0, e[i + 2] || 0), meta = cerca > ruido * 3 ? 1 : .25; z += (meta - z) * (meta > z ? .6 : .08); g[i] = z; } ganar(cs, g, P);
  }
  function sonoridad(cs) { // LUFS con las dos puertas de la norma
    const B = 4800, n = Math.floor(cs[0].length / B), e = new Float64Array(n); for (const x of cs) { const y = filtro(filtro(x, [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, .73248077421585], new Float32Array(x.length)), [1, -2, 1, -1.99004745483398, .99007225036621]); for (let i = 0; i < n; i++) for (let j = i * B; j < (i + 1) * B; j++) e[i] += y[j] * y[j] / B; }
    const bs = []; for (let i = 0; i + 4 <= n; i++) bs.push((e[i] + e[i + 1] + e[i + 2] + e[i + 3]) / 4); const L = x => -.691 + 10 * Math.log10(x), media = l => l.reduce((a, b) => a + b, 0) / l.length; let l = bs.filter(x => L(x) > -70); if (!l.length) return null; const corte = L(media(l)) - 10; l = l.filter(x => L(x) > corte); return L(media(l));
  }
  function nivelar(cs) {
    const s = sonoridad(cs); if (s === null) return; const g = Math.min(12, 10 ** ((-14 - s) / 20)), tope = .82, P = 48, n = Math.ceil(cs[0].length / P), hay = new Float32Array(n).fill(1);
    for (const x of cs) for (let i = 0; i < x.length; i++) { x[i] *= g; const a = Math.abs(x[i]); if (a > tope && tope / a < hay[i / P | 0]) hay[i / P | 0] = tope / a; }
    const k = new Float32Array(n + 1); let z = 1; for (let i = 0; i <= n; i++) { let m = 1; for (let j = Math.max(0, i - 1); j <= Math.min(n - 1, i + 5); j++) if (hay[j] < m) m = hay[j]; z = Math.min(m, z + .012); k[i] = z; } ganar(cs, k, P);
  }
  async function mezclar({plan, ts, zs, leer, dice, senal}, total) {
    const N = Math.round(total * HZ), nada = () => [new Float32Array(N), new Float32Array(N)], voz = nada(), otros = nada(), usos = new Map(), usa = (t, x) => { if (ts[t]?.sonido) usos.set(t, [...(usos.get(t) || []), x]); };
    for (const z of zs) if (!z.sin_sonido && z.volumen) usa(z.toma, {q: 'clip', z}); for (const [e, en, d] of Plan.colocados(plan, zs)) if (e.tipo === 'sonido') usa(e.toma, {q: 'sonido', e, en, d}); if (plan.musica) usa(plan.musica.toma, {q: 'musica'});
    let musica = null;
    for (const [t, l] of usos) {
      dice(`Preparando el sonido de ${ts[t].nombre}`); const b = await new OfflineAudioContext(2, 1, HZ).decodeAudioData(await (await leer(t)).arrayBuffer()), A = b.getChannelData(0), B = b.numberOfChannels > 1 ? b.getChannelData(1) : A;
      for (const x of l) {
        if (senal.aborted) throw new DOMException('', 'AbortError'); await respiro();
        if (x.q === 'musica') { const m = plan.musica, a = Math.round(m.desde * HZ), M = musica = nada(); for (let i = 0; i < N; i++) { const j = (a + i) % A.length, g = m.volumen * Math.min(1, (N - i) / (1.2 * HZ)); M[0][i] = A[j] * g; M[1][i] = B[j] * g; } continue; }
        const clip = x.q === 'clip', v = clip ? x.z.velocidad : 1, n = Math.round((clip ? x.z.cuadros / FPS : x.d) * HZ), a = Math.round((clip ? x.z.a : x.e.desde) * HZ), en = Math.round((clip ? x.z.en : x.en) * HZ), vol = clip ? x.z.volumen : x.e.volumen, sube = clip ? .012 * HZ : 1, baja = (clip ? .015 : .04) * HZ, fin = Math.min(A.length, a + Math.ceil(n * v) + (v === 1 ? 0 : 2400)); if (fin <= a) continue;
        const [l, r] = tempo([A.subarray(a, fin), B.subarray(a, fin)], v, n), h = Math.min(n, l.length, N - en), D = clip ? voz : otros; for (let i = 0; i < h; i++) { const g = vol * Math.min(1, (i + 1) / sube, (h - i) / baja); D[0][en + i] += l[i] * g; D[1][en + i] += r[i] * g; }
      }
    }
    dice('Mezclando el sonido'); await respiro(); if (plan.limpiar_voz) limpiar(voz);
    if (musica) { const P = 480, e = sobre(voz, P), g = new Float32Array(e.length); let z = 0; for (let i = 0; i < e.length; i++) { const x = e[i] * Math.SQRT2; z += (x - z) * (x > z ? .28 : .028); g[i] = z > .05 ? (z / .05) ** -.75 : 1; } ganar(musica, g, P); }
    for (const D of [otros, musica]) if (D) for (const c of [0, 1]) for (let i = 0; i < N; i++) voz[c][i] += D[c][i];
    await respiro(); nivelar(voz); return voz;
  }
  const paquete = n => { const t = n + 7; return Uint8Array.from([255, 241, 76, 128 | t >> 11, t >> 3 & 255, (t & 7) << 5 | 31, 252]); };
  // Cada sistema añade un retardo distinto al codificar: se mide con un chasquido para que la voz no se separe de los labios.
  let adelanto = null;
  async function medirRetraso() {
    if (adelanto !== null) return adelanto; const x = new Float32Array(HZ); for (let i = 0; i < 200; i++) x[9600 + i] = .9 * Math.sin(i / 3);
    try { const ms = (await comprimir([x, x], new AbortController().signal)).muestras, y = (await new OfflineAudioContext(2, 1, HZ).decodeAudioData(await new Blob(ms.flatMap(m => [paquete(m.length), m])).arrayBuffer())).getChannelData(0), k = y.findIndex(v => Math.abs(v) > .5) - 9602; adelanto = k > 0 && k < 5000 ? k : 0; } catch { adelanto = 0; }
    return adelanto;
  }
  async function comprimir([L, R], senal) {
    const muestras = []; let asc = null, mal = null; const e = new AudioEncoder({output: (c, m) => { const d = m?.decoderConfig?.description; if (d) asc = bytes(d); const x = new Uint8Array(c.byteLength); c.copyTo(x); muestras.push(x); }, error: x => mal = x}); e.configure(AAC);
    try {
      for (let i = 0; i < L.length; i += HZ) { if (mal) throw mal; if (senal.aborted) throw new DOMException('', 'AbortError'); const n = Math.min(HZ, L.length - i), d = new Float32Array(n * 2); d.set(L.subarray(i, i + n)); d.set(R.subarray(i, i + n), n); const a = new AudioData({format: 'f32-planar', sampleRate: HZ, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / HZ * 1e6), data: d}); e.encode(a); a.close(); while (e.encodeQueueSize > 8 && !mal) await new Promise(ok => setTimeout(ok, 5)); }
      await e.flush(); if (mal) throw mal; senal.throwIfAborted(); return {hz: HZ, asc: asc || new Uint8Array([0x11, 0x90]), muestras};
    } finally { if (e.state !== 'closed') e.close(); }
  }
  const bytes = d => d.buffer ? new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength)) : new Uint8Array(d.slice(0));
  const codificarSonido = async (cs, senal) => ({adelanto: await medirRetraso(), ...await comprimir(cs, senal)});

  // ---------------------------------------------------------------- imagen
  async function hacer(o) {
    const {plan, ts, zs, rotulos, url, dice, senal, buscarCuadro, abrirVideo, cerrarVideo} = o, [W, H] = Lienzo.MEDIDAS[plan.formato], total = Plan.dura(zs), N = Math.round(total * FPS), sonido = await codificarSonido(await mezclar(o, total), senal);
    const lienzo = document.createElement('canvas'); lienzo.width = W; lienzo.height = H; const ctx = lienzo.getContext('2d', {alpha: false}), els = Plan.colocados(plan, zs).filter(x => x[0].tipo !== 'sonido'), abiertos = new Map(), muestras = [], bloques = []; let avcC = null, espacio = null, mal = null, junta = [];
    const enc = new VideoEncoder({error: x => mal = x, output: (c, m) => { const d = m?.decoderConfig; if (d?.description) { avcC = bytes(d.description); espacio = d.colorSpace; } const x = new Uint8Array(c.byteLength); c.copyTo(x); muestras.push({tam: x.length, clave: c.type === 'key', ts: c.timestamp}); junta.push(x); if (junta.length === FPS) { bloques.push(new Blob(junta)); junta = []; } }}); enc.configure(await elegir(W, H));
    const abrir = (k, t) => { if (!abiertos.has(k)) abiertos.set(k, {p: url(t).then(async u => { if (ts[t].tipo !== 'foto') return abrirVideo(u); const i = new Image(); i.src = u; await i.decode(); return i; })}); return abiertos.get(k).p; }, cerrar = k => { const x = abiertos.get(k); abiertos.delete(k); x?.p.then(v => v.load && v.pause && cerrarVideo(v), () => {}); };
    // Qué imágenes hacen falta en un cuadro, ya colocadas en su segundo.
    const pieza = f => { let i = 0; while (i + 1 < zs.length && f >= Math.round(zs[i + 1].en * FPS)) i++; return i; };
    async function preparar(f) {
      const t = f / FPS, i = pieza(f), z = zs[i], dt = t - z.en, v = await abrir('c' + z.toma, z.toma), capas = [];
      if (ts[z.toma].tipo !== 'foto') await buscarCuadro(v, Math.min(z.a + dt * z.velocidad + .008, z.b - .01, ts[z.toma].duracion - .01));
      for (const [e, en, d] of els) { const q = t - en, dentro = q >= 0 && q < d; if (e.tipo === 'toma') { if (dentro) { const x = await abrir('e' + e.id, e.toma); if (ts[e.toma].tipo !== 'foto') await buscarCuadro(x, Math.min(e.desde + q + .008, ts[e.toma].duracion - .01)); capas.push({e, d, q, x}); } else if (q >= d && abiertos.has('e' + e.id)) cerrar('e' + e.id); } else if (dentro) capas.push({e, d, q}); }
      return {t, i, z, dt, v, capas};
    }
    try {
      let sig = preparar(0), visto = 0; sig.catch(() => {});
      for (let f = 0; f < N; f++) {
        if (senal.aborted) throw new DOMException('', 'AbortError'); if (mal) throw mal; const {t, i, z, dt, v, capas} = await sig;
        Lienzo.clip(ctx, z, v, z.cuadros / FPS, dt, zs[i + 1]?.transicion || '', plan, W, H);
        for (const {e, d, q, x} of capas) if (x) Lienzo.encima(ctx, e, Lienzo.valores(e, d, q), x, ts, W, H);
        if (plan.subtitulos) Lienzo.subtitulos(ctx, plan.subtitulos, rotulos, t, W, H, 1);
        for (const {e, d, q, x} of capas) if (!x) { const u = Lienzo.valores(e, d, q); e.tipo === 'texto' ? Lienzo.texto(ctx, e, d, q, u, W, H, 1) : Lienzo.forma(ctx, e, u, W, H, 1); }
        const c = new VideoFrame(lienzo, {timestamp: Math.round(f * 1e6 / FPS), duration: Math.round(1e6 / FPS), alpha: 'discard'}); enc.encode(c, {keyFrame: f % 60 === 0}); c.close();
        if (f + 1 < N) { sig = preparar(f + 1); sig.catch(() => {}); } while (enc.encodeQueueSize > 6 && !mal) await new Promise(ok => { const q = setTimeout(ok, 50); enc.addEventListener('dequeue', () => { clearTimeout(q); ok(); }, {once: true}); });
        const pc = Math.floor((f + 1) / N * 100); if (pc !== visto) { visto = pc; dice(`Creando el video: ${pc} %. No cierres esta página`); }
      }
      await enc.flush(); if (mal) throw mal; senal.throwIfAborted(); if (junta.length) bloques.push(new Blob(junta)); if (!avcC || muestras.length !== N) throw new Error('El navegador no terminó de crear el video. Inténtalo de nuevo.');
      const P = {bt709: 1, bt470bg: 5, smpte170m: 6}, T = {bt709: 1, smpte170m: 6, 'iec61966-2-1': 13}, M = {rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6};
      return Mp4.montar({ancho: W, alto: H, fps: FPS, avcC, color: [P[espacio?.primaries] ?? 1, T[espacio?.transfer] ?? 1, M[espacio?.matrix] ?? 1, !!espacio?.fullRange], muestras, bloques, por: FPS}, sonido, total);
    } finally { if (enc.state !== 'closed') enc.close(); [...abiertos.keys()].forEach(cerrar); }
  }
  return {falta, hacer, _: {tempo, sonoridad, nivelar}};
})();
