'use strict';
const $ = s => document.querySelector(s), vista = $('#vista'), caja = $('#editor');
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const recortar = (t, n) => t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, '') + '…';
const REDES = {instagram: 'Instagram', tiktok: 'TikTok'};
const ESTADOS = {draft: 'Borrador', pending_approval: 'Espera aprobación en Zernio', scheduled: 'Programado', publishing: 'Publicando', published: 'Publicado', partial: 'Salió en parte', failed: 'No se publicó', cancelled: 'Cancelado'};
const AVISOS = {negado: 'No diste permiso, así que Enganxa no se conectó.', caducado: 'La conexión tardó demasiado o se abrió en otra pestaña. Pulsa otra vez «Conectar con Zernio».', fallo: 'Zernio no completó la conexión. Inténtalo de nuevo.', apagado: 'La entrada todavía no está activa. Vuelve a probar más tarde.'};
const clase = p => ['failed', 'partial'].includes(p.estado) ? 'fallo' : ['draft', 'cancelled'].includes(p.estado) ? 'borrador' : p.estado === 'published' ? 'publicada' : 'viva';
const fija = p => ['publishing', 'published', 'pending_approval', 'partial'].includes(p.estado);
const conHora = p => p.cuando && p.estado !== 'draft';
const hora = s => new Date(s).toLocaleTimeString('es', {hour: '2-digit', minute: '2-digit'});
const dia = s => new Date(s).toLocaleDateString('es', {weekday: 'long', day: 'numeric', month: 'long'});
const local = s => { const d = new Date(s); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
const titulo = p => recortar((p.texto || 'Sin texto').replace(/\s+/g, ' '), 70);
let mes = new Date(new Date().getFullYear(), new Date().getMonth(), 1), datos = {cuentas: [], publicaciones: []}, actual = null, borrador = null, blob = '', carga = null, turno = 0, reloj = 0, meses = {}, pausa = 0, cargando = false;

function avisar(texto, mal) {
  const e = $('#estado'); e.hidden = !texto; e.className = mal ? 'mal' : ''; e.textContent = texto || ''; clearTimeout(reloj);
  if (mal) { const b = document.createElement('button'); b.textContent = 'Cerrar'; b.onclick = () => avisar(''); e.append(b); } else if (texto) reloj = setTimeout(() => avisar(''), 6000);
}
class Fuera extends Error {}
// De una en una, también entre pestañas: así dos no renuevan el permiso a la vez.
// «vale» descarta lo que esperaba turno y ya no hace falta.
const api = (ruta, d = {}, vale) => navigator.locks.request('enganxa', () => vale && !vale() ? null : llamar(ruta, d));
// Si se entra o se sale en una pestaña, las demás se recargan: no pueden seguir enseñando datos de otra cuenta.
const pestanas = new BroadcastChannel('enganxa'); pestanas.onmessage = () => location.reload();
async function llamar(ruta, d) {
  if (['publicar', 'cambiar', 'quitar'].includes(ruta)) meses = {}; // lo guardado de otros meses deja de valer
  let r;
  try { r = await fetch('/api/' + ruta, {method: 'POST', headers: {'x-enganxa': '1', ...Ia.cabecera(), 'content-type': 'application/json'}, body: JSON.stringify(d)}); }
  catch { throw Object.assign(new Error('No hay conexión. Comprueba tu internet e inténtalo de nuevo.'), {duda: true}); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Fuera(j.error); if (r.status === 412) throw new Fuera(Ia.OTRA);
  if (!r.ok) throw Object.assign(new Error(j.error || 'Algo falló. Inténtalo de nuevo.'), {duda: r.status >= 500});
  return j;
}
function fuera(texto, borrar) {
  if (borrar) Motor.vaciar().catch(() => {}); Editar.olvidar(borrar); Ia.fin(borrar); Chat.olvidar(); Ideas.olvidar(); Guiones.olvidar();
  localStorage.removeItem('dentro'); if (caja.open) caja.close(); datos = {cuentas: [], publicaciones: []}; meses = {}; clearTimeout(pausa); vista.innerHTML = '';
  vista.hidden = $('#salir').hidden = $('#secciones').hidden = true; turno++; $('#portada').hidden = $('#entrar').hidden = false; if (texto) avisar(texto, true);
}
const falla = e => { if (e instanceof Fuera) fuera(e.message); else if (e) avisar(e.message, true); };

// ---------------------------------------------------------------- calendario
const ficha = p => `<li class="pub">${p.foto ? `<img src="${esc(p.foto)}" alt="" loading="lazy">` : p.video ? `<video src="${esc(p.video)}#t=0.1" muted playsinline preload="metadata" aria-hidden="true"></video>` : '<span class="sin"></span>'}<div><h3>${esc(titulo(p))}</h3>
<p><b class="est ${clase(p)}">${ESTADOS[p.estado] || esc(p.estado)}</b> ${conHora(p) ? `${dia(p.cuando)} a las ${hora(p.cuando)}` : ''}</p>
<ul>${p.destinos.map(d => `<li>${d.red === 'instagram' && d.prueba ? 'Trial Reel' : REDES[d.red] || esc(d.red)}${d.usuario ? ` en @${esc(d.usuario)}` : ''}${d.enlace ? ` <a href="${esc(d.enlace)}" target="_blank" rel="noopener noreferrer">Ver publicado</a>` : ''}${d.error ? ` <span class="mal">${esc(d.error)}</span>` : ''}</li>`).join('')}</ul>
${fija(p) ? '' : `<div class="acc"><button data-pub="${esc(p.id)}">Cambiar</button><button class="no" data-quitar="${esc(p.id)}">Quitar</button></div>`}</div></li>`;
function rejilla(l) {
  const a = mes.getFullYear(), m = mes.getMonth(), huecos = (mes.getDay() + 6) % 7, dias = new Date(a, m + 1, 0).getDate(), hoy = new Date().toDateString();
  let h = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'].map(d => `<div class="dsem">${d}</div>`).join('') + '<div class="dia vacio"></div>'.repeat(huecos);
  for (let i = 1; i <= dias; i++) {
    const f = new Date(a, m, i).toDateString(), suyas = l.filter(p => conHora(p) && new Date(p.cuando).toDateString() === f).sort((x, y) => x.cuando < y.cuando ? -1 : 1);
    h += `<div class="dia${f === hoy ? ' hoy' : ''}"><span>${i}</span>${suyas.map(p => `<button class="${clase(p)}" ${fija(p) ? 'disabled' : `data-pub="${esc(p.id)}"`} title="${esc(ESTADOS[p.estado] || p.estado)}: ${esc(titulo(p))}">${hora(p.cuando)} ${esc(recortar(titulo(p), 24))}</button>`).join('')}</div>`;
  }
  return `<div class="cuadro">${h}</div>`;
}
function pintar() {
  const l = datos.publicaciones, cs = datos.cuentas, listo = cs.some(c => c.bien), porHora = (x, y) => x.cuando < y.cuando ? -1 : 1, grupo = (t, xs) => xs.length ? `<h2>${t}</h2><ul class="pubs">${xs.map(ficha).join('')}</ul>` : '';
  const delMes = l.filter(p => p.estado === 'published' && new Date(p.cuando).getMonth() === mes.getMonth() && new Date(p.cuando).getFullYear() === mes.getFullYear());
  vista.innerHTML = `<div class="fila"><h1>Calendario</h1><button class="${listo ? 'si' : ''}" data-nueva ${listo ? '' : 'disabled'}>Nueva publicación</button></div>
<div class="conexion"><div><p>${cs.length ? 'Publicas en:' : 'Conecta tu primera red para empezar.'}</p>${cs.length ? `<ul>${cs.map(c => `<li><strong>@${esc(c.usuario)}</strong> ${REDES[c.red]}${c.bien ? '' : ' <span class="mal">desconectada, vuelve a conectarla</span>'}</li>`).join('')}</ul>` : ''}</div>
<div class="acc">${Object.entries(REDES).map(([k, t]) => cs.some(c => c.red === k && c.bien) ? '' : `<button class="${listo ? '' : 'si'}" data-enlazar="${k}">Conectar ${t}</button>`).join('')}<button data-actualizar>Actualizar</button></div></div>
${grupo('Necesitan tu atención', l.filter(p => clase(p) === 'fallo'))}
<div class="mes"><button data-mes="-1" aria-label="Mes anterior">‹</button><h2>${mes.toLocaleDateString('es', {month: 'long', year: 'numeric'})}</h2><button data-mes="1" aria-label="Mes siguiente">›</button><span class="sub" role="status">${cargando ? 'Cargando…' : ''}</span></div>${rejilla(l)}
${grupo('Próximas', l.filter(p => clase(p) === 'viva').sort(porHora))}${grupo('Borradores', l.filter(p => clase(p) === 'borrador'))}${grupo('Publicadas este mes', delMes.sort(porHora).reverse())}`;
}
async function cargar() {
  if (seccion() !== 'calendario') return; // cambió de sección mientras se enviaba algo
  const yo = ++turno, cual = mes.toISOString();
  let r; try { r = await api('calendario', {desde: cual, hasta: new Date(mes.getFullYear(), mes.getMonth() + 1, 1).toISOString()}, () => yo === turno); }
  catch (e) { if (yo !== turno && !(e instanceof Fuera)) return; throw e; } finally { if (yo === turno) cargando = false; }
  if (yo !== turno) return; // se cambió de mes o de sección mientras llegaba
  const foco = document.activeElement?.dataset?.mes; datos = meses[cual] = r; mostrar(); pintar();
  if (foco) $(`[data-mes="${foco}"]`)?.focus();
}
// El mes cambia al instante con lo que ya se sabe; lo que falte llega después, y solo se pide el último si se pulsa varias veces.
function otroMes(n) {
  mes = new Date(mes.getFullYear(), mes.getMonth() + n, 1); turno++; cargando = true; clearTimeout(pausa);
  datos = meses[mes.toISOString()] || datos; pintar(); $(`[data-mes="${n}"]`)?.focus();
  pausa = setTimeout(() => cargar().catch(e => { if (!(e instanceof Fuera) && seccion() === 'calendario') pintar(); falla(e); }), 250);
}
const SECCIONES = {calendario: ['Calendario'], respuestas: ['Respuestas', Resp], metricas: ['Métricas', Medidas], ideas: ['Ideas', Ideas], guiones: ['Guiones', Guiones], chat: ['Chat', Chat], editor: ['Editor', Editar]};
const seccion = () => Object.hasOwn(SECCIONES, location.hash.slice(1)) ? location.hash.slice(1) : 'calendario';
function mostrar() {
  localStorage.setItem('dentro', '1'); $('#portada').hidden = $('#entrar').hidden = true; vista.hidden = $('#salir').hidden = $('#secciones').hidden = false;
  for (const a of document.querySelectorAll('#secciones a')) if (a.hash === '#' + seccion()) { a.setAttribute('aria-current', 'page'); const n = a.parentElement; n.scrollLeft = a.offsetLeft - n.offsetLeft - (n.clientWidth - a.offsetWidth) / 2; } else a.removeAttribute('aria-current');
}
async function ver() {
  const s = seccion(); if (s === 'calendario') return cargar();
  const yo = ++turno, h = await SECCIONES[s][1].pagina(() => yo === turno);
  if (yo === turno) { mostrar(); vista.innerHTML = h; }
}
// Al abrir una sección se ve enseguida dónde estás; si falla, se puede reintentar.
async function ir() {
  const [t] = SECCIONES[seccion()]; mostrar(); vista.innerHTML = `<h1>${t}</h1><p class="sub" role="status">Cargando…</p>`;
  const yo = turno + 1;
  try { await ver(); } catch (e) {
    if (e instanceof Fuera) return fuera(e.message); if (yo !== turno) return;
    vista.innerHTML = `<h1>${t}</h1><p>${esc(e.message)}</p>${/vuelve a entrar/i.test(e.message) ? '<a class="boton si" href="/entrar">Dar permiso en Zernio</a>' : '<button data-actualizar>Reintentar</button>'}`;
  }
}
window.addEventListener('hashchange', () => { if (vista.hidden) return; if (caja.open) caja.close(); ir(); });

// ---------------------------------------------------------------- publicación
const soltar = () => { if (blob) URL.revokeObjectURL(blob); blob = ''; carga?.abort(); carga = null; };
const abrir = (t, h) => { soltar(); caja.innerHTML = `<div class="dentro"><div class="arriba"><h2>${t}</h2><button type="button" data-cerrar>Cerrar</button></div>${h}<p id="fallo" class="mal" role="alert" hidden></p></div>`; if (!caja.open) caja.showModal(); };
const fallo = t => { const f = $('#fallo'); if (!f) return; f.hidden = !t; f.textContent = t || ''; if (t) f.scrollIntoView({block: 'nearest'}); };
const revisar = () => {
  const red = [...caja.querySelectorAll('[name=cuentas]:checked')].map(x => datos.cuentas.find(c => c.id === x.value)?.red);
  $('#de-tiktok').hidden = !red.includes('tiktok'); $('#de-instagram').hidden = !red.includes('instagram');
};
const cuandoEs = p => `<label>Día y hora<input type="datetime-local" name="cuando" value="${p && conHora(p) ? local(p.cuando) : ''}"></label>
<div class="acc"><button class="si" value="programar">Programar</button><button value="ahora">Publicar ahora</button>${!p || p.estado === 'draft' ? '<button value="borrador">Guardar borrador</button>' : ''}</div>`;
function nueva() {
  const cs = datos.cuentas.filter(c => c.bien); actual = null; borrador = {envio: crypto.randomUUID(), hechas: new Set(), dudosas: new Set(), video: ''};
  abrir('Nueva publicación', `<form id="publicar" class="editor"><div class="lado"><label>Video<input type="file" name="video" accept="video/mp4,video/quicktime,video/webm" required></label><video controls muted playsinline hidden></video><button type="button" data-portada hidden>Usar este fotograma de portada</button><p id="carga" class="sub" role="status"></p></div>
<div class="campos"><fieldset><legend>Dónde</legend>${cs.map((c, i) => `<label class="marca"><input type="checkbox" name="cuentas" value="${esc(c.id)}"${i ? '' : ' checked'}> @${esc(c.usuario)}, ${REDES[c.red]}</label>`).join('')}</fieldset>
<label>Texto<textarea name="texto" rows="6" maxlength="2200"></textarea></label>
<label id="de-instagram">Tipo en Instagram<select name="prueba"><option value="">Reel normal: lo ven tus seguidores</option><option value="MANUAL">Trial Reel: tú decides si pasa a tus seguidores</option><option value="SS_PERFORMANCE">Trial Reel: pasa solo a tus seguidores si funciona</option></select></label>
<label>Segundo de la portada<input type="number" name="portada" min="0" max="900" step="0.1" value="0"></label>
<fieldset id="de-tiktok" hidden><legend>En TikTok saldrá público. Permitir:</legend>${[['comentarios', 'Comentarios'], ['duos', 'Dúos'], ['pegar', 'Pegar (Stitch)']].map(([k, t]) => `<label class="marca"><input type="checkbox" name="${k}"> ${t}</label>`).join('')}
<label class="marca ancha"><input type="checkbox" name="permiso"> Vi el video y autorizo publicarlo en TikTok.</label><p class="sub">Al publicar aceptas la <a href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank" rel="noopener noreferrer">confirmación de uso de música</a> de TikTok.</p></fieldset>${cuandoEs()}</div></form>`);
  revisar();
}
function cambiar(p) {
  actual = p; borrador = null;
  abrir('Cambiar publicación', `<p class="sub">Para cambiar el video o la cuenta, quítala y crea otra.</p><form id="publicar" class="editor" style="grid-template-columns:1fr"><div class="campos"><label>Texto<textarea name="texto" rows="7" maxlength="2200">${esc(p.texto)}</textarea></label>${cuandoEs(p)}</div></form>`);
}
const medir = f => new Promise((ok, mal) => { const v = document.createElement('video'), u = URL.createObjectURL(f), fin = x => { clearTimeout(t); URL.revokeObjectURL(u); x(); }, t = setTimeout(() => fin(() => ok(null)), 15000); v.preload = 'metadata'; v.onloadedmetadata = () => fin(() => ok({dura: v.duration, ancho: v.videoWidth, alto: v.videoHeight})); v.onerror = () => fin(() => ok(null)); v.src = u; });
function mandar(url, f, cab, dice) {
  return new Promise((ok, mal) => {
    const x = carga = new XMLHttpRequest(); x.open('PUT', url); for (const k in cab) x.setRequestHeader(k, cab[k]);
    x.upload.onprogress = e => dice(Math.round(e.loaded / e.total * 100)); x.onload = () => x.status < 300 ? ok() : mal(new Error('No se pudo subir el video. Inténtalo de nuevo.'));
    x.onerror = () => mal(new Error('red')); x.onabort = () => mal(null); x.send(f);
  });
}
const tipoDe = f => f.type || ({mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/x-m4v', webm: 'video/webm'}[f.name.split('.').pop().toLowerCase()] || '');
async function subir(f) {
  const e = $('#carga'), dice = n => { e.textContent = n < 100 ? `Subiendo ${n} %` : 'Confirmando la subida…'; }; dice(0);
  const tipo = tipoDe(f), s = await api('subida', {nombre: f.name, tipo, peso: f.size});
  try { await mandar(s.url, f, {'content-type': tipo}, dice); }
  catch (x) {
    if (!x || x.message !== 'red') throw x;
    if (!s.puente) throw new Error('No se pudo subir el video. Si pesa más de 95 MB, prueba con una versión más ligera.');
    dice(0); await mandar('/api/puente', f, {'x-enganxa': '1', 'x-puente': s.puente, 'content-type': tipo}, dice).catch(y => { throw y && new Error('No se pudo subir el video. Comprueba tu internet e inténtalo de nuevo.'); });
  }
  return (await api('subida_lista', {id: s.id})).url;
}
async function enviar(form, que) {
  const f = new FormData(form), d = {que, texto: f.get('texto')}; fallo('');
  if (que === 'programar') {
    if (!f.get('cuando')) return fallo('Elige el día y la hora.');
    const t = new Date(f.get('cuando')); if (t < Date.now() + 12e4) return fallo('Elige una hora con al menos 2 minutos de margen, o pulsa «Publicar ahora».'); d.cuando = t.toISOString();
  }
  const cs = actual ? [] : datos.cuentas.filter(c => f.getAll('cuentas').includes(c.id)), v = form.video?.files[0];
  if (!actual) {
    if (!cs.length) return fallo('Elige dónde publicar.');
    if (cs.some(c => c.red === 'tiktok') && !f.has('permiso')) return fallo('Marca la autorización de TikTok para publicarlo allí.');
  }
  if (que === 'ahora' && !confirm(actual ? '¿Publicar ahora?' : `¿Publicar ahora en ${cs.map(c => `@${c.usuario} (${REDES[c.red]})`).join(' y ')}?`)) return;
  const bs = [...form.elements], antes = bs.map(b => b.disabled), b = borrador; bs.forEach(x => x.disabled = true);
  try {
    if (actual) await api('cambiar', {...d, id: actual.id});
    else {
      if (!b.video) {
        const m = await medir(v), ig = cs.some(c => c.red === 'instagram'), tt = cs.some(c => c.red === 'tiktok');
        if (m && (m.dura < 3 || ig && m.dura > 900 || tt && m.dura > 600)) throw new Error(`El video dura ${Math.round(m.dura)} segundos. ${tt ? 'TikTok admite de 3 segundos a 10 minutos.' : 'Instagram admite de 3 segundos a 15 minutos.'}`);
        if (ig && v.size > 300e6) throw new Error('Instagram admite videos de 300 MB como máximo.');
        b.video = await subir(v); if (b !== borrador || !caja.open) return;
      }
      const malas = [], raras = []; form.querySelector('#carga').textContent = 'Guardando en Zernio…';
      for (const c of cs) {
        if (b.hechas.has(c.id)) continue;
        if (b !== borrador || !caja.open) { await cargar(); return avisar(b.hechas.size ? 'Cerraste la ventana mientras se enviaba. Lo que llegó a enviarse está en el calendario; lo demás no se mandó.' : 'Cerraste la ventana: no se envió nada más.', true); }
        try {
          const r = await api('publicar', {...d, envio: b.envio, cuenta: c.id, video: b.video, portada: (+f.get('portada') || 0) * 1000, prueba: c.red === 'instagram' ? f.get('prueba') : '', repite: b.dudosas.has(c.id), tiktok: Object.fromEntries(['comentarios', 'duos', 'pegar', 'permiso'].map(k => [k, f.has(k)]))});
          b.hechas.add(c.id); b.dudosas.delete(c.id); if (r.distinta) raras.push(`@${c.usuario} (${REDES[c.red]})`);
        } catch (x) { if (x instanceof Fuera) throw x; if (x.duda) b.dudosas.add(c.id); malas.push(`@${c.usuario} (${REDES[c.red]}): ${x.message}`); }
      }
      if (malas.length) { if (b.hechas.size) cargar().catch(falla); throw new Error((raras.length ? `En ${raras.join(' y ')} ya había llegado el primer envío, sin tus últimos cambios. ` : '') + (b.hechas.size ? 'En las demás cuentas ya quedó. Falta: ' : '') + malas.join(' ')); }
      if (raras.length) { if (form.isConnected) caja.close(); await cargar(); return avisar(`En ${raras.join(' y ')} ya había llegado el primer envío, sin tus últimos cambios. Míralo en el calendario y cámbialo allí.`, true); }
    }
    if (form.isConnected) caja.close(); await cargar(); avisar({programar: 'Programado. Ya puedes cerrar esta página.', ahora: 'Enviado. En unos minutos aparecerá como publicado.', borrador: 'Borrador guardado.'}[que]);
  } catch (x) { if (x instanceof Fuera) fuera(x.message); else if (x) form.isConnected ? fallo(x.message) : avisar(x.message, true); }
  finally { bs.forEach((x, i) => x.disabled = antes[i]); if (b?.hechas.size) for (const x of form.querySelectorAll('[name=cuentas]')) x.disabled = b.hechas.has(x.value); const c = form.querySelector('#carga'); if (c) c.textContent = ''; }
}

// El video hecho en el editor llega a «Nueva publicación» como si se hubiera elegido el archivo.
async function programarVideo(f) {
  history.pushState(null, '', '#calendario'); await ir(); if (seccion() !== 'calendario') return;
  if (!datos.cuentas.some(c => c.bien)) return avisar('Conecta primero tu Instagram o tu TikTok. El video sigue en el Editor.', true);
  nueva(); const l = new DataTransfer(), v = $('#publicar [name=video]'); l.items.add(f); v.files = l.files; v.dispatchEvent(new Event('change', {bubbles: true}));
}

// ---------------------------------------------------------------- pulsaciones
caja.addEventListener('close', () => {
  if (caja.open) return; const dudas = borrador?.dudosas.size; soltar(); caja.innerHTML = ''; borrador = actual = null;
  if (dudas) cargar().then(() => avisar('No se sabe si el último envío llegó. Mira el calendario antes de repetirlo, para no publicarlo dos veces.', true), falla);
});
vista.addEventListener('input', e => { if (e.target.closest('#chat')) Chat.escrito(e.target.value); else Guiones.escrito(e); });
vista.addEventListener('change', e => { if (e.target.dataset.ia === 'modelo') { try { Ia.elegir(e.target.value); } catch (x) { falla(x); } } if (e.target.dataset.chat === 'abrir') Chat.abrir(e.target.value).catch(falla); if (e.target.dataset.medida) Promise.resolve(Medidas.cambio(e)).catch(falla); });
caja.addEventListener('change', e => {
  if (e.target.closest('#respuesta')) return Resp.cambio(e);
  if (e.target.name === 'cuentas') return revisar(); if (e.target.name !== 'video') return;
  if (blob) URL.revokeObjectURL(blob); if (borrador) borrador.video = '';
  const v = $('#publicar video'), f = e.target.files[0]; blob = f ? URL.createObjectURL(f) : ''; v.hidden = $('[data-portada]').hidden = !blob; if (blob) v.src = blob; else v.removeAttribute('src');
});
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'publicar') enviar(e.target, e.submitter?.value || 'programar'); if (/^(pedir|corregir)-ed$/.test(e.target.id)) return void Editar.enviar(e.target).catch(falla); if (e.target.id === 'chat') return void Chat.enviar().catch(falla); if (e.target.id === 'apify') return void Ia.enviarApify(e.target).catch(falla);
  try { if (e.target.id === 'crear-ideas') Ideas.enviar(e.target); if (/^crear-(guiones|voz)$/.test(e.target.id)) Guiones.enviar(e.target); } catch (x) { return falla(x); }
  if (e.target.id === 'mirar') Medidas.mirar(e.target).catch(falla); if (e.target.id === 'respuesta') Resp.enviar(e.target, e.submitter?.value); });
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.form && b.type === 'submit') return;
  const d = b.dataset, p = datos.publicaciones.find(x => x.id === (d.pub || d.quitar));
  if ('cerrar' in d) return caja.close();
  if ('nueva' in d) return nueva();
  if ('portada' in d) { $('[name=portada]').value = $('#publicar video').currentTime.toFixed(1); return; }
  if (d.pub) return p && cambiar(p);
  if (d.mes) return otroMes(+d.mes);
  if (b.closest('.estudio,.edi') && !d.ia) return void Editar.pulsar(d, b).catch(falla); // el editor lleva la cuenta de sus propios botones
  if (b.id === 'salir') { await Ia.estado().catch(() => {}); const n = await Motor.cuantos(); if (n && !confirm(`Al salir se ${n === 1 ? 'borra tu proyecto' : `borran tus ${n} proyectos`} de video de este navegador, con sus tomas. ¿Salir de todas formas?`)) return; }
  b.disabled = true;
  try {
    if (d.resp) await Resp.pulsar(d);
    else if (d.crear) await Guiones.pulsar(d, b);
    else if (d.chat) await Chat.pulsar(d, b);
    else if (d.ia) await Ia.pulsar(d);
    else if ('actualizar' in d) { if (caja.open) caja.close(); await ver(); }
    else if (d.quitar) { if (confirm(p?.estado === 'draft' ? '¿Borrar este borrador? No se puede deshacer.' : '¿Quitar esta publicación? No se publicará y se borrará de Zernio.')) { await api('quitar', {id: d.quitar}); await cargar(); } }
    else if (d.enlazar) {
      const yo = turno, {url} = await api('enlazar', {red: d.enlazar}); if (yo !== turno) return; if (!url) return await ver();
      abrir(`Conectar ${REDES[d.enlazar]}`, `<ol class="pasos"><li><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Abre la página de ${REDES[d.enlazar]}</a>, entra con tu cuenta y acepta los permisos.${d.enlazar === 'instagram' ? ' Tiene que ser una cuenta profesional (creador o empresa).' : ''}</li><li>Cuando diga que está conectada, vuelve aquí y pulsa el botón.</li></ol><button class="si" data-actualizar>Ya la conecté</button>`);
    } else if (b.id === 'salir') { const {anulado} = await api('salir'); pestanas.postMessage(1); fuera('', true); anulado ? avisar('Saliste. El permiso de este navegador quedó anulado.') : avisar('Saliste, pero Zernio no confirmó que anulara el permiso. Retíralo en zernio.com, en Settings, Connected apps.', true); }
  } catch (x) { falla(x); } finally { b.disabled = false; }
});

// ---------------------------------------------------------------- arranque
{
  const usos = {4: 'ig', 9: 'tt', 11: 'ig', 15: 'ig tt', 18: 'tt', 23: 'ig', 25: 'ig tt', 29: 'tt'};
  $('#muestra').innerHTML = Array.from({length: 35}, (_, i) => i < 2 || i > 32 ? '<div class="dia vacio"></div>' : `<div class="dia"><span>${i - 1}</span>${(usos[i] || '').split(' ').filter(Boolean).map(c => `<b class="${c}"></b>`).join('')}</div>`).join('');
  const q = new URLSearchParams(location.search), aviso = q.get('aviso'), dentro = q.has('dentro') || localStorage.getItem('dentro');
  if (q.has('dentro')) pestanas.postMessage(1);
  if (location.search) history.replaceState(null, '', '/' + location.hash);
  if (!dentro) $('#portada').hidden = false; else $('#entrar').hidden = true;
  const ia = q.get('ia'); if (ia) setTimeout(() => avisar(Ia.AVISO[ia] || Ia.AVISO.fallo, ia !== 'lista'));
  if (aviso) { fuera(); avisar(AVISOS[aviso] || AVISOS.fallo, true); }
  else if (dentro) ir();
}
