// Servidor de Enganxa. No guarda nada: el permiso de Zernio de cada persona viaja cifrado en una cookie de su navegador.
const REDES = {instagram: 'Instagram', tiktok: 'TikTok'};
const SESION = '__Host-sesion', PASO = '__Host-paso', IA = '__Host-ia', PASO_IA = '__Host-paso-ia', APIFY = '__Host-apify', MES = 30 * 86400, MAX_PUENTE = 95e6;
const TIPOS = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v'], CAMPOS = 'id,status,content,externalId,scheduledFor,mediaItems,platforms';
class Fallo extends Error { constructor(t, codigo = 400) { super(t); this.codigo = codigo; } }
class SinSesion extends Fallo { constructor(t = 'Tu sesión terminó. Vuelve a entrar con Zernio.') { super(t, 401); } }

const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const de64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const azar = n => b64(crypto.getRandomValues(new Uint8Array(n)));
const huella = async t => b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
const llave = env => crypto.subtle.importKey('raw', de64(env.LLAVE), 'AES-GCM', false, ['encrypt', 'decrypt']);
// «uso» impide que un texto cifrado para una cosa sirva para otra.
async function cerrar(env, uso, d) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), c = await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(uso)}, await llave(env), new TextEncoder().encode(JSON.stringify(d)));
  return `${b64(iv)}.${b64(c)}`;
}
async function abrir(env, uso, t) {
  try {
    const [iv, c] = String(t).split('.').map(de64), d = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(uso)}, await llave(env), c)));
    return d.hasta > Date.now() ? d : null;
  } catch { return null; }
}
const galleta = (p, n) => (p.headers.get('cookie') || '').split(/; */).find(c => c.startsWith(n + '='))?.slice(n.length + 1);
const poner = (n, v, seg) => `${n}=${v}; Path=/; Max-Age=${seg}; Secure; HttpOnly; SameSite=Lax`;
const di = (d, codigo = 200) => new Response(JSON.stringify(d), {status: codigo, headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'}});
const ir = (a, ...galletas) => { const h = new Headers({location: a, 'cache-control': 'no-store'}); galletas.forEach(g => h.append('set-cookie', g)); return new Response(null, {status: 302, headers: h}); };

// ---------------------------------------------------------------- permiso de Zernio
async function fichas(env, datos) {
  let r;
  try { r = await fetch(`${env.ZERNIO_WEB || 'https://zernio.com'}/api/oauth/token`, {method: 'POST', body: new URLSearchParams({...datos, client_id: env.CLIENTE, client_secret: env.SECRETO})}); }
  catch { throw new Fallo('No hay conexión con Zernio. Inténtalo de nuevo.', 502); }
  if (r.status === 429 || r.status >= 500) throw new Fallo('Zernio no responde ahora. Inténtalo en un minuto.', 502);
  const d = await r.json().catch(() => ({}));
  if (!r.ok && (d.error === 'invalid_grant' || datos.refresh_token && ['invalid_client', 'unauthorized_client'].includes(d.error))) throw new SinSesion(); // lo segundo pasa si Enganxa se registra de nuevo
  if (!r.ok || !d.access_token || !d.refresh_token) { console.error('permiso', r.status, d.error); throw new Fallo('Zernio no completó la conexión. Inténtalo de nuevo.', 502); }
  return {c: env.CLIENTE, a: d.access_token, r: d.refresh_token, p: d.scope, vence: Date.now() + (d.expires_in || 3600) * 1e3, hasta: Date.now() + MES * 1e3};
}
async function entrar(p, env, url) {
  if (!env.CLIENTE || !env.SECRETO || !env.LLAVE) return ir('/?aviso=apagado');
  const estado = azar(24), ver = azar(48);
  // Sin «scope» Zernio ofrece todos los permisos con los que se registró Enganxa.
  const q = new URLSearchParams({response_type: 'code', client_id: env.CLIENTE, redirect_uri: url.origin + '/vuelta', state: estado, code_challenge: await huella(ver), code_challenge_method: 'S256'});
  return ir(`${env.ZERNIO_WEB || 'https://zernio.com'}/oauth/authorize?${q}`, poner(PASO, await cerrar(env, 'paso', {estado, ver, hasta: Date.now() + 6e5}), 600));
}
async function vuelta(p, env, url) {
  const q = url.searchParams, paso = await abrir(env, 'paso', galleta(p, PASO)), fuera = poner(PASO, '', 0);
  if (!paso || q.get('state') !== paso.estado || q.get('iss') !== (env.ZERNIO_WEB || 'https://zernio.com')) return ir('/?aviso=caducado', fuera);
  if (!q.get('code')) return ir(`/?aviso=${q.get('error') === 'access_denied' ? 'negado' : 'fallo'}`, fuera);
  try {
    const s = await fichas(env, {grant_type: 'authorization_code', code: q.get('code'), redirect_uri: url.origin + '/vuelta', code_verifier: paso.ver}); s.n = azar(12);
    return ir('/?dentro', fuera, poner(SESION, await cerrar(env, 'sesion', s), MES));
  } catch { return ir('/?aviso=fallo', fuera); }
}

// ---------------------------------------------------------------- Zernio
const ERRORES = {
  duplicate_content: 'Ya mandaste este mismo video y texto a esa cuenta en las últimas 24 horas.',
  insufficient_permissions: 'Falta un permiso de Zernio. Sal, vuelve a entrar y acepta todos los permisos.',
  invalid_resource_state: 'Ya no se puede cambiar: se está publicando o ya se publicó.',
  payment_required: 'Zernio pide revisar tu plan o el pago en su web.',
};
['reconnect_required', 'account_disconnected', 'account_reconnect_required'].forEach(c => ERRORES[c] = 'Esa red se desconectó de Zernio. Vuelve a conectarla.');
async function pedir(c, ruta, {datos, metodo, idem, q, v1} = {}) {
  const u = `${c.env.ZERNIO_API || `https://api.zernio.com/${v1 ? 'v1' : 'v2'}`}${ruta}${q ? '?' + new URLSearchParams(q) : ''}`;
  const manda = () => fetch(u, {method: metodo || (datos ? 'POST' : 'GET'), headers: {authorization: `Bearer ${c.s.a}`, ...(datos && {'content-type': 'application/json'}), ...(idem && {'idempotency-key': idem})}, body: datos && JSON.stringify(datos)});
  let r;
  try { r = await manda(); if (r.status === 401 && !c.nueva) { await renovar(c); r = await manda(); } }
  catch (e) { if (e instanceof Fallo) throw e; throw new Fallo('No hay conexión con Zernio. Inténtalo de nuevo.', 502); }
  const d = await r.json().catch(() => ({}));
  if (r.ok) return d;
  const e = d.error && typeof d.error === 'object' ? d.error : {code: d.code, message: d.error}, texto = String(e.message || `código ${r.status}`).slice(0, 300);
  if (r.status === 401) throw new SinSesion();
  if (r.status === 409 && v1) throw new Fallo('Ya hay otra respuesta activa para ese video. Páusala o cámbiala antes de activar esta.', 409);
  if (ERRORES[e.code]) throw new Fallo(ERRORES[e.code], r.status === 402 ? 402 : 409);
  if (r.status === 402) throw new Fallo(ERRORES.payment_required, 402);
  if (r.status === 403) throw new Fallo(ERRORES.insufficient_permissions, 403);
  if (r.status === 404) throw new Fallo('Eso ya no está en Zernio. Recarga la página.', 404);
  if (r.status === 429 || r.status >= 500 || r.status === 408 || r.status === 425) throw new Fallo('Zernio pide esperar un momento. Inténtalo de nuevo.', 503);
  throw new Fallo(`Zernio no lo aceptó: ${texto}`);
}
async function renovar(c) { const {p, n} = c.s; c.s = await fichas(c.env, {grant_type: 'refresh_token', refresh_token: c.s.r}); c.s.p ||= p; c.s.n = n; c.nueva = true; }
async function todo(c, ruta, q, paginas) {
  const l = []; let cursor;
  do { const d = await pedir(c, ruta, {q: {...q, ...(cursor && {cursor})}}); l.push(...(d.data || [])); cursor = d.pagination?.nextCursor; } while (cursor && --paginas > 0);
  return l;
}
const cuentas = async c => (await todo(c, '/accounts', {platforms: 'instagram,tiktok', limit: 100}, 5)).filter(x => REDES[x.platform] && x.id)
  .map(x => ({id: String(x.id), red: x.platform, usuario: String(x.username || x.displayName || ''), bien: x.status === 'connected' && !x.needsReconnection && x.isEnabled !== false, perfil: String(x.profileId || '')}));
const web = u => /^https:\/\//.test(u || '') ? u : '';
function ficha(p) {
  const v = p.mediaItems?.find(m => m.type === 'video') || p.mediaItems?.[0];
  return {id: p.id, estado: p.status, texto: p.content || '', cuando: p.scheduledFor || null, foto: web(v?.thumbnail) || (v?.type === 'image' ? web(v.url) : ''), video: v?.type === 'video' ? web(v.url) : '',
    destinos: (p.platforms || []).map(d => ({red: d.platform, usuario: d.username || d.displayName || '', estado: d.status, enlace: web(d.platformPostUrl), error: String(d.error?.message || '').slice(0, 300), prueba: !!d.platformOptions?.trialParams}))};
}

const id = (x, que = 'Publicación desconocida.') => { if (!/^[\w-]{1,80}$/.test(x)) throw new Fallo(que); return x; };
// Zernio publica en el acto lo que llega con la hora vencida: por eso se pide un margen.
const fecha = x => { const t = Date.parse(x); if (!/Z$/.test(x) || !(t > Date.now() + 9e4 && t < Date.now() + 366 * 864e5)) throw new Fallo('Elige una hora con al menos 2 minutos de margen y a menos de un año.'); return new Date(t).toISOString(); };
function texto(t) {
  t = String(t ?? '').replace(/\r\n/g, '\n').trim();
  if (t.length > 2200) throw new Fallo(`El texto tiene ${t.length} caracteres y el máximo es 2.200.`);
  if ((t.match(/#[\p{L}\p{N}_]+/gu) || []).length > 30) throw new Fallo('Instagram admite 30 hashtags como máximo.');
  if ((t.match(/(?<![\p{L}\p{N}_])@[\w.]+/gu) || []).length > 20) throw new Fallo('Instagram admite 20 menciones como máximo.');
  return t;
}
const cuando = d => d.que === 'ahora' ? {publishNow: true} : d.que === 'borrador' ? {isDraft: true} : d.que === 'programar' ? {scheduledFor: fecha(String(d.cuando))} : (() => { throw new Fallo('Elige qué hacer con el video.'); })();

// ---------------------------------------------------------------- respuestas automáticas
// Van por la v1 de Zernio: es el mismo servicio, pero documenta todos los campos. Mismas reglas que analizador/respuestas.py.
const RUTA = '/comment-automations', cosa = x => RUTA + '/' + id(x, 'Respuesta desconocida.');
const fuera = t => String(t || '').replace(/\{\{\s*first_name\s*\}\}/g, '{nombre}'), dentro = t => t.replace(/\{\s*nombre\s*\}/gi, '{{first_name}}');
const sigue = a => a.audience?.followerStatus === 'follower';
const orden = x => Array.isArray(x) ? x.map(orden) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, orden(x[k])])) : x;
const marca = a => { const {stats, updatedAt, ...x} = a; return huella(JSON.stringify(orden(x))); }; // cambia si alguien toca la configuración; las cifras no cuentan
// Si el formulario puede enseñarla entera. Lo montado en zernio.com con más piezas se cambia allí.
function sencilla(a) {
  const bs = a.buttons || [], au = a.audience || {}, rep = a.repeatPolicy?.mode ?? (typeof a.repeatPolicy === 'string' ? a.repeatPolicy : null), vacio = v => !v || Array.isArray(v) && !v.length || typeof v === 'object' && !Object.keys(v).length;
  return !!REDES[a.platform] && [undefined, null, 'comment'].includes(a.trigger) && a.targetType !== 'ad' && a.matchMode === 'word' && a.keywords?.length > 0 && bs.length <= 1 && bs.every(b => b.type === 'url')
    && ['template', 'quickReplies', 'dmMedia', 'excludeKeywords', 'dmMessageVariations', 'postId', 'typoTolerance', 'clickTag', 'dmDelaySeconds', 'commentReplyDelaySeconds', 'dedupeSameTextHours'].every(k => vacio(a[k]))
    && Object.values(a.actions || {}).every(vacio) && [null, 'once'].includes(rep) && (a.platform === 'tiktok' || [undefined, null, 'after_dm'].includes(a.publicReplyPolicy))
    && !au.minFollowerCount && !au.tapToUnlock && !au.gateEveryone && (sigue(a) ? au.whenUnknown === 'verify' : [undefined, null, 'any'].includes(au.followerStatus));
}
function verResp(a, cs) {
  const c = cs.find(x => x.id === String(a.accountId)), b = a.buttons?.[0] || {}, s = a.stats || {};
  return {id: String(a.id || ''), nombre: String(a.name || 'Sin nombre'), cuenta: String(a.accountId || ''), red: String(a.platform || ''), usuario: c?.usuario || '', bien: !!c?.bien, activa: a.isActive === true, palabras: (a.keywords || []).map(String),
    video: String(a.platformPostId || ''), titulo: String(a.postTitle || ''), mensaje: fuera(a.dmMessage), boton: String(b.title || ''), enlace: String(b.url || ''), publicas: [a.commentReply, ...(a.commentReplyVariations || [])].filter(Boolean).map(fuera),
    en_dm: a.alsoMatchInDms === true, seguir: sigue(a), aviso_seguir: fuera(a.followGate?.message), editable: sencilla(a), cifras: {comentarios: s.triggered || 0, enviados: s.dmsSent || 0, fallidos: s.dmsFailed || 0, vistos: s.read || 0, clics: s.uniqueClicks || 0}};
}
const sinTilde = t => t.normalize('NFD').replace(/[\u0301\u0308]/g, '').normalize('NFC');
function cuerpo(d, red, antes) {
  const txt = k => String(d[k] ?? '').trim(), ya = antes?.keywords || [], ps = [];
  for (let p of txt('palabras').split(/[,\n]/)) {
    p = p.trim().replace(/\s+/g, ' ').toLowerCase();
    for (const x of [p, p.length > 3 && !ya.includes(p) ? sinTilde(p) : '']) if (x && !ps.includes(x)) ps.push(x); // mucha gente comenta «guia» sin tilde; «sí» y «si» no son lo mismo
  }
  if (!ps.length) throw new Fallo('Escribe al menos una palabra clave.');
  if (ps.length > 30 || ps.some(p => p.length < 2 || p.length > 40)) throw new Fallo('Cada palabra clave necesita entre 2 y 40 letras, con un máximo de 30 palabras.');
  const publicas = txt('publicas').split('\n').map(x => dentro(x.trim())).filter(Boolean), tope = red === 'tiktok' ? 150 : 300;
  if (publicas.length > 6 || publicas.some(x => x.length > tope)) throw new Fallo(`Pon como mucho 6 respuestas públicas, de hasta ${tope} caracteres cada una.`);
  const video = txt('video'); if (video && !/^[\w-]{5,80}$/.test(video)) throw new Fallo('Elige el video de la lista.');
  const f = {name: (txt('nombre') || ps[0][0].toUpperCase() + ps[0].slice(1)).slice(0, 80), keywords: ps, matchMode: 'word', platformPostId: video || null, postTitle: video && txt('titulo').slice(0, 120) || null, commentReply: publicas[0] || '', commentReplyVariations: publicas.slice(1)};
  if (red === 'tiktok') { // TikTok no deja mandar un privado a quien comenta
    if (!publicas.length) throw new Fallo('En TikTok solo se puede responder en público: escribe al menos una respuesta.');
    return f;
  }
  const msj = dentro(txt('mensaje')), boton = txt('boton'), enlace = txt('enlace'), max = boton ? 640 : 1000;
  if (!msj) throw new Fallo('Escribe el mensaje privado.');
  if (!boton !== !enlace) throw new Fallo('El botón necesita un texto y un enlace.');
  if (enlace) {
    const u = /\s/.test(enlace) || enlace.length > 1000 ? null : URL.parse(enlace);
    if (u?.protocol !== 'https:' || !u.hostname.includes('.')) throw new Fallo('El enlace del botón tiene que empezar por https://');
    if (boton.length > 20) throw new Fallo('El texto del botón admite 20 caracteres.');
  }
  if (msj.length > max) throw new Fallo(`El mensaje admite ${max} caracteres${boton ? ' cuando lleva botón' : ''}.`);
  const seguir = d.seguir === true, aviso = dentro(txt('aviso_seguir')) || 'Para enviártelo, sígueme primero y luego pulsa el botón.', pedia = !!antes && sigue(antes), puerta = antes?.followGate || {};
  if (aviso.length > 640) throw new Fallo('El aviso para seguirte admite 640 caracteres.');
  Object.assign(f, {dmMessage: msj, buttons: boton ? [{type: 'url', title: boton, url: enlace}] : [], alsoMatchInDms: d.en_dm === true});
  if (seguir !== pedia || !antes) f.audience = seguir ? {followerStatus: 'follower', whenUnknown: 'verify'} : {followerStatus: 'any'};
  if (seguir && !pedia) f.followGate = {message: aviso, notFollowingMessage: aviso, buttonLabel: 'Ya te sigo', profileButtonLabel: 'Ver perfil'};
  else if (seguir && txt('aviso_seguir') && aviso !== puerta.message) f.followGate = {...puerta, message: aviso, ...(puerta.notFollowingMessage === puerta.message && {notFollowingMessage: aviso})}; // los demás textos que tenía en Zernio se respetan
  return f;
}
const exige = (c, p, t) => { if (c.s.p && !c.s.p.split(' ').includes(p)) throw new Fallo(t + ' Vuelve a entrar y déjalo marcado.', 403); };
const mensajes = c => exige(c, 'messaging:write', 'Para usar las respuestas falta el permiso de mensajes.');
async function unaResp(c, x) { const a = (await pedir(c, cosa(x), {v1: true})).automation; if (!a?.id) throw new Fallo('Zernio no devolvió esa respuesta.', 502); return a; }
const ESTADO = {sent: 'Enviado', failed: 'No se envió', skipped: 'Omitido', gated: 'Espera que te siga', pending: 'En cola'};
const espera = ms => new Promise(ok => setTimeout(ok, ms));

// ---------------------------------------------------------------- la IA y el Apify de cada persona
// Sus claves viajan cifradas en cookies que la página no puede leer y van atadas a su sesión («n»): si entra otra persona, no le sirven.
const MODELOS = {rapida: '~anthropic/claude-haiku-latest', normal: '~anthropic/claude-sonnet-latest', mejor: '~anthropic/claude-opus-latest'};
const deSesion = async s => (await huella('sesion:' + s.n)).slice(0, 16); // dice de qué sesión sale una petición, sin revelar nada
const LIBRES = ['ia', 'ia_salir', 'apify_conectar', 'apify_salir', 'apify_lanzar', 'apify_ver']; // no hablan con Zernio: no renuevan su permiso ni esperan turno
const orIA = env => env.OPENROUTER || 'https://openrouter.ai';
async function clave(c, cual, uso) { const d = c.s?.n && await abrir(c.env, uso, galleta(c.p, cual)); return d && d.n === c.s.n ? d.k : ''; }
const guardarClave = async (c, cual, uso, k) => poner(cual, await cerrar(c.env, uso, {k, n: c.s.n, hasta: Date.now() + MES * 1e3}), MES);
const DESTINOS = ['ideas', 'guiones', 'chat', 'editor'];
const OIDO = 'microsoft/mai-transcribe-2.5', MAX_OIDO = 1e7; // da el segundo de cada palabra: unos 0,002 $ por minuto (25-12-2026)
async function sesion(p, env) { const s = env.LLAVE ? await abrir(env, 'sesion', galleta(p, SESION)) : null; return s?.c === env.CLIENTE ? s : null; }
async function iaEntrar(p, env, url) {
  const s = await sesion(p, env), a = DESTINOS.includes(url.searchParams.get('a')) ? url.searchParams.get('a') : 'ideas'; if (!s?.n) return ir('/?aviso=caducado');
  const estado = azar(24), ver = azar(48), q = new URLSearchParams({callback_url: url.origin + '/ia/vuelta', code_challenge: await huella(ver), code_challenge_method: 'S256', state: estado, key_label: 'Enganxa', limit: '5'});
  return ir(`${orIA(env)}/auth?${q}`, poner(PASO_IA, await cerrar(env, 'paso-ia', {estado, ver, a, n: s.n, hasta: Date.now() + 9e5}), 900));
}
async function iaVuelta(p, env, url) {
  const q = url.searchParams, s = await sesion(p, env), paso = await abrir(env, 'paso-ia', galleta(p, PASO_IA)), fin = poner(PASO_IA, '', 0), a = paso?.a || 'ideas';
  if (!s?.n || paso?.n !== s.n) return ir('/?ia=caducada#' + a, fin);
  if (!q.get('code')) return ir('/?ia=negada#' + a, fin);
  if (q.get('state') !== paso.estado) return ir('/?ia=caducada#' + a, fin);
  try {
    const r = await fetch(`${orIA(env)}/api/v1/auth/keys`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({code: q.get('code'), code_verifier: paso.ver, code_challenge_method: 'S256'})}), d = await r.json();
    if (!r.ok || typeof d.key !== 'string' || !d.key) throw new Error(String(r.status));
    return ir('/?ia=lista#' + a, fin, await guardarClave({env, s}, IA, 'ia', d.key));
  } catch (e) { console.error('ia', e?.message); return ir('/?ia=fallo#' + a, fin); }
}
const preguntar = (c, k, datos) => aOpenRouter(c, k, 'chat/completions', 'application/json', JSON.stringify(datos));
async function aOpenRouter(c, k, ruta, tipo, body) {
  let r; try { r = await fetch(`${orIA(c.env)}/api/v1/${ruta}`, {method: 'POST', headers: {authorization: `Bearer ${k}`, 'content-type': tipo}, body}); }
  catch { throw new Fallo('No hay conexión con OpenRouter. Inténtalo de nuevo.', 502); }
  if (r.ok) return r;
  const t = String((await r.json().catch(() => ({}))).error?.message || `código ${r.status}`).slice(0, 240);
  if (r.status === 401) { c.galletas.push(poner(IA, '', 0)); throw new Fallo('OpenRouter ya no acepta el permiso de tu IA. Vuelve a conectarla.', 424); }
  if (r.status === 402) throw new Fallo('Tu cuenta de OpenRouter no tiene saldo suficiente o llegó a su tope. Añade saldo en openrouter.ai y repite.', 402);
  if (r.status === 403) throw new Fallo(`OpenRouter no dejó hacer la petición: ${t}`, 409);
  if (r.status === 429 || r.status >= 500 || r.status === 408) throw new Fallo('La IA está saturada ahora. Espera un minuto y repite.', 503);
  throw new Fallo(`La IA no aceptó la petición: ${t}`);
}

// La voz de una toma, tal como la manda el navegador (WAV), pasa a OpenRouter sin guardarse.
async function oir(c, peso) {
  const k = await clave(c, IA, 'ia'); if (!k) throw new Fallo('Conecta tu IA para seguir.', 424);
  if (!c.p.body || !(peso > 44 && peso <= MAX_OIDO)) throw new Fallo('Son demasiados datos.', 413);
  const b = 'enganxa' + azar(18), campo = (n, v) => `--${b}\r\ncontent-disposition: form-data; name="${n}"\r\n\r\n${v}\r\n`, t = new TextEncoder();
  const antes = t.encode(campo('model', OIDO) + campo('response_format', 'verbose_json') + campo('timestamp_granularities[]', 'word') + `--${b}\r\ncontent-disposition: form-data; name="file"; filename="voz.wav"\r\ncontent-type: audio/wav\r\n\r\n`), luego = t.encode(`\r\n--${b}--\r\n`);
  const {readable, writable} = new FixedLengthStream(antes.length + peso + luego.length);
  (async () => { const w = writable.getWriter(); await w.write(antes); w.releaseLock(); await c.p.body.pipeTo(writable, {preventClose: true}); const z = writable.getWriter(); await z.write(luego); await z.close(); })().catch(() => {});
  const d = await (await aOpenRouter(c, k, 'audio/transcriptions', `multipart/form-data; boundary=${b}`, readable)).json(), ws = Array.isArray(d.words) ? d.words : [];
  if (!ws.length && String(d.text || '').trim()) throw new Fallo('La transcripción llegó sin los tiempos de cada palabra. Inténtalo de nuevo.', 502);
  return {palabras: ws.slice(0, 5000).map(w => ({t: String(w.word ?? w.text ?? '').slice(0, 80), a: +w.start, b: +w.end})).filter(w => w.t && w.a >= 0 && w.b >= w.a), gasto: num(d.usage?.cost)};
}

// Apify: precio por resultado del plan gratis (25-12-2026) y un tope de gasto en cada búsqueda.
const ACTOR = {tiktok: 'clockworks~tiktok-scraper', hashtag: 'apify~instagram-hashtag-scraper', reels: 'apify~instagram-reel-scraper'};
const usuario = x => { const u = String(x || '').trim().replace(/^(https?:\/\/)?(www\.)?(instagram|tiktok)\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0].toLowerCase(); if (!/^[\w.]{1,30}$/.test(u)) throw new Fallo('Escribe un usuario, por ejemplo @nombre.'); return u; };
function encargo(d) {
  const sin = {shouldDownloadVideos: false, shouldDownloadCovers: false}, red = REDES[d.red] ? d.red : '';
  if (d.que === 'ideas' && red) {
    const q = String(d.consulta || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60); if (!q) throw new Fallo('Falta qué buscar.');
    return red === 'tiktok' ? {actor: ACTOR.tiktok, max: 20, tope: .11, datos: {searchQueries: [q], searchSection: '/video', resultsPerPage: 20, videoSearchDateFilter: 'PAST_MONTH', downloadSubtitlesOptions: 'NEVER_DOWNLOAD_SUBTITLES', ...sin}}
      : {actor: ACTOR.hashtag, max: 20, tope: .06, datos: {hashtags: [q], keywordSearch: true, resultsType: 'posts', resultsLimit: 20}};
  }
  if (d.que === 'perfil') return {actor: ACTOR.tiktok, max: 30, tope: .13, datos: {profiles: [usuario(d.usuario)], resultsPerPage: 30, excludePinnedPosts: true, downloadSubtitlesOptions: 'NEVER_DOWNLOAD_SUBTITLES', ...sin}};
  if (d.que === 'voz' && red) {
    const l = [...new Set(Array.isArray(d.enlaces) ? d.enlaces : [])], vale = red === 'tiktok' ? /^https:\/\/www\.tiktok\.com\/@[\w.-]+\/video\/\d+/ : /^https:\/\/www\.instagram\.com\/(?:[\w.]+\/)?(?:reel|p)\/[\w-]+/;
    if (!l.length || l.length > 12 || !l.every(x => typeof x === 'string' && vale.test(x))) throw new Fallo('No hay videos que se puedan transcribir.');
    const tope = Math.round((l.length * .06 + .01) * 100) / 100;
    return red === 'tiktok' ? {actor: ACTOR.tiktok, max: l.length, tope, datos: {postURLs: l, resultsPerPage: 1, downloadSubtitlesOptions: 'DOWNLOAD_AND_TRANSCRIBE_VIDEOS_WITHOUT_SUBTITLES', ...sin}}
      : {actor: ACTOR.reels, max: l.length, tope, datos: {username: l, resultsLimit: 1, includeTranscript: true}};
  }
  throw new Fallo('Búsqueda desconocida.');
}
async function apify(c, ruta, {k, datos, q} = {}) {
  k ||= await clave(c, APIFY, 'apify'); if (!k) throw new Fallo('Conecta tu Apify para hacer esto.', 424);
  let r; try { r = await fetch(`${c.env.APIFY || 'https://api.apify.com/v2'}${ruta}${q ? '?' + new URLSearchParams(q) : ''}`, {method: datos ? 'POST' : 'GET', redirect: 'manual', headers: {authorization: `Bearer ${k}`, ...(datos && {'content-type': 'application/json'})}, body: datos && JSON.stringify(datos)}); }
  catch { throw new Fallo('No hay conexión con Apify. Inténtalo de nuevo.', 502); }
  const d = await r.json().catch(() => null); if (r.ok && d) return d;
  const t = String(d?.error?.message || `código ${r.status}`).slice(0, 240);
  if (r.status === 401) { c.galletas.push(poner(APIFY, '', 0)); throw new Fallo('Apify no acepta el token. Vuelve a pegarlo.', 424); }
  if (r.status === 429 || r.status >= 500) throw new Fallo('Apify pide esperar un momento. Inténtalo de nuevo.', 503);
  throw new Fallo(`Apify no dejó hacer la búsqueda: ${t}`, 409);
}
const saldo = d => ({tope: d.data?.limits?.maxMonthlyUsageUsd ?? null, uso: d.data?.current?.monthlyUsageUsd ?? null});
const num = x => typeof x === 'number' && x >= 0 ? x : null;
// Los subtítulos llegan con marcas de tiempo: solo interesa lo que se dice.
const sinTiempos = t => { let antes = ''; return String(t).replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.replace(/<[^>]*>/g, '').trim()).filter(l => l && !/^(WEBVTT|NOTE|Kind:|Language:|\d+$)/.test(l) && !l.includes('-->')).filter(l => l !== antes && (antes = l)).join(' '); };
async function vozTikTok(c, x, k) {
  const ls = x.videoMeta?.subtitleLinks || [], u = x.videoMeta?.transcriptionLink || (ls.find(l => l.source === 'ASR') || ls[0])?.downloadLink;
  if (!URL.canParse(u) || new URL(u).origin !== new URL(c.env.APIFY || 'https://api.apify.com').origin) return ''; // el token no sale hacia otro sitio
  const r = await fetch(u, {redirect: 'manual', headers: {authorization: `Bearer ${k}`}}).catch(() => null); return r?.ok ? sinTiempos((await r.text()).slice(0, 6e4)).slice(0, 5000) : '';
}
function normal(x) {
  if (!x || x.error) return null;
  const tt = 'webVideoUrl' in x, u = web(tt ? x.webVideoUrl : x.url), t = tt ? Date.parse(x.createTimeISO || '') || x.createTime * 1e3 : Date.parse(x.timestamp || '');
  if (!/^https:\/\/www\.(tiktok|instagram)\.com\//.test(u)) return null;
  return {red: tt ? 'tiktok' : 'instagram', id: String(x.id || u), enlace: u, pedido: web(x.submittedVideoUrl || x.inputUrl), autor: String((tt ? x.authorMeta?.name : x.ownerUsername) || ''), texto: String((tt ? x.text : x.caption) || '').slice(0, 400), cuando: t ? new Date(t).toISOString() : null,
    vistas: num(tt ? x.playCount : x.videoPlayCount ?? x.igPlayCount), likes: num(tt ? x.diggCount : x.likesCount), comentarios: num(tt ? x.commentCount : x.commentsCount), compartidos: num(x.shareCount), guardados: num(x.collectCount), dura: num(tt ? x.videoMeta?.duration : x.videoDuration), voz: String(x.transcript || '').slice(0, 5000)};
}

const API = {
  async ia_estado(c) {
    const k = await clave(c, IA, 'ia'), a = await clave(c, APIFY, 'apify');
    const [cs, ps, d, s] = await Promise.all([cuentas(c), pedir(c, '/profiles', {q: {limit: 100}}).then(r => r.data || [], e => { if (e instanceof SinSesion) throw e; return []; }), k ? fetch(`${orIA(c.env)}/api/v1/key`, {headers: {authorization: `Bearer ${k}`}}).then(async r => r.status === 401 ? 401 : r.ok ? (await r.json()).data : {}).catch(() => ({})) : null, a ? apify(c, '/users/me/limits', {k: a}).then(saldo, e => e.codigo === 424 ? null : {}) : null]);
    if (d === 401) c.galletas.push(poner(IA, '', 0));
    const hex = k && [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(k)))].map(b => b.toString(16).padStart(2, '0')).join('');
    const perfil = cs.map(x => x.perfil).filter(Boolean).sort()[0]; // separa lo guardado de cada persona; sin redes conectadas vale su perfil de Zernio y, si no, su sesión
    const corta = async t => (await huella('quien:' + t)).slice(0, 16), todos = [...new Set([...cs.map(x => x.perfil), ...ps.map(x => String(x.id || ''))])].filter(Boolean);
    return {quien: await corta(perfil || String((ps.find(x => x.isDefault) || ps[0])?.id || '') || 'n:' + c.s.n), mios: await Promise.all([...todos, 'n:' + c.s.n].map(corta)), sesion: await deSesion(c.s), cuentas: cs, ia: d && d !== 401 ? {gastado: num(d.usage), tope: num(d.limit), queda: num(d.limit_remaining), enlace: `https://openrouter.ai/keys/${hex}`} : null, apify: s};
  },
  async ia_salir(c) { c.galletas.push(poner(IA, '', 0)); return {}; },
  // Enganxa solo pasa la pregunta a OpenRouter con la clave de la persona y devuelve la respuesta según llega.
  async ia(c, d) {
    const k = await clave(c, IA, 'ia'); if (!k) throw new Fallo('Conecta tu IA para seguir.', 424);
    if (d.web) {
      const q = String(d.web.consulta || '').slice(0, 300), doms = (Array.isArray(d.web.dominios) ? d.web.dominios : []).filter(x => /^[a-z0-9.-]{4,60}$/.test(x)).slice(0, 5); if (!q) throw new Fallo('Falta qué buscar.');
      const r = await (await preguntar(c, k, {model: MODELOS.rapida, stream: false, max_completion_tokens: 1200, messages: [{role: 'user', content: `Haz una sola búsqueda web con esta consulta exacta y responde citando todos los resultados, una línea por cada uno: ${q}`}],
        tools: [{type: 'openrouter:web_search', parameters: {engine: 'exa', max_results: 10, max_total_results: 10, max_uses: 1, max_characters: 1200, ...(doms.length && {allowed_domains: doms})}}]})).json(), vistos = new Set();
      const citas = (r.choices?.[0]?.message?.annotations || []).map(a => a.url_citation || a).filter(a => web(a.url) && !vistos.has(a.url) && vistos.add(a.url)).slice(0, 12).map(a => ({url: a.url, titulo: String(a.title || '').slice(0, 200), texto: String(a.content || '').slice(0, 1200)}));
      return {citas, gasto: num(r.usage?.cost)};
    }
    if (!Array.isArray(d.mensajes) || !d.mensajes.length || !Object.hasOwn(MODELOS, d.modelo)) throw new Fallo('Petición no válida.');
    const h = Array.isArray(d.herramientas) ? d.herramientas.filter(x => x?.type === 'function').slice(0, 12) : [];
    const r = await preguntar(c, k, {model: MODELOS[d.modelo], stream: true, max_completion_tokens: 12000, messages: d.mensajes, ...(h.length && {tools: h})});
    return new Response(r.body, {headers: {'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store'}});
  },
  async apify_conectar(c, d) {
    const k = String(d.clave || '').trim(); if (!/^[\x21-\x7e]{8,400}$/.test(k)) throw new Fallo('Eso no parece un token de Apify. Cópialo entero, sin espacios.'); if (!c.s.n) throw new Fallo('Recarga la página y repite.');
    const s = saldo(await apify(c, '/users/me/limits', {k})); c.galletas.push(await guardarClave(c, APIFY, 'apify', k)); return s;
  },
  async apify_salir(c) { c.galletas.push(poner(APIFY, '', 0)); return {}; },
  async apify_lanzar(c, d) {
    const e = encargo(d), r = await apify(c, `/acts/${e.actor}/runs`, {datos: e.datos, q: {maxTotalChargeUsd: e.tope, maxItems: e.max, timeout: 300}});
    if (!r.data?.id) throw new Fallo('Apify no confirmó la búsqueda. Mírala en tu cuenta de Apify antes de repetirla.', 502); return {id: r.data.id};
  },
  async apify_ver(c, d) {
    const k = await clave(c, APIFY, 'apify'), {data: r} = await apify(c, `/actor-runs/${id(d.id, 'Búsqueda desconocida.')}`, {k}); if (['READY', 'RUNNING', 'TIMING-OUT', 'ABORTING'].includes(r.status)) return {listo: false};
    const l = await apify(c, `/datasets/${id(r.defaultDatasetId)}/items`, {k, q: {clean: 'true', limit: 40}}), xs = Array.isArray(l) ? l.slice(0, 40) : [];
    if (d.voz) await Promise.all(xs.slice(0, 12).filter(x => x?.webVideoUrl).map(async x => { x.transcript = await vozTikTok(c, x, k); }));
    const videos = xs.map(normal).filter(Boolean); if (!videos.length && r.status !== 'SUCCEEDED') throw new Fallo('La búsqueda no terminó bien en Apify. Repítela dentro de un rato.', 409);
    return {listo: true, videos, gasto: num(r.usageTotalUsd)};
  },

  async respuestas(c) {
    mensajes(c); const cs = await cuentas(c);
    return {cuentas: cs, lista: ((await pedir(c, RUTA, {v1: true})).automations || []).filter(a => a?.id).map(a => verResp(a, cs))};
  },
  async respuesta(c, d) { mensajes(c); const a = await unaResp(c, d.id); return {...verResp(a, await cuentas(c)), huella: await marca(a)}; },
  async respuesta_videos(c, d) {
    const cu = (await cuentas(c)).find(x => x.id === d.cuenta); if (!cu) throw new Fallo('Elige una de tus cuentas.');
    if (d.traer) {
      const j = await pedir(c, `/accounts/${encodeURIComponent(cu.id)}/external-posts/syncs`, {datos: {}});
      for (let i = 0; j.id && i < 8 && !['succeeded', 'failed'].includes((await pedir(c, `/jobs/${encodeURIComponent(j.id)}`)).status); i++) await espera(1500);
    }
    const l = (await pedir(c, '/external-posts', {q: {accountId: cu.id, includeZernioPosts: 'true', limit: 50}})).data || [];
    return {videos: l.filter(p => p.platformPostId).map(p => ({id: String(p.platformPostId), titulo: String(p.content || 'Sin texto').trim().replace(/\s+/g, ' ').slice(0, 90), cuando: p.publishedAt || ''}))};
  },
  async respuesta_guardar(c, d) {
    mensajes(c); const isActive = d.activa === true; let r;
    if (d.id) {
      const a = await unaResp(c, d.id);
      if (!sencilla(a)) throw new Fallo('Esta respuesta tiene piezas que solo se pueden cambiar en zernio.com.');
      if (d.huella !== await marca(a)) throw new Fallo('Esta respuesta ha cambiado en Zernio mientras la editabas. Cierra y vuelve a abrirla.', 409);
      r = await pedir(c, cosa(d.id), {v1: true, metodo: 'PATCH', datos: {...cuerpo(d, a.platform, a), isActive}});
    } else {
      if (!/^[\w-]{20,40}$/.test(d.envio)) throw new Fallo('Vuelve a abrir la respuesta.');
      const cu = (await cuentas(c)).find(x => x.id === d.cuenta); if (!cu?.bien || !cu.perfil) throw new Fallo('Elige una cuenta conectada.');
      const datos = {...Object.fromEntries(Object.entries(cuerpo(d, cu.red)).filter(([, v]) => v !== null && v !== '' && !(Array.isArray(v) && !v.length))), profileId: cu.perfil, accountId: cu.id, isActive};
      r = await pedir(c, RUTA, {v1: true, datos, idem: await huella(d.envio + JSON.stringify(datos))});
    }
    return {avisos: (r.warnings || []).map(x => String(x?.message || x).slice(0, 300))};
  },
  async respuesta_activar(c, d) { mensajes(c); await pedir(c, cosa(d.id), {v1: true, metodo: 'PATCH', datos: {isActive: d.activa === true}}); return {}; },
  async respuesta_borrar(c, d) { mensajes(c); await pedir(c, cosa(d.id), {v1: true, metodo: 'DELETE'}).catch(e => { if (e.codigo !== 404) throw e; }); return {}; },
  async respuesta_actividad(c, d) {
    mensajes(c); const r = await pedir(c, cosa(d.id) + '/logs', {v1: true, q: {limit: 50}}), m = r.misses || {};
    return {filas: (r.logs || []).map(x => ({quien: String(x.commenterUsername || x.commenterName || 'alguien'), texto: String(x.commentText || '').slice(0, 200), estado: ESTADO[x.status] || 'Sin estado', mal: x.status === 'failed', error: String(x.error || x.commentReplyError || '').slice(0, 300), publica: x.commentReplyStatus === 'sent', clic: !!x.clickedAt, cuando: x.createdAt || ''})),
      sin_palabra: m.total || 0, dias: m.retentionDays || 0, ejemplos: (m.samples || []).map(x => String(x.commentText || '').slice(0, 120)).filter(Boolean).slice(0, 5)};
  },
  // Los videos propios de los últimos 300 días, o los reels de otra cuenta. Las comparaciones las hace el navegador.
  async metricas(c, d) {
    exige(c, 'analytics:read', 'Para ver las métricas falta el permiso de analítica.'); // con posts:read Zernio solo deja leer un dato suelto
    const cs = (await cuentas(c)).filter(x => x.bien).sort((x, y) => (y.red === 'instagram') - (x.red === 'instagram')), n = x => typeof x === 'number' ? x : null, dia = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
    if (d.usuario) { // de las ajenas Instagram solo da vistas, me gusta y comentarios, y solo si son profesionales
      const u = String(d.usuario).trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0].toLowerCase(), mia = cs.find(x => x.red === 'instagram');
      if (!/^[\w.]{1,30}$/.test(u)) throw new Fallo('Escribe un usuario de Instagram, por ejemplo @nombre.');
      if (!mia) throw new Fallo('Para mirar otras cuentas, conecta antes tu Instagram en el Calendario.');
      const l = []; let cursor;
      for (let i = 0; i < 3; i++) {
        const r = await pedir(c, `/accounts/${encodeURIComponent(mia.id)}/profile-lookups`, {q: {username: u, limit: 25, ...(cursor && {cursor})}}).catch(e => { throw e.codigo === 404 ? new Fallo(`Instagram no deja leer @${u}. Revisa el nombre: solo se pueden mirar cuentas públicas y profesionales (de creador o de empresa).`) : e; });
        l.push(...(r.media || [])); cursor = r.pagination?.nextCursor; if (!cursor) break;
      }
      return {cuentas: cs, red: 'instagram', usuario: u, ajena: true, reels: l.filter(m => m.mediaProductType === 'REELS' && typeof m.viewCount === 'number').map(m => ({id: String(m.id), enlace: web(m.permalink), texto: String(m.caption || '').slice(0, 200), cuando: m.timestamp ? String(m.timestamp).replace(/\+0000$/, 'Z') : null, vistas: m.viewCount, likes: n(m.likeCount), comentarios: n(m.commentsCount)}))};
    }
    const cu = cs.find(x => x.id === d.cuenta) || cs[0]; if (!cu) return {cuentas: [], reels: []};
    const tt = cu.red === 'tiktok', l = await todo(c, '/metrics/posts', {accountId: cu.id, include: 'post', syncStatus: 'synced', limit: 100, fromDate: dia(-300), toDate: dia(1)}, 2);
    return {cuentas: cs, cuenta: cu.id, red: cu.red, usuario: cu.usuario, reels: l.filter(x => (tt || x.post?.mediaProductType === 'REELS') && typeof x.metrics?.views === 'number').map(({post: p, metrics: m, ...x}) => ({id: String(x.platformPostId), enlace: web(x.platformPostUrl), texto: String(p?.content || '').slice(0, 200), cuando: x.publishedAt, dura: n(p?.videoDurationSeconds), prueba: !tt && p.isSharedToFeed === false,
      vistas: m.views, likes: n(m.likes), comentarios: n(m.comments), compartidos: n(m.shares), guardados: n(m.saves), vista: m.averageWatchTime ? Math.round(m.averageWatchTime / 100) / 10 : null, abandono: tt ? null : n(m.skipRate), entero: tt && m.completionRate ? m.completionRate * 100 : null}))};
  },
  async calendario(c, d) {
    const desde = new Date(d.desde), hasta = new Date(d.hasta);
    if (!(hasta - desde > 0 && hasta - desde < 62 * 864e5)) throw new Fallo('Mes desconocido.');
    const q = {platform: 'instagram,tiktok', fields: CAMPOS, limit: 100}, lee = (mas, n) => todo(c, '/posts', {...q, ...mas}, n);
    const cs = await cuentas(c); // la primera va sola: si hay que renovar el permiso, se renueva una vez
    const ls = await Promise.all([lee({fromDate: desde.toISOString(), toDate: hasta.toISOString()}, 3), lee({status: 'scheduled', sort: 'scheduled-asc'}, 2), lee({status: 'draft'}, 1), lee({status: 'failed'}, 1), lee({status: 'partial'}, 1)]);
    return {cuentas: cs, publicaciones: [...new Map(ls.flat().map(p => [p.id, ficha(p)])).values()]};
  },
  async cuentas(c) { return {cuentas: await cuentas(c)}; },
  async enlazar(c, d) {
    if (!Object.hasOwn(REDES, d.red)) throw new Fallo('Esa red no está disponible.');
    const ps = (await pedir(c, '/profiles', {q: {limit: 100}})).data || [], p = ps.find(x => x.isDefault) || ps[0];
    const r = await pedir(c, '/connections', {datos: {platform: d.red, ...(p && {profileId: p.id})}});
    if (!web(r.authUrl) && r.status !== 'connected') throw new Fallo('Zernio no devolvió la página para conectar. Inténtalo de nuevo.', 502);
    return {url: web(r.authUrl)};
  },
  async subida(c, d) {
    if (!TIPOS.includes(d.tipo)) throw new Fallo('Ese archivo no es un video MP4, MOV o WebM.');
    if (!(Number.isInteger(d.peso) && d.peso > 0 && d.peso <= 4e9)) throw new Fallo('El video pesa demasiado.');
    const r = await pedir(c, '/media/uploads', {datos: {filename: String(d.nombre || 'video').slice(-100), contentType: d.tipo, size: d.peso}, idem: azar(16)});
    const seguro = web(r.uploadUrl) || (c.env.ZERNIO_API && r.uploadUrl);
    if (!seguro) throw new Fallo('Zernio devolvió una dirección de subida que no es segura.', 502);
    return {id: r.id, url: seguro, puente: d.peso <= MAX_PUENTE ? await cerrar(c.env, 'puente', {url: seguro, tipo: d.tipo, peso: d.peso, hasta: Date.now() + 36e5}) : ''};
  },
  async subida_lista(c, d) {
    const r = await pedir(c, `/media/uploads/${encodeURIComponent(String(d.id).slice(0, 500))}/complete`, {metodo: 'POST'});
    if (!web(r.url)) throw new Fallo('Zernio no confirmó la subida. Inténtalo de nuevo.', 502);
    return {url: r.url};
  },
  // Una publicación por cuenta: cada una con su resultado. Repetir el mismo «envio» no crea otra.
  async publicar(c, d) {
    if (!/^[\w-]{20,40}$/.test(d.envio)) throw new Fallo('Vuelve a abrir la publicación.');
    if (!web(d.video)) throw new Fallo('Elige el video.');
    const cu = (await cuentas(c)).find(x => x.id === d.cuenta);
    if (!cu) throw new Fallo('Esa cuenta ya no está conectada. Recarga la página.');
    if (!cu.bien) throw new Fallo(`@${cu.usuario} se desconectó de Zernio. Vuelve a conectarla.`);
    if (!['', 'MANUAL', 'SS_PERFORMANCE'].includes(d.prueba || '')) throw new Fallo('Tipo de Reel desconocido.');
    const portada = Math.max(0, Math.min(9e5, Math.round(+d.portada || 0))), t = d.tiktok || {};
    if (cu.red === 'tiktok' && t.permiso !== true) throw new Fallo('TikTok exige que confirmes que viste el video y autorizas su publicación.');
    const ref = `enganxa-${d.envio}-${cu.id}`, momento = cuando(d), t2 = texto(d.texto);
    if (d.repite) { const ya = (await pedir(c, '/posts', {q: {externalId: ref, limit: 1}})).data?.[0]; 
      if (ya) { // el primer envío sí llegó: se avisa si lo que se pide ahora es otra cosa
        const igual = (ya.content || '') === t2 && (d.que === 'borrador' ? ya.status === 'draft' : ya.status !== 'draft' && (d.que === 'ahora' ? ya.status !== 'scheduled' : ya.status === 'scheduled' && Date.parse(ya.scheduledFor) === Date.parse(momento.scheduledFor)));
        return {id: ya.id, ya: true, distinta: !igual};
      }
    }
    const platformOptions = cu.red === 'tiktok'
      ? {privacyLevel: 'PUBLIC_TO_EVERYONE', allowComment: t.comentarios === true, allowDuet: t.duos === true, allowStitch: t.pegar === true, contentPreviewConfirmed: true, expressConsentGiven: true, videoCoverTimestampMs: portada}
      : {thumbOffset: portada, ...(d.prueba ? {trialParams: {graduationStrategy: d.prueba}} : {shareToFeed: true})};
    const datos = {externalId: ref, content: t2, mediaItems: [{type: 'video', url: d.video}], platforms: [{platform: cu.red, accountId: cu.id, platformOptions}], ...momento};
    const r = await pedir(c, '/posts', {datos, idem: await huella(JSON.stringify(datos))});
    if (!r.id) throw new Fallo('Zernio no confirmó la publicación. Pulsa otra vez: no se duplicará.', 502);
    return {id: r.id};
  },
  async cambiar(c, d) {
    const m = cuando(d);
    await pedir(c, `/posts/${id(d.id)}`, {metodo: 'PATCH', datos: {content: texto(d.texto), ...m, ...(d.que !== 'borrador' && {isDraft: false})}});
    return {};
  },
  async quitar(c, d) {
    const p = await pedir(c, `/posts/${id(d.id)}`).catch(e => { if (e.codigo === 404) return null; throw e; });
    if (!p) return {};
    if (['publishing', 'published'].includes(p.status)) throw new Fallo(ERRORES.invalid_resource_state, 409);
    await pedir(c, `/posts/${d.id}`, {metodo: 'DELETE'});
    return {};
  },
};

