// Un Zernio de mentira para las pruebas. `node pruebas.mjs` prueba el servidor; `node pruebas.mjs --panel` abre la web de prueba en el 4320.
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile, writeFile, rm} from 'node:fs/promises';
import {createHash, randomBytes, randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const aqui = p => fileURLToPath(new URL(p, import.meta.url)), Z = {codigos: {}, padre: {}, fichas: {}, refrescos: {}, gente: {}, idem: {}, subidas: {}, fallo: '', creadas: 0, renovadas: 0, pide: [], cors: true, permisos: 'posts:read posts:write accounts:read accounts:write messaging:write analytics:read'};
const copia = aqui(`./.w-${process.pid}.mjs`); await writeFile(copia, await readFile(aqui('./publico/_worker.js'))); const web = (await import('file://' + copia)).default; await rm(copia);
if (!globalThis.FixedLengthStream) globalThis.FixedLengthStream = class extends TransformStream { constructor() { super(); } };
const red = globalThis.fetch; globalThis.fetch = (u, o) => red(u, o?.body instanceof ReadableStream ? {...o, duplex: 'half'} : o); // Node lo exige; Cloudflare no
const persona = n => Z.gente[n] ||= {resp: {}, posts: {}, cuentas: ['instagram', 'tiktok'].map(r => ({id: `${n}-${r}`, platform: r, username: `${n}_${r}`, status: 'connected', isEnabled: true, needsReconnection: false, profileId: 'p-' + n}))};
const dar = (n, de) => { const a = 'at_' + randomBytes(9).toString('hex'), r = 'rt_' + randomBytes(9).toString('hex'); Z.fichas[a] = n; Z.refrescos[r] = n; Z.padre[r] = de; return {access_token: a, refresh_token: r, expires_in: 3600, token_type: 'bearer', scope: Z.permisos}; };
let quien = 'ana';
// Una IA y un Apify de mentira: contestan con la forma de sus documentaciones.
const G = i => ({titulo: `Guion ${i}`, tema: 'edición', tipo_hook: 'promesa', formato: 'tutorial', emocion: 'curiosidad', duracion: 30, apuesta: i === 5, hook: `Gancho número ${i} muy claro`, pantalla: 'Mira esto', desarrollo: Z.copia && i === 1 ? 'yo digo que esto es una frase ajena muy larga copiada' : 'Primero haces esto. Luego lo otro.', cta: 'Guárdalo', entrega: 'Pausa', piezas: Z.piezas || []});
async function iaFalsa(q, s, d, di) {
  Z.ultima = d; if (q.headers.authorization !== 'Bearer sk-or-prueba' || Z.fallo === 'ia') return di({error: {code: 401, message: 'no'}}, 401); if (Z.fallo === 'saldo') return di({error: {code: 402, message: 'Insufficient credits'}}, 402);
  if (d.stream === false) return di({choices: [{message: {role: 'assistant', content: 'x', annotations: [{type: 'url_citation', url_citation: {url: d.tools[0].parameters.allowed_domains?.[0] === 'instagram.com' ? 'https://www.instagram.com/creador.uno/' : 'https://www.tiktok.com/@creador_dos/video/1', title: 'Uno (@creador.tres) <b>x</b>', content: 'Texto'}}, {type: 'url_citation', url_citation: {url: 'javascript:alert(1)', title: 'malo'}}]}}], usage: {cost: .007}});
  const t = d.messages.at(-1), p = typeof t.content === 'string' ? t.content : ''; let texto = '', llama = null;
  if (Array.isArray(t.content)) { Z.editor = d; const x = t.content.at(-1).text, hay = !x.includes('Edición actual: todavía no hay'); texto = JSON.stringify({respuesta: 'Corté los silencios y puse un título <b>.', plan: {clips: hay ? 'igual' : [{id: 'c1', toma: 't1', desde: 0, hasta: 4}, {id: 'c2', toma: 't1', desde: 5, hasta: 9, transicion: 'destello', filtro: 'cine'}], pausas: hay ? 0 : .3, subtitulos: {estilo: 'karaoke', y: .74}, elementos: hay ? 'igual' : [{id: 'e1', tipo: 'texto', clip: 'c1', segundo: .3, segundos: 2, texto: 'Mi título', estilo: '3d', x: .5, y: .2, entrada: 'pop'}, {id: 'e2', tipo: 'forma', forma: 'flecha', clip: 'c2', segundo: 6, segundos: 1.5, x: .5, y: .4, brillo: true}]}}); }
  else if (t.role === 'tool') texto = `He mirado tus datos.\n\n| Segundo | Voz |\n|---|---|\n| 0 | <img src=x onerror=alert(1)> |\n\n**Paso:** graba uno.`;
  else if (p.startsWith('Prepara búsquedas')) texto = '```json\n{"tema": "edición con IA", "es": "editar con ia", "en": "ai editing"}\n```';
  else if (p.startsWith('Eres estratega')) texto = JSON.stringify({ideas: [{titulo: 'Idea <b>uno</b>', angulo: 'Cuenta esto', hook: 'Deja de editar así', porque: 'Se repite', fuentes: [1, 2, 99]}, {titulo: 'Sin fuente', fuentes: [77]}]});
  else if (p.startsWith('Clasifica')) texto = JSON.stringify({videos: JSON.parse(p.match(/<datos>\n(.*)\n<\/datos>/s)[1]).map(v => ({id: v.id, titulo: 'Un video', tipo_hook: 'Promesa', tema: 'edición', formato: 'tutorial', emocion: 'curiosidad', cta: 'inventado del todo', patron: 'Enseña el resultado antes'}))});
  else if (p.startsWith('Escribe guiones')) { Z.piezas = JSON.parse(p.match(/<datos>\n(.*)\n<\/datos>/s)[1]).videos.slice(0, 1).map(v => v.id); texto = JSON.stringify({guiones: [1, 2, 3, 4, 5].map(G)}); }
  else if (p.startsWith('Reescribe')) { Z.copia = false; Z.reescritas = (Z.reescritas || 0) + 1; texto = JSON.stringify({guiones: [G(1)]}); }
  else if (/cuentas/.test(p)) llama = ['buscar_cuentas', '{"nicho": "edición"}']; else if (/videos/.test(p)) llama = ['mis_videos', '{"red": "instagram"}']; else texto = 'Hola. ' + 'Texto largo. '.repeat(20);
  s.writeHead(200, {'content-type': 'text/event-stream'}); const manda = x => s.write(`data: ${JSON.stringify(x)}\n\n`), pausa = Z.lenta || 5; s.write(': OPENROUTER PROCESSING\n\n');
  if (llama) { manda({choices: [{index: 0, delta: {tool_calls: [{index: 0, id: 'c1', type: 'function', function: {name: llama[0], arguments: llama[1].slice(0, 6)}}]}, finish_reason: null}]}); manda({choices: [{index: 0, delta: {tool_calls: [{index: 0, function: {arguments: llama[1].slice(6)}}]}, finish_reason: 'tool_calls'}]}); }
  else for (let i = 0; i < texto.length; i += 40) { manda({choices: [{index: 0, delta: {content: texto.slice(i, i + 40)}, finish_reason: null}]}); await new Promise(o => setTimeout(o, pausa)); if (s.destroyed) { Z.cortadas = (Z.cortadas || 0) + 1; return; } }
  if (Z.fallo === 'mitad') { manda({error: {code: 502, message: 'x'}, choices: [{index: 0, delta: {content: ''}, finish_reason: 'error'}]}); return s.end(); }
  manda({choices: [{index: 0, delta: {content: ''}, finish_reason: llama ? 'tool_calls' : 'stop'}], usage: {cost: .0123}}); s.end('data: [DONE]\n\n');
}
function apifyFalso(q, r, u, b, s, di) {
  if (r === '/voz.vtt') { Z.voces = (Z.voces || 0) + 1; s.writeHead(200); return s.end('WEBVTT\n\n1\n00:00:00.000 --> 00:00:02.000\nHola, esto <c>es</c> lo que digo.\n\n2\n00:00:02.000 --> 00:00:04.000\nY aquí sigo hablando un rato más.'); }
  if (q.headers.authorization !== 'Bearer apify_bueno') return di({error: {type: 'x', message: 'no'}}, 401);
  if (r === '/users/me/limits') return di({data: {limits: {maxMonthlyUsageUsd: 5}, current: {monthlyUsageUsd: 1.2}}});
  if (r.endsWith('/runs')) { const i = 'run' + ++Z.creadas; (Z.runs ||= {})[i] = {actor: r.split('/')[2], d: JSON.parse(b), q: Object.fromEntries(u.searchParams), n: 0}; return di({data: {id: i, status: 'READY'}}, 201); }
  if (r.startsWith('/actor-runs/')) { const x = Z.runs[r.split('/')[2]]; return x ? di({data: {id: 'x', status: x.n++ ? 'SUCCEEDED' : 'RUNNING', defaultDatasetId: r.split('/')[2], usageTotalUsd: .05}}) : di({error: {message: 'no'}}, 404); }
  const x = Z.runs[r.split('/')[2]], tt = x.actor.startsWith('clock'), hoy = new Date().toISOString(), us = x.d.postURLs || x.d.username, n = us || Array.from({length: 8}, (_, i) => i);
  return di([{error: 'not_found'}, ...n.map((y, i) => tt ? {id: String(i), text: `TT ${i}`, createTimeISO: new Date(Date.now() - (i + 4) * 864e5).toISOString(), webVideoUrl: us ? y : `https://www.tiktok.com/@otra/video/10${i}`, submittedVideoUrl: us ? y : undefined, authorMeta: {name: 'otra'}, playCount: 100 * (i + 1), diggCount: 4, commentCount: 1, videoMeta: {duration: 20, transcriptionLink: `${Z.malo ? Z.url.replace('127.0.0.1', 'localhost') : Z.url}/apify/voz.vtt`}}
    : {id: String(i), caption: `IG ${i}`, timestamp: hoy, url: us ? y.replace('/reel/', '/p/') : `https://www.instagram.com/p/h${i}/`, inputUrl: us ? y : undefined, ownerUsername: 'otra', videoPlayCount: 5000 - i, likesCount: 9, commentsCount: 1, videoDuration: 28, transcript: us ? 'Yo digo que esto es una frase ajena muy larga copiada. Y sigo un poco más.' : undefined})]);
}
const falso = http.createServer(async (q, s) => {
  const u = new URL(q.url, 'http://x'), t = []; for await (const c of q) t.push(c); const b = Buffer.concat(t), r = u.pathname;
  const di = (d, c = 200) => { s.writeHead(c, {'content-type': 'application/json'}); s.end(JSON.stringify(d)); }, mal = (c, code, message = 'x') => di({error: {code, message}}, c);
  if (r === '/auth') { Z.ia = {reto: u.searchParams.get('code_challenge'), tope: u.searchParams.get('limit')}; s.writeHead(302, {location: `${u.searchParams.get('callback_url')}?code=iac&state=${u.searchParams.get('state')}`}); return s.end(); }
  if (r === '/api/v1/auth/keys') { const d = JSON.parse(b); return d.code === 'iac' && createHash('sha256').update(d.code_verifier).digest('base64url') === Z.ia.reto ? di({key: 'sk-or-prueba', user_id: 'u'}) : di({error: {code: 400, message: 'no'}}, 400); }
  if (r === '/api/v1/key') return q.headers.authorization === 'Bearer sk-or-prueba' && Z.fallo !== 'ia' ? di({data: {usage: .42, limit: 5, limit_remaining: 4.58}}) : di({error: {code: 401}}, 401);
  if (r === '/api/v1/audio/transcriptions') { const s = b.toString('latin1'), i = s.indexOf('RIFF'); Z.oido = {campos: [...s.slice(0, i).matchAll(/name="([^"]+)"\r\n\r\n(.*?)\r\n/g)].map(m => [m[1], m[2]]), bytes: b.readUInt32LE(i + 40), cola: b.length - i - 44 - b.readUInt32LE(i + 40)}; const seg = Z.oido.bytes / 32000;
    return di({text: 'x', duration: seg, words: 'Hola esto es una prueba. Hoy te enseño a editar rápido.'.split(' ').map((w, k) => ({word: w, start: .2 + k * .4, end: .5 + k * .4})).filter(w => w.end < seg), usage: {seconds: seg, cost: .0004}}); }
  if (r === '/api/v1/chat/completions') return iaFalsa(q, s, JSON.parse(b), di);
  if (r.startsWith('/apify/')) return apifyFalso(q, r.slice(6), u, b, s, di);
  if (r === '/oauth/authorize') { // aquí la persona acepta
    const c = randomBytes(8).toString('hex'); Z.codigos[c] = {quien, reto: u.searchParams.get('code_challenge'), vuelta: u.searchParams.get('redirect_uri')};
    s.writeHead(302, {location: `${u.searchParams.get('redirect_uri')}?code=${c}&state=${u.searchParams.get('state')}&iss=${encodeURIComponent(Z.url)}`}); return s.end();
  }
  if (r === '/api/oauth/token') {
    const f = new URLSearchParams(b.toString()); if (f.get('client_id') !== 'cid' || f.get('client_secret') !== 'sec') return di({error: 'invalid_client'}, 401);
    if (f.get('grant_type') === 'refresh_token') { Z.renovadas++; const t = f.get('refresh_token'), n = Z.refrescos[t]; delete Z.refrescos[Z.padre[t]]; return n ? di(dar(n, t)) : di({error: 'invalid_grant'}, 400); }
    const c = Z.codigos[f.get('code')]; delete Z.codigos[f.get('code')];
    if (!c || c.vuelta !== f.get('redirect_uri') || createHash('sha256').update(f.get('code_verifier')).digest('base64url') !== c.reto) return di({error: 'invalid_grant'}, 400);
    return di(dar(c.quien));
  }
  if (r === '/api/oauth/revoke') { const n = Z.refrescos[new URLSearchParams(b.toString()).get('token')]; for (const m of [Z.fichas, Z.refrescos]) for (const k in m) if (m[k] === n) delete m[k]; return di({}); }
  if (r.startsWith('/almacen/')) {
    if (Z.cors) for (const [k, v] of [['access-control-allow-origin', '*'], ['access-control-allow-headers', '*'], ['access-control-allow-methods', 'PUT']]) s.setHeader(k, v);
    if (q.method === 'PUT') Z.subidas[r.slice(9)] = b.length; return di({});
  }
  const n = Z.fichas[(q.headers.authorization || '').slice(7)]; if (!n) return mal(401, 'invalid_credentials');
  Z.pide.push(`${q.method} ${r}`); const yo = persona(n), d = b.length ? JSON.parse(b) : {};
  if (Z.fallo === 'red') { Z.fallo = ''; return q.socket.destroy(); }
  if (Z.fallo === 'cinco') return mal(500, 'x'); if (Z.fallo === 'permiso') return mal(403, 'insufficient_permissions');
  if (r.startsWith('/comment-automations')) { // la v1 manda los errores sin anidar
    if (!Z.permisos.includes('messaging')) return di({error: 'no', code: 'insufficient_scope'}, 403);
    const [, , i, logs] = r.split('/'), choca = (x, yoId) => x.isActive && x.platformPostId && Object.values(yo.resp).some(a => a.id !== yoId && a.isActive && a.platformPostId === x.platformPostId);
    if (!i && q.method === 'GET') return di({success: true, automations: Object.values(yo.resp)});
    if (!i) {
      const k = n + q.headers['idempotency-key']; if (Z.idem[k]) return di({automation: yo.resp[Z.idem[k]]});
      if (choca(d)) return di({error: 'ya', code: 'conflict'}, 409);
      const a = {id: `resp${++Z.creadas}`, trigger: 'comment', platform: yo.cuentas.find(c => c.id === d.accountId).platform, stats: {triggered: 0}, ...d, updatedAt: String(Z.creadas)}; yo.resp[a.id] = a; Z.idem[k] = a.id;
      if (Z.fallo === 'respuesta') { Z.fallo = ''; return q.socket.destroy(); } return di({automation: a, warnings: []}, 201);
    }
    const a = yo.resp[i]; if (!a) return di({error: 'no', code: 'not_found'}, 404);
    if (logs) return di({logs: [{status: 'sent', commenterUsername: 'eva', commentText: '<b>guía</b>', clickedAt: 'x', createdAt: new Date().toISOString()}, {status: 'failed', commentText: 'guía', error: 'Ventana cerrada'}], misses: {total: 2, retentionDays: 7, samples: [{commentText: 'gia'}]}});
    if (q.method === 'GET') return di({automation: a}); if (q.method === 'DELETE') { delete yo.resp[i]; return di({}); }
    if (choca({...a, ...d}, i)) return di({error: 'ya', code: 'conflict'}, 409); Object.assign(a, d); return di({automation: a});
  }
  if (r === '/external-posts') return di({data: [{platformPostId: '17900000001', content: 'Tres trucos\nde edición', publishedAt: new Date().toISOString()}, {content: 'sin id'}]});
  if (r.endsWith('/syncs')) return di({id: 'j1'}, 202); if (r === '/jobs/j1') return di({status: 'succeeded'});
  if (r === '/metrics/posts' && !Z.permisos.includes('analytics:read')) return mal(403, 'insufficient_permissions');
  if (r.endsWith('/profile-lookups')) {
    const w = u.searchParams.get('username'); if (w === 'privada') return mal(404, 'profile_not_found'); const seg = u.searchParams.get('cursor');
    return di({platform: 'instagram', profile: {id: '1', username: w}, media: Array.from({length: 4}, (_, i) => ({id: `${seg || 'a'}${i}`, mediaProductType: i === 3 ? 'FEED' : 'REELS', viewCount: 1000 * (i + 1), likeCount: 10, commentsCount: 2, timestamp: `2026-1${seg ? 0 : 1}-0${i + 1}T10:00:00+0000`, permalink: 'https://www.instagram.com/reel/x/', caption: 'Ajeno <b>x</b>'})), pagination: {nextCursor: seg ? null : 'b', hasMore: !seg}});
  }
  if (r === '/metrics/posts' && u.searchParams.get('accountId').endsWith('tiktok')) return di({data: [1, 2].map(i => ({platformPostId: `7${i}`, platformPostUrl: 'https://www.tiktok.com/@x/video/7', publishedAt: new Date(Date.now() - i * 5 * 864e5).toISOString(), metrics: {views: 100 * i, likes: 5, comments: 1, shares: 1, completionRate: .25}, post: {content: 'TT ' + i}})), pagination: {nextCursor: null}});
  if (r === '/metrics/posts') return di({data: !u.searchParams.get('accountId').startsWith(n) ? [] : Array.from({length: 9}, (_, i) => ({platformPostId: `179000000${i}`, platformPostUrl: `https://www.instagram.com/reel/${i}/`, publishedAt: new Date(Date.now() - (i * 4 + 1) * 864e5).toISOString().replace(/.*/s, x => i === 5 ? '' : x) || null, metrics: {views: i === 8 ? null : [50, 9000, 1000, 1000, 1200, 800, 400, 90000][i], likes: 40, comments: 3, shares: i, saves: 10 * i, averageWatchTime: 6540, skipRate: 41.27}, post: {content: `Reel ${i} <i>x</i>`, mediaProductType: i === 6 ? 'FEED' : 'REELS', videoDurationSeconds: 31.4, isSharedToFeed: i !== 7}})), pagination: {nextCursor: null}});
  if (r === '/accounts') return di({data: yo.cuentas, pagination: {nextCursor: null}});
  if (r === '/profiles') return di({data: [{id: 'p-' + n, isDefault: true}]});
  if (r === '/connections') return di({status: 'awaiting_authorization', authUrl: `https://www.${d.platform}.com/oauth`}, 201);
  if (r === '/media/uploads') { const i = randomUUID(); return di({id: i, uploadUrl: `${Z.url}/almacen/${i}`}, 201); }
  if (r.endsWith('/complete')) { const i = r.split('/')[3]; return Z.subidas[i] ? di({url: `https://media.zernio.test/${i}.mp4`}) : mal(400, 'x', 'no subido'); }
  if (r === '/posts' && q.method === 'POST') {
    const k = n + q.headers['idempotency-key']; if (Z.idem[k]) return di(yo.posts[Z.idem[k]], 201);
    if (d.content.includes('rechazar')) return mal(400, 'invalid_field_value', 'Trial reels need 200 followers');
    const i = `post${++Z.creadas}`, c = yo.cuentas.find(x => x.id === d.platforms[0].accountId); Z.idem[k] = i;
    yo.posts[i] = {id: i, status: d.isDraft ? 'draft' : d.publishNow ? 'publishing' : 'scheduled', content: d.content, externalId: d.externalId, scheduledFor: d.scheduledFor || new Date().toISOString(), mediaItems: d.mediaItems, platforms: [{...d.platforms[0], username: c.username, status: 'pending'}], _d: d};
    if (Z.fallo === 'respuesta') { Z.fallo = ''; return q.socket.destroy(); } return di(yo.posts[i], 201);
  }
  if (r === '/posts') {
    const g = k => u.searchParams.get(k); let l = Object.values(yo.posts); if (g('externalId')) l = l.filter(p => p.externalId === g('externalId')); if (g('status')) l = l.filter(p => p.status === g('status')); if (g('fromDate')) l = l.filter(p => p.scheduledFor >= g('fromDate') && p.scheduledFor < g('toDate'));
    return di({data: l, pagination: {nextCursor: null}});
  }
  const p = yo.posts[r.split('/')[2]]; if (!p) return mal(404, 'post_not_found');
  if (u.search) return mal(400, 'unknown_field', 'Unknown field'); // como el Zernio real: una publicación suelta no admite parámetros
  if (q.method === 'GET') return di(p); if (p.status === 'published') return mal(400, 'invalid_resource_state');
  if (q.method === 'DELETE') { delete yo.posts[p.id]; return di({deleted: true}); }
  if (d.content !== undefined) p.content = d.content; if (d.scheduledFor) p.scheduledFor = d.scheduledFor; if (d.isDraft === false) p.status = d.publishNow ? 'publishing' : 'scheduled'; return di(p);
});
await new Promise(ok => falso.listen(0, '127.0.0.1', ok)); Z.url = `http://127.0.0.1:${falso.address().port}`;
const env = {CLIENTE: 'cid', SECRETO: 'sec', LLAVE: randomBytes(32).toString('base64url'), ZERNIO_WEB: Z.url, ZERNIO_API: Z.url, OPENROUTER: Z.url, APIFY: Z.url + '/apify', ASSETS: {fetch: async p => { const r = new URL(p.url).pathname, f = r === '/' ? 'index.html' : r.slice(1), t = {html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', json: 'application/json', ttf: 'font/ttf'}[f.split('.').pop()]; try { return new Response(await readFile(aqui('./publico/' + f)), {headers: {'content-type': t}}); } catch { return new Response('No existe', {status: 404}); } }}};

if (process.argv.includes('--panel')) {
  http.createServer(async (q, s) => {
    if (q.url.startsWith('/_prueba?')) { const p = new URL(q.url, 'http://x').searchParams; quien = p.get('quien') || quien; Z.fallo = p.get('fallo') || ''; Z.cors = p.get('cors') !== '0'; if (p.has('copia')) Z.copia = true; if (p.has('lenta')) Z.lenta = +p.get('lenta'); if (p.has('permisos')) Z.permisos = p.get('permisos'); s.end('ok'); return; }
    const t = []; for await (const c of q) t.push(c);
    if (q.url === '/_guarda' && process.env.ENGANXA_SAL) { await writeFile(process.env.ENGANXA_SAL, Buffer.concat(t)); return s.end('ok'); } // para medir con ffprobe lo exportado
    const r = await web.fetch(new Request('http://localhost:4320' + q.url, {method: q.method, headers: q.headers, body: ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(t), redirect: 'manual'}), env), h = {};
    r.headers.forEach((v, k) => { if (k !== 'set-cookie') h[k] = v; }); if (r.headers.getSetCookie().length) h['set-cookie'] = r.headers.getSetCookie(); if (h['content-security-policy']) h['content-security-policy'] = h['content-security-policy'].replace("connect-src 'self'", `connect-src 'self' ${Z.url}`);
    s.writeHead(r.status, h); try { if (r.body) for await (const x of r.body) { if (s.destroyed) break; s.write(x); } } catch { } s.end();
  }).listen(4320, '127.0.0.1', () => console.log('http://localhost:4320'));
} else {
  const O = 'https://enganxa.test';
  const navegador = () => { const g = {}; const pide = async (ruta, o = {}) => { const r = await web.fetch(new Request(O + ruta, {redirect: 'manual', duplex: 'half', ...o, headers: {cookie: Object.entries(g).map(x => x.join('=')).join('; '), ...(typeof o.body === 'string' && {'content-length': String(o.body.length)}), ...o.headers}}), env); for (const c of r.headers.getSetCookie()) { assert.match(c, /^__Host-.*Secure; HttpOnly; SameSite=Lax$/); const [k, v] = c.split(';')[0].split(/=(.*)/s); v ? g[k] = v : delete g[k]; } return r; };
    const api = async (n, d = {}, cab = {}) => { const r = await pide('/api/' + n, {method: 'POST', headers: {origin: O, 'x-enganxa': '1', ...cab}, body: JSON.stringify(d)}); return {c: r.status, ...(await r.json())}; };
    const entrar = async n => { quien = n; const a = await pide('/entrar'), z = await fetch(a.headers.get('location'), {redirect: 'manual'}), v = new URL(z.headers.get('location')); return pide(v.pathname + v.search); }; return {g, pide, api, entrar}; };
  const ana = navegador(), beto = navegador(), M = {desde: new Date(Date.now() - 864e5).toISOString(), hasta: new Date(Date.now() + 25 * 864e5).toISOString()}, luego = new Date(Date.now() + 864e5).toISOString();
  // entrar
  assert.equal((await ana.api('calendario', M)).c, 401);
  assert.equal((await ana.entrar('ana')).headers.get('location'), '/?dentro'); await beto.entrar('beto');
  assert.ok(ana.g['__Host-sesion'] && !ana.g['__Host-paso']); assert.ok(!/at_|rt_/.test(ana.g['__Host-sesion']));
  for (const v of ['?code=x&state=otro&iss=' + Z.url, '?code=x']) assert.match((await ana.pide('/vuelta' + v)).headers.get('location'), /caducado/);
  { const n = navegador(), a = await n.pide('/entrar'), e = new URL(a.headers.get('location')).searchParams.get('state'), i = encodeURIComponent(Z.url);
    assert.match((await n.pide(`/vuelta?error=access_denied&state=${e}&iss=${i}`)).headers.get('location'), /negado/); assert.equal(n.g['__Host-sesion'], undefined);
    await n.pide('/entrar'); assert.match((await n.pide(`/vuelta?code=x&state=${e}&iss=${i}`)).headers.get('location'), /caducado/); }
  // solo la propia página
  assert.equal((await ana.api('calendario', M, {origin: 'https://malo.test'})).c, 403); assert.equal((await ana.api('calendario', M, {'x-enganxa': ''})).c, 403);
  assert.equal((await ana.api('constructor')).c, 404); assert.equal((await ana.pide('/api/calendario', {headers: {origin: O, 'x-enganxa': '1'}})).status, 404);
  { const n = navegador(); n.g['__Host-sesion'] = ana.g['__Host-sesion'].slice(0, -3) + 'AAA'; assert.equal((await n.api('calendario', M)).c, 401); await n.pide('/entrar'); n.g['__Host-sesion'] = n.g['__Host-paso']; assert.equal((await n.api('calendario', M)).c, 401); }
  // subir
  const s = await ana.api('subida', {nombre: 'a.mp4', tipo: 'video/mp4', peso: 5}); assert.ok(s.id && s.puente);
  assert.equal((await ana.api('subida', {nombre: 'a.exe', tipo: 'application/x-msdownload', peso: 5})).c, 400);
  const puente = (cab, body) => ana.pide('/api/puente', {method: 'PUT', headers: {origin: O, 'x-enganxa': '1', 'content-length': String(body.length), ...cab}, body});
  assert.equal((await puente({'x-puente': s.puente}, 'hola!')).status, 200); assert.equal(Z.subidas[s.id], 5);
  assert.equal((await puente({'x-puente': s.puente}, 'demasiado')).status, 400); assert.equal((await puente({'x-puente': ana.g['__Host-sesion']}, 'hola!')).status, 400);
  const video = (await ana.api('subida_lista', {id: s.id})).url; assert.match(video, /^https:/);
  // publicar
  const base = {envio: randomUUID(), cuenta: 'ana-instagram', video, texto: 'Hola #uno', que: 'programar', cuando: luego, portada: 1500, prueba: 'MANUAL'}, posts = () => Object.values(persona('ana').posts);
  assert.equal((await ana.api('publicar', base)).c, 200); assert.equal((await ana.api('publicar', base)).c, 200); assert.equal(posts().length, 1);
  assert.deepEqual(posts()[0]._d.platforms[0].platformOptions, {thumbOffset: 1500, trialParams: {graduationStrategy: 'MANUAL'}}); assert.equal(posts()[0]._d.scheduledFor, luego);
  assert.match((await ana.api('publicar', {...base, cuenta: 'ana-tiktok'})).error, /TikTok exige/);
  assert.equal((await ana.api('publicar', {...base, cuenta: 'beto-instagram'})).c, 400);
  assert.match((await ana.api('publicar', {...base, envio: randomUUID(), texto: 'rechazar'})).error, /200 followers/);
  assert.equal((await ana.api('publicar', {...base, texto: 'a'.repeat(2e4)})).c, 413);
  for (const [m, e] of [[{cuando: '2020-01-01T00:00:00Z'}, /hora/], [{cuando: new Date(Date.now() + 3e4).toISOString()}, /margen/], [{texto: 'a'.repeat(2201)}, /2\.200/], [{texto: '#ñu '.repeat(31)}, /hashtags/], [{que: ''}, /Elige qué/], [{video: 'http://x'}, /video/], [{prueba: 'X'}, /Tipo/]]) assert.match((await ana.api('publicar', {...base, envio: randomUUID(), ...m})).error, e);
  // se pierde la respuesta: repetir no duplica, ni cambiando el texto
  const tt = {...base, envio: randomUUID(), cuenta: 'ana-tiktok', prueba: '', que: 'ahora', tiktok: {permiso: true, comentarios: true}};
  Z.fallo = 'respuesta'; assert.equal((await ana.api('publicar', tt)).c, 502); assert.equal((await ana.api('publicar', {...tt, texto: 'otro', repite: true})).distinta, true); assert.equal((await ana.api('publicar', {...tt, repite: true})).distinta, false); assert.equal((await ana.api('publicar', {...tt, que: 'borrador', repite: true})).distinta, true); assert.equal(posts().length, 2);
  assert.equal(posts()[1]._d.publishNow, true); assert.equal(posts()[1]._d.platforms[0].platformOptions.allowDuet, false);
  // cada persona ve lo suyo
  assert.equal((await ana.api('calendario', M)).publicaciones.length, 2); assert.equal((await beto.api('calendario', M)).publicaciones.length, 0);
  const uno = posts()[0].id; assert.equal((await beto.api('cambiar', {id: uno, texto: 'x', que: 'ahora'})).c, 404); await beto.api('quitar', {id: uno}); assert.ok(persona('ana').posts[uno]);
  // borrador, cambiar y quitar
  await ana.api('publicar', {...base, envio: randomUUID(), que: 'borrador', texto: 'idea'}); const b = posts().find(p => p.status === 'draft');
  assert.equal((await ana.api('cambiar', {id: b.id, texto: 'nuevo', que: 'programar', cuando: luego})).c, 200); assert.deepEqual([b.status, b.content, b.scheduledFor], ['scheduled', 'nuevo', luego]);
  assert.equal((await ana.api('quitar', {id: b.id})).c, 200); assert.equal((await ana.api('quitar', {id: b.id})).c, 200); assert.equal((await ana.api('quitar', {id: '../accounts'})).c, 400);
  persona('ana').posts[uno].status = 'published'; assert.equal((await ana.api('quitar', {id: uno})).c, 409);
  // permiso que caduca: se renueva una vez y la cookie cambia
  const vieja = ana.g['__Host-sesion'], van = Z.renovadas; for (const k in Z.fichas) if (Z.fichas[k] === 'ana') delete Z.fichas[k];
  assert.equal((await ana.api('calendario', M)).c, 200); assert.equal(Z.renovadas, van + 1); assert.notEqual(ana.g['__Host-sesion'], vieja); assert.equal((await ana.api('cuentas')).c, 200); assert.equal(Z.renovadas, van + 1);
  Z.fallo = 'cinco'; assert.equal((await ana.api('cuentas')).c, 503); Z.fallo = 'permiso'; assert.match((await ana.api('cuentas')).error, /Falta un permiso/); Z.fallo = 'red'; assert.equal((await ana.api('cuentas')).c, 502); Z.fallo = '';
  assert.match((await ana.api('enlazar', {red: 'tiktok'})).url, /^https:\/\/www\.tiktok/); assert.equal((await ana.api('enlazar', {red: 'x'})).c, 400);
  // respuestas automáticas
  const R = (m = {}) => ({envio: randomUUID(), cuenta: 'ana-instagram', palabras: ' Guía, guías ', mensaje: 'Hola {nombre}', boton: 'Abrir', enlace: 'https://a.es/x', publicas: '¡Enviado!\nMira tus mensajes', activa: true, ...m}), rs = () => Object.values(persona('ana').resp), guarda = m => ana.api('respuesta_guardar', m);
  const una = R(); assert.equal((await guarda(una)).c, 200); assert.equal((await guarda(una)).c, 200); assert.equal(rs().length, 1);
  assert.deepEqual([rs()[0].keywords, rs()[0].dmMessage, rs()[0].commentReplyVariations, rs()[0].audience, rs()[0].isActive, rs()[0].profileId, 'platformPostId' in rs()[0]], [['guía', 'guia', 'guías', 'guias'], 'Hola {{first_name}}', ['Mira tus mensajes'], {followerStatus: 'any'}, true, 'p-ana', false]);
  for (const [m, e] of [[{palabras: ''}, /palabra clave/], [{palabras: 'a'}, /entre 2 y 40/], [{mensaje: ''}, /mensaje privado/], [{enlace: ''}, /texto y un enlace/], [{enlace: 'http://a.es'}, /https/], [{enlace: 'javascript:alert(1)'}, /https/], [{boton: 'x'.repeat(21)}, /20 car/], [{mensaje: 'x'.repeat(641)}, /640/], [{publicas: 'x'.repeat(301)}, /300/], [{video: '../x'}, /lista/], [{cuenta: 'beto-instagram'}, /cuenta conectada/], [{cuenta: 'ana-tiktok', publicas: ''}, /TikTok solo/]]) assert.match((await guarda(R(m))).error, e);
  await guarda(R({cuenta: 'ana-tiktok'})); assert.equal(rs()[1].dmMessage, undefined);
  const i0 = rs()[0].id, v0 = await ana.api('respuesta', {id: i0}); assert.equal(v0.editable, true); assert.equal(v0.mensaje, 'Hola {nombre}');
  rs()[0].stats.triggered = 9; assert.equal((await guarda(R({id: i0, huella: v0.huella, seguir: true, activa: false}))).c, 200); assert.deepEqual([rs()[0].isActive, rs()[0].audience.whenUnknown, rs()[0].followGate.buttonLabel], [false, 'verify', 'Ya te sigo']);
  assert.match((await guarda(R({id: i0, huella: v0.huella}))).error, /ha cambiado/); rs()[0].followGate = {message: 'a', notFollowingMessage: 'b', buttonLabel: 'c'};
  await guarda(R({id: i0, huella: (await ana.api('respuesta', {id: i0})).huella, seguir: true, aviso_seguir: 'nuevo'})); assert.deepEqual(rs()[0].followGate, {message: 'nuevo', notFollowingMessage: 'b', buttonLabel: 'c'});
  rs()[0].quickReplies = [{title: 'x'}]; { const z = await ana.api('respuesta', {id: i0}); assert.equal(z.editable, false); assert.match((await guarda(R({id: i0, huella: z.huella}))).error, /zernio\.com/); }
  await guarda(R({video: '17900000001'})); assert.match((await guarda(R({video: '17900000001'}))).error, /Ya hay otra/);
  assert.equal((await ana.api('respuesta_activar', {id: i0, activa: false})).c, 200); assert.equal(rs()[0].isActive, false); assert.equal((await ana.api('respuesta_activar', {id: '../x', activa: true})).c, 400);
  assert.equal((await beto.api('respuesta', {id: i0})).c, 404); assert.equal((await beto.api('respuestas')).lista.length, 0); await beto.api('respuesta_borrar', {id: i0}); assert.ok(persona('ana').resp[i0]);
  const act = await ana.api('respuesta_actividad', {id: i0}); assert.deepEqual([act.filas[0].estado, act.filas[1].mal, act.sin_palabra, act.ejemplos], ['Enviado', true, 2, ['gia']]);
  assert.deepEqual((await ana.api('respuesta_videos', {cuenta: 'ana-instagram', traer: true})).videos.map(v => v.titulo), ['Tres trucos de edición']); assert.equal((await beto.api('respuesta_videos', {cuenta: 'ana-instagram'})).c, 400);
  assert.equal((await ana.api('respuesta_borrar', {id: i0})).c, 200); assert.equal((await ana.api('respuesta_borrar', {id: i0})).c, 200); assert.equal((await ana.api('respuestas')).lista.length, rs().length);
  // sin permiso de mensajes: se explica y lo demás sigue
  { const antes = Z.permisos, n = navegador(); Z.permisos = 'posts:read posts:write accounts:read accounts:write'; await n.entrar('caro'); assert.match((await n.api('respuestas')).error, /permiso de mensajes/); assert.match((await n.api('metricas')).error, /permiso de analítica/); assert.equal((await n.api('calendario', M)).c, 200); Z.permisos = antes; }
  // métricas: solo reels con vistas
  const me = await ana.api('metricas'); assert.equal(me.reels.length, 7); assert.deepEqual([me.reels[1].vistas, me.reels[1].vista, me.reels[1].abandono, me.reels[6].prueba, me.cuenta], [9000, 6.5, 41.27, true, 'ana-instagram']);
  assert.equal((await beto.api('metricas', {cuenta: 'ana-instagram'})).cuenta, 'beto-instagram');
  { const t = await ana.api('metricas', {cuenta: 'ana-tiktok'}); assert.deepEqual([t.red, t.reels.length, t.reels[0].entero, t.reels[0].guardados, t.reels[0].prueba], ['tiktok', 2, 25, null, false]);
    const o = await ana.api('metricas', {usuario: 'https://www.instagram.com/Otra.Cuenta/?x=1'}); assert.deepEqual([o.usuario, o.ajena, o.reels.length, o.reels[0].cuando], ['otra.cuenta', true, 6, '2026-11-01T10:00:00Z']);
    assert.match((await ana.api('metricas', {usuario: '@privada'})).error, /no deja leer @privada/); assert.match((await ana.api('metricas', {usuario: 'a b'})).error, /Escribe un usuario/); }
  { // la IA y Apify de cada persona
    const conecta = async n => { const a = await n.pide('/ia/entrar?a=guiones'), z = await fetch(a.headers.get('location'), {redirect: 'manual'}), v = new URL(z.headers.get('location')); return n.pide(v.pathname + v.search); };
    let e = await ana.api('ia_estado'); assert.equal(e.ia, null); assert.ok(e.quien); assert.notEqual(e.quien, ''); assert.equal((await ana.api('ia', {modelo: 'normal', mensajes: [{role: 'user', content: 'x'}]})).c, 424);
    assert.match((await navegador().pide('/ia/entrar')).headers.get('location'), /caducado/); assert.match((await ana.pide('/ia/vuelta?code=iac&state=x')).headers.get('location'), /caducada/);
    assert.equal((await conecta(ana)).headers.get('location'), '/?ia=lista#guiones'); assert.ok(ana.g['__Host-ia'] && !/sk-or/.test(ana.g['__Host-ia'])); assert.equal(Z.ia.tope, '5');
    e = await ana.api('ia_estado'); assert.equal(e.ia.queda, 4.58); assert.ok(!JSON.stringify(e).includes('sk-or')); 
    beto.g['__Host-ia'] = ana.g['__Host-ia']; assert.equal((await beto.api('ia', {modelo: 'normal', mensajes: [{role: 'user', content: 'x'}]})).c, 424); // la clave de Ana no le sirve a otra sesión
    const r = await ana.pide('/api/ia', {method: 'POST', headers: {origin: O, 'x-enganxa': '1'}, body: JSON.stringify({modelo: 'normal', mensajes: [{role: 'user', content: 'hola'}]})}); assert.match(r.headers.get('content-type'), /event-stream/); assert.match(await r.text(), /Hola/); assert.equal(Z.ultima.stream, true);
    assert.equal((await ana.api('ia', {modelo: 'constructor', mensajes: [{}]})).c, 400); const w = await ana.api('ia', {web: {consulta: 'x', dominios: ['instagram.com', 'mal/o']}}); assert.equal(w.citas.length, 1); assert.deepEqual(Z.ultima.tools[0].parameters.allowed_domains, ['instagram.com']);
    { const w = Buffer.alloc(44 + 160000); w.write('RIFF', 0); w.writeUInt32LE(160000, 40); const o = (n, b, h) => n.pide('/api/oir', {method: 'PUT', headers: {origin: O, 'x-enganxa': '1', 'content-length': String(b.length), ...h}, body: b}); // la voz del editor
      const x = await (await o(ana, w)).json(); assert.deepEqual(x.palabras[0], {t: 'Hola', a: .2, b: .5}); assert.equal(x.gasto, .0004); assert.deepEqual(Z.oido, {campos: [['model', 'microsoft/mai-transcribe-2.5'], ['response_format', 'verbose_json'], ['timestamp_granularities[]', 'word']], bytes: 160000, cola: Z.oido.cola});
      assert.equal((await o(beto, w)).status, 424); assert.equal((await o(ana, w, {'content-length': '20000000'})).status, 413); assert.equal((await o(ana, w, {origin: 'https://malo.test'})).status, 403); assert.equal((await o(navegador(), w)).status, 401); }
    Z.fallo = 'saldo'; assert.match((await ana.api('ia', {modelo: 'normal', mensajes: [{}]})).error, /saldo/); Z.fallo = '';
    assert.equal((await ana.api('apify_lanzar', {que: 'perfil', usuario: 'x'})).c, 424); assert.match((await ana.api('apify_conectar', {clave: 'apify_malo'})).error, /no acepta/); assert.equal((await ana.api('apify_conectar', {clave: 'apify_bueno'})).tope, 5); assert.ok(!/apify_bueno/.test(ana.g['__Host-apify']));
    const v = await ana.api('apify_lanzar', {que: 'voz', red: 'tiktok', enlaces: ['https://www.tiktok.com/@otra/video/101']}); assert.ok(v.id); assert.equal(Z.runs[v.id].q.maxTotalChargeUsd, '0.07'); assert.equal((await ana.api('apify_ver', {id: v.id, voz: true})).listo, false);
    const l = await ana.api('apify_ver', {id: v.id, voz: true}); assert.equal(l.videos[0].voz, 'Hola, esto es lo que digo. Y aquí sigo hablando un rato más.'); assert.equal(l.videos.length, 1);
    { const n = Z.voces; Z.malo = true; assert.equal((await ana.api('apify_ver', {id: v.id, voz: true})).videos[0].voz, ''); assert.equal(Z.voces, n); Z.malo = false; } // el token no viaja a otro servidor
    { const b = await beto.api('ia_estado'); assert.ok(!b.mios.some(x => e.mios.includes(x))); assert.ok(e.mios.includes(e.quien)); // cada persona, con sus propios identificadores
      const con = (ruta, x) => ana.pide('/api/' + ruta, {method: 'POST', headers: {origin: O, 'x-enganxa': '1', 'x-sesion': x}, body: JSON.stringify({modelo: 'normal', mensajes: [{role: 'user', content: 'x'}]})}); Z.ultima = null; assert.equal((await con('ia', b.sesion)).status, 412); assert.equal(Z.ultima, null); const bien = await con('ia', e.sesion); assert.equal(bien.status, 200); await bien.text(); } // una pestaña de otra cuenta no gasta de esta
    { const p = persona('ana'), cs = p.cuentas; p.cuentas = []; const q = (await ana.api('ia_estado')).quien; assert.equal(q, e.quien); /* quitar las redes no cambia de quién es lo guardado */ p.cuentas = cs; }
    assert.equal((await ana.api('apify_lanzar', {que: 'voz', red: 'tiktok', enlaces: ['https://malo.test/@x/video/1']})).c, 400); assert.equal((await ana.api('apify_ver', {id: '../users'})).c, 400);
    for (const k in Z.fichas) if (Z.fichas[k] === 'ana') delete Z.fichas[k]; assert.equal((await ana.api('ia_estado')).ia.tope, 5); assert.equal((await ana.api('ia_estado')).apify.uso, 1.2); // sigue tras renovar la sesión
    Z.fallo = 'ia'; assert.equal((await ana.api('ia', {modelo: 'normal', mensajes: [{}]})).c, 424); Z.fallo = ''; assert.equal((await ana.api('ia_estado')).ia, null); await conecta(ana); }
  // si Enganxa se registra de nuevo, las sesiones viejas piden entrar otra vez
  { const n = navegador(); await n.entrar('caro'); env.CLIENTE = 'otro'; assert.equal((await n.api('cuentas')).c, 401); assert.equal(n.g['__Host-sesion'], undefined); env.CLIENTE = 'cid'; }
  // salir anula el permiso, no solo borra la cookie
  const robada = ana.g['__Host-sesion']; assert.equal((await ana.api('salir')).anulado, true); assert.equal(ana.g['__Host-sesion'], undefined); ana.g['__Host-sesion'] = robada; assert.equal((await ana.api('calendario', M)).c, 401); assert.equal((await beto.api('calendario', M)).c, 200);
  const r = await ana.pide('/'); assert.match(r.headers.get('content-security-policy'), /default-src 'none'/); assert.equal((await web.fetch(new Request(O + '/entrar'), {})).headers.get('location'), '/?aviso=apagado');
  console.log('Todo bien'); process.exit(0);
}
