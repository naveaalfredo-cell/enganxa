'use strict';
// Junta el video (H.264) y el sonido (AAC) que codifica el navegador en un MP4 listo para subir: la cabecera va delante y las pistas, alternadas.
const Mp4 = (() => {
  const n4 = x => [x >>> 24, x >>> 16 & 255, x >>> 8 & 255, x & 255], n2 = x => [x >> 8 & 255, x & 255], letras = s => [...s].map(c => c.charCodeAt(0)), ceros = n => new Array(n).fill(0);
  const plano = ps => { const l = ps.map(p => p instanceof Uint8Array ? p : Uint8Array.from(p)), s = new Uint8Array(l.reduce((a, b) => a + b.length, 0)); let i = 0; for (const p of l) { s.set(p, i); i += p.length; } return s; };
  const caja = (t, ...ps) => { const d = plano(ps); return plano([n4(d.length + 8), letras(t), d]); };
  const matriz = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].flatMap(n4);
  const tramos = l => { const s = []; for (const x of l) if (s.length && s.at(-1)[1] === x) s.at(-1)[0]++; else s.push([1, x]); return [n4(s.length), s.flatMap(q => [...n4(q[0]), ...n4(q[1])])]; };
  // video: {ancho, alto, fps, avcC, color, muestras: [{tam, clave, ts}], bloques: [Blob], por}; audio: {hz, asc, adelanto, muestras: [Uint8Array]}
  function montar(video, audio, segundos) {
    const ms = Math.round(segundos * 1000), V = video.muestras, orden = [], porA = 1024 / audio.hz; let ia = 0;
    for (let b = 0, i = 0; b < video.bloques.length; b++) {
      const n = Math.min(video.por, V.length - i); orden.push({v: 1, n, tam: V.slice(i, i + n).reduce((a, m) => a + m.tam, 0), datos: [video.bloques[b]]}); i += n;
      const hasta = b === video.bloques.length - 1 ? audio.muestras.length : Math.min(audio.muestras.length, Math.ceil(i / video.fps / porA)), l = audio.muestras.slice(ia, hasta); ia = hasta;
      if (l.length) orden.push({v: 0, n: l.length, tam: l.reduce((a, x) => a + x.length, 0), datos: l});
    }
    // Si el codificador reordena cuadros, se guarda en qué momento se enseña cada uno.
    const pts = V.map(m => Math.round(m.ts * video.fps / 1e6)), mov = Math.max(0, ...pts.map((p, i) => i - p)), ctts = pts.some((p, i) => p !== i);
    const cabecera = desde => {
      const sitios = [[], []]; let o = desde; for (const x of orden) { sitios[x.v].push(o); o += x.tam; }
      const stsc = v => { const s = []; orden.filter(x => x.v === v).forEach((x, i) => { if (!s.length || s.at(-1)[1] !== x.n) s.push([i + 1, x.n]); }); return caja('stsc', n4(0), n4(s.length), s.flatMap(([a, n]) => [...n4(a), ...n4(n), ...n4(1)])); };
      const stco = v => caja('stco', n4(0), n4(sitios[v].length), sitios[v].flatMap(n4)), dinf = caja('dinf', caja('dref', n4(0), n4(1), caja('url ', n4(1))));
      const pista = (id, v, escala, dura, media, elst, medios, stbl) => caja('trak', caja('tkhd', n4(3), n4(0), n4(0), n4(id), n4(0), n4(ms), ceros(8), n2(0), n2(v ? 0 : 1), n2(v ? 0 : 256), n2(0), matriz, n4(v ? video.ancho * 65536 : 0), n4(v ? video.alto * 65536 : 0)),
        caja('edts', caja('elst', n4(0), n4(1), n4(ms), n4(elst), n4(0x10000))), caja('mdia', caja('mdhd', n4(0), n4(0), n4(0), n4(escala), n4(dura), n2(0x55c4), n2(0)), caja('hdlr', n4(0), n4(0), letras(v ? 'vide' : 'soun'), ceros(12), letras('Enganxa'), [0]), caja('minf', medios, dinf, caja('stbl', ...stbl))));
      const c = video.color, avc1 = caja('avc1', ceros(6), n2(1), ceros(16), n2(video.ancho), n2(video.alto), n4(0x480000), n4(0x480000), n4(0), n2(1), ceros(32), n2(24), n2(0xffff), caja('avcC', video.avcC), caja('colr', letras('nclx'), n2(c[0]), n2(c[1]), n2(c[2]), [c[3] ? 128 : 0]));
      const claves = V.flatMap((m, i) => m.clave ? [i + 1] : []), asc = audio.asc, d5 = [5, asc.length, ...asc], d4 = [4, 13 + d5.length, 0x40, 0x15, 0, 0, 0, ...n4(192000), ...n4(192000), ...d5], d3 = [3, 3 + d4.length + 3, 0, 1, 0, ...d4, 6, 1, 2];
      const mp4a = caja('mp4a', ceros(6), n2(1), ceros(8), n2(2), n2(16), n4(0), n4(audio.hz * 65536), caja('esds', n4(0), d3));
      return caja('moov', caja('mvhd', n4(0), n4(0), n4(0), n4(1000), n4(ms), n4(0x10000), n2(256), ceros(10), matriz, ceros(24), n4(3)),
        pista(1, 1, video.fps * 1000, V.length * 1000, 0, mov * 1000, caja('vmhd', n4(1), ceros(8)), [caja('stsd', n4(0), n4(1), avc1), caja('stts', n4(0), n4(1), n4(V.length), n4(1000)), ...(ctts ? [caja('ctts', n4(0), ...tramos(pts.map((p, i) => (p - i + mov) * 1000)))] : []), caja('stss', n4(0), n4(claves.length), claves.flatMap(n4)), stsc(1), caja('stsz', n4(0), n4(0), n4(V.length), V.flatMap(m => n4(m.tam))), stco(1)]),
        pista(2, 0, audio.hz, audio.muestras.length * 1024, 0, audio.adelanto, caja('smhd', n4(0), ceros(4)), [caja('stsd', n4(0), n4(1), mp4a), caja('stts', n4(0), n4(1), n4(audio.muestras.length), n4(1024)), stsc(0), caja('stsz', n4(0), n4(0), n4(audio.muestras.length), audio.muestras.flatMap(m => n4(m.length))), stco(0)]));
    };
    const ftyp = caja('ftyp', letras('isom'), n4(512), letras('isomiso2avc1mp41')), tam = cabecera(0).length, total = orden.reduce((a, x) => a + x.tam, 0);
    return new Blob([ftyp, cabecera(ftyp.length + tam + 8), plano([n4(total + 8), letras('mdat')]), ...orden.flatMap(x => x.datos)], {type: 'video/mp4'});
  }
  return {montar};
})();