async function api(p, env, url) {
  // Solo la propia página puede pedir cosas en nombre de quien entró.
  if (p.headers.get('x-enganxa') !== '1' || p.headers.get('origin') !== url.origin) return di({error: 'Petición no permitida.'}, 403);
  const nombre = url.pathname.slice(5), c = {env, p, s: await sesion(p, env), nueva: false, galletas: []}, libre = LIBRES.includes(nombre); // sin sesión también si Enganxa se registró de nuevo en Zernio
  let r;
  try {
    if (!c.s) throw new SinSesion('Entra con Zernio para continuar.');
    const suya = p.headers.get('x-sesion'); if (suya && suya !== await deSesion(c.s)) throw new Fallo('En otra pestaña entró otra cuenta. Recarga la página.', 412);
    if (nombre === 'puente' && p.method === 'PUT') { // el video pasa por aquí solo si el navegador no puede mandarlo directo
      const v = await abrir(env, 'puente', p.headers.get('x-puente'));
      if (!v || !p.body || +p.headers.get('content-length') !== v.peso) throw new Fallo('La subida caducó. Inténtalo de nuevo.');
      const cuerpo = p.body.pipeThrough(new FixedLengthStream(v.peso)), s = await fetch(v.url, {method: 'PUT', headers: {'content-type': v.tipo}, body: cuerpo}).catch(() => null);
      if (!s?.ok) throw new Fallo('No se pudo subir el video a Zernio. Inténtalo de nuevo.', 502);
      return di({});
    }
    if (nombre === 'oir' && p.method === 'PUT') { r = di(await oir(c, +p.headers.get('content-length'))); return r; }
    if (p.method !== 'POST') return di({error: 'No existe.'}, 404);
    if (nombre === 'salir') {
      const v = await fetch(`${env.ZERNIO_WEB || 'https://zernio.com'}/api/oauth/revoke`, {method: 'POST', body: new URLSearchParams({token: c.s.r, client_id: env.CLIENTE, client_secret: env.SECRETO})}).catch(() => null);
      r = di({anulado: !!v?.ok}); for (const g of [SESION, IA, APIFY]) r.headers.append('set-cookie', poner(g, '', 0)); return r;
    }
    if (!Object.hasOwn(API, nombre)) return di({error: 'No existe.'}, 404);
    const max = nombre === 'ia' ? 2e6 : 2e4;
    if (!(+p.headers.get('content-length') <= max)) throw new Fallo('Son demasiados datos.', 413);
    const crudo = await p.text(); if (crudo.length > max) throw new Fallo('Son demasiados datos.', 413);
    let d; try { d = JSON.parse(crudo); } catch { throw new Fallo('Petición no válida.'); }
    if (!libre && c.s.vence < Date.now() + 12e4) await renovar(c);
    const antigua = !libre && !c.s.n; if (antigua) c.s.n = azar(12); // sesiones de antes de que hubiera IA
    const x = await API[nombre](c, d && typeof d === 'object' ? d : {}); r = x instanceof Response ? x : di(x);
    if (antigua && !c.nueva) r.headers.append('set-cookie', poner(SESION, await cerrar(env, 'sesion', c.s), MES));
  } catch (e) {
    if (!(e instanceof Fallo)) console.error(nombre, e?.message);
    r = di({error: e instanceof Fallo ? e.message : 'Algo falló en Enganxa. Inténtalo de nuevo.'}, e.codigo || 500);
    if (e instanceof SinSesion) { r.headers.append('set-cookie', poner(SESION, '', 0)); return r; }
  }
  if (c.nueva) { // se renueva la sesión y, con ella, el tiempo de las otras claves
    r.headers.append('set-cookie', poner(SESION, await cerrar(env, 'sesion', c.s), MES));
    if (!c.galletas.length) for (const [cual, uso] of [[IA, 'ia'], [APIFY, 'apify']]) { const k = await clave(c, cual, uso); if (k) r.headers.append('set-cookie', await guardarClave(c, cual, uso, k)); }
  }
  c.galletas.forEach(g => r.headers.append('set-cookie', g));
  return r;
}

const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' https: data: blob:; media-src https: blob:; connect-src 'self' https://*.r2.cloudflarestorage.com; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
export default {
  async fetch(p, env) {
    const url = new URL(p.url);
    if (url.pathname.startsWith('/api/')) return api(p, env, url);
    if (p.method !== 'GET' && p.method !== 'HEAD') return new Response('No permitido', {status: 405});
    if (url.pathname === '/entrar') return entrar(p, env, url);
    if (url.pathname === '/vuelta') return vuelta(p, env, url);
    if (url.pathname === '/ia/entrar') return iaEntrar(p, env, url);
    if (url.pathname === '/ia/vuelta') return iaVuelta(p, env, url);
    const a = await env.ASSETS.fetch(p), r = new Response(a.body, a);
    for (const [k, v] of [['content-security-policy', CSP], ['x-content-type-options', 'nosniff'], ['referrer-policy', 'no-referrer'], ['permissions-policy', 'camera=(), microphone=(), geolocation=()']]) r.headers.set(k, v);
    return r;
  },
};
