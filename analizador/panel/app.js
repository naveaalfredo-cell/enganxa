'use strict';
const $ = s => document.querySelector(s), vista = $('#vista'), ficha = $('#ficha');
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const num = x => x == null ? 'sin dato' : Math.round(x).toLocaleString('es');
const corto = x => x == null ? 'sin dato' : x < 1e4 ? num(x) : new Intl.NumberFormat('es', {notation: 'compact', maximumFractionDigits: 1}).format(x);
const pct = x => x == null ? 'sin dato' : (x * 100).toLocaleString('es', {maximumFractionDigits: 2}) + ' %';
const dec = x => x == null ? 'sin dato' : x.toLocaleString('es', {maximumFractionDigits: 1});
const fecha = s => s ? new Date(s * 1000).toLocaleDateString('es', {day: 'numeric', month: 'short', year: 'numeric'}) : 'sin fecha';
const RED = {tiktok: 'TikTok', instagram: 'Instagram'}, cta = c => `@${c.usuario}, ${RED[c.red]}`;
const recortar = (t, n) => t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, '') + '…';
const filtro = {cuenta: '', orden: 'multiplicador', ver: ''};
let version = -1, abierto = '', avisado = '', turno = 0, agenda = null;

async function api(ruta, datos) {
  let r;
  try { r = await fetch(ruta, datos === undefined ? {} : {method: 'POST', headers: {'X-Enganxa': '1', 'Content-Type': 'application/json'}, body: JSON.stringify(datos)}); }
  catch { throw new Error('Enganxa está cerrado. Vuelve a abrirlo con «Abrir Enganxa».'); }
  const j = await r.json();
  if (!r.ok) throw new Error(j.error);
  return j;
}
function avisar(texto, mal) {
  const e = $('#estado'); e.hidden = !texto; e.className = mal ? 'mal' : ''; e.textContent = texto || '';
  if (mal) { const b = document.createElement('button'); b.textContent = 'Cerrar'; b.onclick = () => avisar(''); e.append(b); }
}
async function copiar(texto, boton) {
  const antes = boton.textContent;
  try { await navigator.clipboard.writeText(texto); boton.textContent = 'Copiado'; }
  catch { boton.textContent = 'No se pudo copiar'; }
  setTimeout(() => boton.textContent = antes, 1800);
}

let nichoEscrito = '';
const hace = s => { const d = Math.floor((Date.now() / 1000 - s) / 86400); return d < 1 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`; };
const bloqueNicho = (sg, cs) => `<h2>Cuentas de tu nicho</h2><p class="sub">Enganxa busca en internet, abre cada cuenta para comprobar que publica y deja las que encajan. Tarda 1 o 2 minutos.</p>
<form id="buscar"><label>Nicho<input name="nicho" maxlength="60" value="${esc(nichoEscrito)}" placeholder="${cs.some(c => c.propia) ? 'Vacío: lo saca de tu cuenta' : 'repostería, fitness en casa…'}"></label><button class="si">Buscar cuentas</button></form>
${sg.length ? `<p>Encontradas para «${esc(sg[0].nicho)}»:</p><ul class="sugeridas">${sg.map(s => `<li><div><h3>@${esc(s.usuario)}</h3><p>${esc(s.motivo)}</p><span class="sub">${corto(s.vistas)} vistas normales, publicó ${hace(s.ultimo)}. <a href="https://www.tiktok.com/@${esc(s.usuario)}" target="_blank" rel="noopener noreferrer">Ver en TikTok</a></span></div><button data-sumar="${esc(s.usuario)}" data-n="${esc(s.nicho)}">Añadir y analizar</button></li>`).join('')}</ul>${sg.length > 1 ? `<button class="si" data-todas>Añadir y analizar las ${sg.length}</button>` : ''}` : ''}`;

const paginas = {
  chat: () => Chat.pagina(),
  calendario: () => Cal.pagina(),
  respuestas: () => Resp.pagina(),
  ideas: () => Crear.ideas(),
  guiones: () => Crear.guiones(),
  editar: () => Editar.pagina(),
  manual: () => Crear.editor(),
  async cuentas() {
    const [cs, sg] = await Promise.all([api('/api/cuentas'), api('/api/sugerencias')]);
    return `<h1>Cuentas</h1><p class="sub">Añade tu cuenta y las que quieras estudiar. De Instagram se leen cuentas profesionales, y necesitas tener la tuya conectada en el <a href="#calendario">Calendario</a>.</p>
<form id="nueva"><label>Red<select name="red"><option value="tiktok">TikTok</option><option value="instagram">Instagram</option></select></label><label>Usuario o enlace del perfil<input name="usuario" required placeholder="@usuario" autocomplete="off"></label>
<label>Nicho (opcional)<input name="nicho" maxlength="60" placeholder="edición de video"></label>
<label class="marca"><input type="checkbox" name="propia"> Es mía</label><button class="si">Añadir cuenta</button></form>
${cs.length ? `<div class="rueda"><table><thead><tr><th>Cuenta</th><th>Vistas normales</th><th>Videos por semana</th><th>Duración típica</th><th>Guardados</th><th>Compartidos</th><th>Comentarios</th><th>Analizados</th></tr></thead><tbody>
${cs.map(c => `<tr class="datos"><td><h3>@${esc(c.usuario)}</h3><span class="sub">${RED[c.red]}, ${c.propia ? 'tu cuenta' : 'referencia'}${c.nicho ? ', ' + esc(c.nicho) : ''}</span>${c.error ? `<br><span style="color:var(--mal);white-space:normal">${esc(c.error)}</span>` : ''}</td>
<td>${corto(c.vistas_normales)}</td><td>${dec(c.por_semana)}</td><td>${c.duracion == null ? 'sin dato' : num(c.duracion) + ' s'}</td><td>${pct(c.t_guardados)}</td><td>${pct(c.t_compartidos)}</td><td>${pct(c.t_comentarios)}</td><td>${c.analizados} de ${c.videos}${c.aparte ? `<br><span class="sub">${c.aparte} fuera del perfil</span>` : ''}</td></tr>
<tr><td colspan="8"><div class="acc"><button data-ir="${c.id}">Ver videos</button><button data-c="${c.id}" data-que="analizar">Analizar</button><button data-c="${c.id}" data-que="actualizar">Actualizar</button><button class="no" data-c="${c.id}" data-que="borrar" data-u="${esc(c.usuario)}">Quitar</button></div></td></tr>`).join('')}</tbody></table></div>
<p class="sub" style="margin-top:14px">«Vistas normales» es la mediana: la mitad de sus videos la supera. Los porcentajes son sobre las vistas. «Analizar» estudia los 4 mejores y los 4 más flojos de la cuenta.</p>` : '<p>Todavía no hay cuentas. Empieza por la tuya y marca «Es mía».</p>'}${bloqueNicho(sg, cs)}`;
  },
  async videos() {
    const [cs, vs] = await Promise.all([api('/api/cuentas'), api('/api/videos' + (filtro.cuenta ? '?cuenta=' + filtro.cuenta : ''))]);
    const l = vs.filter(v => !filtro.ver || (filtro.ver === 'analizados' ? v.analisis : v.nivel === filtro.ver)).sort((a, b) => (b[filtro.orden] ?? -1) - (a[filtro.orden] ?? -1));
    const op = (k, xs) => `<select data-f="${k}">${xs.map(([v, t]) => `<option value="${v}"${String(filtro[k]) === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    return `<h1>Videos</h1><p class="sub">El número compara cada video con lo normal de su propia cuenta: 3× son tres veces sus vistas habituales.</p>
<div class="filtros"><label>Cuenta${op('cuenta', [['', 'Todas'], ...cs.map(c => [c.id, cta(c)])])}</label>
<label>Ordenar por${op('orden', [['multiplicador', 'Más sobre lo normal'], ['vistas', 'Más vistas'], ['t_guardados', 'Más guardados'], ['t_compartidos', 'Más compartidos'], ['publicado', 'Más recientes']])}</label>
<label>Mostrar${op('ver', [['', 'Todos'], ['destaca', 'Destacados (3× o más)'], ['bueno', 'Buenos (1,5× a 3×)'], ['flojo', 'Flojos (0,5× o menos)'], ['analizados', 'Analizados']])}</label></div>
${l.length ? `<div class="rejilla">${l.slice(0, 120).map(v => `<button class="v" data-v="${v.id}"><span class="foto"><img loading="lazy" src="/media/${v.id}.jpg" alt=""><b class="${v.nivel}">${v.multiplicador == null ? 'Sin referencia' : dec(v.multiplicador) + '×'}</b></span><span class="t">${esc(v.titulo) || 'Sin texto'}</span><small>@${esc(v.usuario)} en ${RED[v.red]}, ${corto(v.vistas)} vistas${v.aparte ? ', fuera del perfil' : ''}${v.reciente ? ', muy reciente' : ''}${v.analisis ? ', analizado' : ''}</small></button>`).join('')}</div>` : '<p>No hay videos con ese filtro.</p>'}`;
  },
  async patrones() {
    const [cs, p] = await Promise.all([api('/api/cuentas'), api('/api/cuentas').then(c => api('/api/patrones?cuentas=' + (filtro.cuenta || c.map(x => x.id).join(','))))]);
    const val = (r, k) => r[k] == null ? 'faltan videos' : `${dec(r[k])} ${r.unidad}`;
    return `<h1>Patrones</h1><p class="sub">Compara los videos con ${dec(p.encima)}× o más (${p.arriba}) con los de ${dec(p.debajo)}× o menos (${p.abajo}). Hacen falta ${p.minimo} en cada grupo. Son coincidencias para probar, no causas demostradas.</p>${p.pocas_vistas ? '<p><strong>Ojo:</strong> la mayoría de estos videos tiene menos de 1.000 vistas, y ahí la diferencia puede ser casualidad.</p>' : ''}
<div class="filtros"><label>Cuenta<select data-f="cuenta"><option value="">Todas</option>${cs.map(c => `<option value="${c.id}"${String(filtro.cuenta) === String(c.id) ? ' selected' : ''}>${esc(cta(c))}</option>`).join('')}</select></label></div>
<div class="rueda"><table><thead><tr><th>Rasgo</th><th>Por encima de lo normal</th><th>Por debajo</th><th>Videos comparados</th></tr></thead><tbody>${p.rasgos.map(r => `<tr><td>${r.nombre}</td><td>${val(r, 'arriba')}</td><td>${val(r, 'abajo')}</td><td>${r.n_arriba} y ${r.n_abajo}</td></tr>`).join('')}</tbody></table></div>
<h2>Tipos de hook</h2>${p.hooks.length ? `<div class="rueda"><table><thead><tr><th>El inicio usa</th><th>Rendimiento en los analizados</th><th>Videos</th></tr></thead><tbody>${p.hooks.map(h => `<tr><td>${h.tipo}</td><td>${dec(h.multiplicador)}×</td><td>${h.videos}</td></tr>`).join('')}</tbody></table></div><p class="sub" style="margin-top:12px">Solo cuenta los videos analizados, que suelen ser los mejores y los más flojos: no representa a toda la cuenta. Con menos de 5 por tipo, tómalo solo como pista.</p>` : '<p>Aparecerán cuando analices videos con voz.</p>'}
<h2>Estrategia</h2><p>Copia el encargo con los datos de tus cuentas y pégalo en Claude, ChatGPT o Gemini.</p><button class="si" data-enc="estrategia">Copiar encargo de estrategia</button>`;
  },
  async conectar() {
    const [c, ias] = await Promise.all([api('/api/conexion'), api('/api/ia')]), json = JSON.stringify({mcpServers: {enganxa: {command: c.python, args: [c.archivo]}}}, null, 2);
    const bloque = (t, d, x) => `<h3>${t}</h3><p>${d}</p><pre>${esc(x)}</pre><button data-copia="${esc(x)}">Copiar</button><br><br>`;
    const una = i => `<div class="conexion ia${i.elegida ? ' elegida' : ''}"><div><h3>${i.nombre}</h3><p>${!i.instalada ? 'No está instalada en este PC.' : !i.sesion ? `Está instalada, pero sin sesión. Abre una terminal, escribe <code>${i.ia === 'claude' ? 'claude' : 'codex login'}</code> y entra con tu cuenta.` : `Gasta los créditos de ${i.cuenta ? `<strong>${esc(i.cuenta)}</strong>` : 'la cuenta abierta en este PC'}${i.plan ? `, plan ${esc(i.plan)}` : ''}.`}</p></div>${i.elegida ? '<span class="est viva">En uso</span>' : i.instalada ? `<button data-ia="${i.ia}">Usar esta</button>` : ''}</div>`;
    return `<h1>Tu IA y tus créditos</h1><p class="sub">El chat, el editor, las ideas y los guiones usan la IA que elijas, con la sesión abierta en este PC. Enganxa no trae ninguna cuenta dentro: quien lo use gasta la suya.</p>${ias.map(una).join('')}
<h2>Usar Enganxa desde tu IA</h2><p>Al revés también funciona: conecta Enganxa a Claude Code, Codex o Antigravity y pídeselo todo desde allí, con los créditos de esa cuenta. Puede consultar tus cuentas, videos y análisis, y editar tus proyectos de video con Enganxa abierto. No publica ni borra nada.</p>
${bloque('Claude Code', 'Pega esto en una terminal y abre una sesión nueva.', `claude mcp add -s user enganxa -- "${c.python}" "${c.archivo}"`)}
${bloque('Codex', 'Pega esto en una terminal y abre una sesión nueva.', `codex mcp add enganxa -- "${c.python}" "${c.archivo}"`)}
${bloque('Antigravity', 'En el panel del agente abre los servidores MCP, entra en la configuración y añade este bloque. Si ya tienes otros servidores, conserva los suyos.', json)}
<h2>Qué pedirle</h2><p>«Mira en Enganxa mis videos flojos y dime qué cambiarías del inicio.»</p><p>«Con los videos destacados de Enganxa, escríbeme 10 hooks para esta semana.»</p><p>«En mi último proyecto de Enganxa, pon una flecha cuando hablo del precio y expórtalo.»</p>`;
  }
};

async function pintar() {
  const p = paginas[location.hash.slice(1)] ? location.hash.slice(1) : 'chat', yo = ++turno;
  document.body.classList.remove('menu'); document.querySelectorAll('nav a').forEach(a => a.hash === '#' + p ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  try { const h = await paginas[p](); if (yo === turno) { vista.innerHTML = h; if (p === 'chat') Chat.lista(); } } catch (e) { avisar(e.message, true); }
}
async function abrir(id) {
  const v = await api('/api/video/' + id), a = v.analisis, caja = (t, x) => `<div><strong>${x}</strong>${t}</div>`;
  abierto = id;
  ficha.innerHTML = `<div class="dentro"><div class="arriba"><h2>${esc(recortar(v.titulo || 'Sin texto', 110))}</h2><button data-cerrar>Cerrar</button></div>
<p class="sub">@${esc(v.usuario)}, ${fecha(v.publicado)}${v.duracion ? `, ${num(v.duracion)} s` : ''}. <a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">Ver en ${RED[v.red]}</a></p>
<div class="cifras">${caja('sobre lo normal', v.multiplicador == null ? 'sin dato' : dec(v.multiplicador) + '×')}${caja('vistas', corto(v.vistas))}${caja('guardados', pct(v.t_guardados))}${caja('compartidos', pct(v.t_compartidos))}${caja('comentarios', pct(v.t_comentarios))}${caja('likes', pct(v.t_likes))}${v.extra.abandono == null ? '' : caja('se va en los 3 primeros segundos', num(v.extra.abandono) + ' %')}${v.extra.media_vista == null ? '' : caja('visto de media', dec(v.extra.media_vista) + ' s')}</div>${v.red === 'instagram' && !v.propia ? '<p class="sub">Instagram no da los guardados, los compartidos ni la retención de cuentas ajenas.</p>' : ''}
${a ? `<h2>Los primeros 3 segundos</h2><img class="tira" src="/media/${id}_inicio.jpg" alt="Fotogramas de los segundos 0, 1, 2 y 3"><p style="margin-top:10px">${a.hook ? '«' + esc(a.hook) + '»' : 'No se dice nada en los primeros 3 segundos.'}</p>` : v.red === 'instagram' && !v.extra.bajable ? '<p class="sub">Instagram no deja descargar este reel, así que no se puede transcribir. Suele pasar con los que llevan música con derechos.</p>' : `<button class="si" data-analizar="${id}">Analizar este video</button><p class="sub" style="margin-top:8px">Baja el video a tu PC, lo transcribe, mide el ritmo y borra el archivo.</p>`}
<h2>Qué se nota en los datos</h2>${v.senales.length ? `<ul class="senales">${v.senales.map(s => `<li class="${s.tono.replace(' ', '-')}"><span>${{'a favor': 'A favor', 'en contra': 'En contra', distinto: 'A tener en cuenta', aviso: 'Aviso'}[s.tono]}</span>${esc(s.texto)}</li>`).join('')}</ul>` : '<p>Nada se aparta de lo normal en esta cuenta.</p>'}
<h2>Encárgaselo a tu IA</h2><p>Copia el encargo con los datos de este video y pégalo en Claude, ChatGPT o Gemini.</p>
<div class="botones">${[['porque', 'Por qué funcionó o no'], ['hooks', '10 hooks'], ['guion', 'Guion nuevo'], ['rehacer', 'Rehacer el video']].map(([k, t]) => `<button data-enc="${k}" data-id="${id}">${t}</button>`).join('')}</div>
${a ? `<h2>Recorrido del video</h2><img class="tira" src="/media/${id}_tira.jpg" alt="Ocho fotogramas repartidos por el video"><h2>Transcripción</h2><div class="trans">${esc(a.texto) || 'Sin voz.'}</div>` : ''}</div>`;
  if (!ficha.open) ficha.showModal();
}

document.addEventListener('click', async e => {
  if (e.target === ficha) return ficha.close();
  const b = e.target.closest('button'); if (!b || b.type === 'submit' && b.form) return;
  const d = b.dataset;
  try {
    if (await Cal.pulsar(d) || await Crear.pulsar(d, b) || await Editar.pulsar(d, b) || await Resp.pulsar(d, b)) return;
    if (d.v) await abrir(d.v);
    else if ('cerrar' in d) ficha.close();
    else if (d.ir) { filtro.cuenta = d.ir; location.hash = 'videos'; }
    else if (d.sumar) { b.disabled = true; try { await api('/api/cuentas', {usuario: d.sumar, nicho: d.n, analizar: true}); } finally { b.disabled = false; } await pintar(); mirar(); }
    else if ('todas' in d) {
      const l = [...document.querySelectorAll('[data-sumar]')].map(x => ({usuario: x.dataset.sumar, nicho: x.dataset.n, analizar: true}));
      b.disabled = true;
      try { for (const x of l) await api('/api/cuentas', x); } finally { b.disabled = false; await pintar(); mirar(); }
    }
    else if (d.ia) { b.disabled = true; try { await api('/api/ia', {ia: d.ia}); } finally { b.disabled = false; } await pintar(); }
    else if (d.copia) await copiar(d.copia, b);
    else if (d.enc) await copiar((await api(`/api/encargo?tipo=${d.enc}&video=${d.id || ''}&cuenta=${filtro.cuenta || 0}`)).texto, b);
    else if (d.analizar) { b.disabled = true; b.textContent = 'En cola'; try { await api(`/api/video/${d.analizar}/analizar`, {}); } catch (x) { b.disabled = false; b.textContent = 'Analizar este video'; throw x; } mirar(); }
    else if (d.que) {
      if (d.que === 'borrar' && !confirm(`¿Quitar @${d.u} y todos sus análisis? No se puede deshacer.`)) return;
      const r = await api(`/api/cuentas/${d.c}/${d.que}`, {});
      if (d.que === 'borrar') { if (filtro.cuenta === d.c) filtro.cuenta = ''; pintar(); }
      else if (r.pedidos === 0) avisar('Los mejores y los más flojos de esa cuenta ya están analizados.');
      mirar();
    }
  } catch (x) { avisar(x.message, true); }
});
document.addEventListener('submit', async e => {
  e.preventDefault(); const f = new FormData(e.target);
  if (e.target.id === 'chat') return Chat.enviar();
  if (e.target.id === 'respuesta') return Resp.enviar(e.target, e.submitter);
  if (e.target.closest('#editor')) return Cal.enviar(e.target, e.submitter);
  if (e.target.id === 'pedir-ed' || e.target.id === 'corregir-ed') return Editar.enviar(e.target);
  if (e.target.dataset.crear) return Crear.enviar(e.target);
  if (e.target.id === 'buscar') { nichoEscrito = f.get('nicho'); try { await api('/api/buscar', {nicho: nichoEscrito}); document.activeElement?.blur(); mirar(); } catch (x) { avisar(x.message, true); } return; }
  try { await api('/api/cuentas', {usuario: f.get('usuario'), red: f.get('red'), nicho: f.get('nicho'), propia: f.has('propia')}); e.target.reset(); document.activeElement?.blur(); mirar(); } catch (x) { avisar(x.message, true); }
});
document.addEventListener('change', e => { const k = e.target.dataset.f; if (k) { filtro[k] = e.target.value; pintar(); } });
document.addEventListener('error', e => { if (e.target.matches?.('.v img')) e.target.remove(); }, true);
ficha.addEventListener('close', () => abierto = '');

let reloj, ocupado = false, sucio = false, vez = null;
document.addEventListener('focusout', () => setTimeout(() => {
  const f = $('#nueva');
  if (sucio && !document.activeElement?.closest?.('form') && !(f && (f.usuario.value || f.nicho.value))) { sucio = false; pintar(); }
}));
async function mirar() {
  clearTimeout(reloj);
  try {
    const s = await api('/api/estado'), fallo = s.errores.at(-1) || '', bus = s.buscador;
    const acabo = vez !== null && bus.vez !== vez; vez = bus.vez;
    if (s.actual || s.pendientes || bus.paso || s.publicando || s.ideas.paso || s.guiones.paso || s.editor.pendientes.length) { avisar([s.actual || s.pendientes ? `${s.actual || 'Preparando'}${s.pendientes > 1 ? `. Quedan ${s.pendientes}` : ''}` : '', bus.paso, s.ideas.paso, s.guiones.paso, location.hash === '#editar' ? '' : s.editor.paso, s.publicando].filter(Boolean).join('. ')); ocupado = true; }
    else if (ocupado) { if (!$('#estado').classList.contains('mal')) avisar(''); ocupado = false; }
    if (acabo) { if (bus.error) avisar(bus.error, true); else if (location.hash === '#cuentas') { sucio = false; await pintar(); } }
    await Crear.seguir(s); await Editar.seguir(s);
    if (fallo && fallo !== avisado && !s.pendientes) { avisado = fallo; avisar(fallo, true); }
    if (version >= 0 && s.version !== version) {
      const escribe = document.activeElement?.closest?.('form') || Chat.visible() || $('.estudio');  // no borrar lo que se está escribiendo
      if (escribe) sucio = true; else { sucio = false; await pintar(); }
      if (abierto && !s.ids.includes(abierto) && ficha.open && ficha.querySelector('[data-analizar]')) await abrir(abierto);
    }
    version = s.version;
    if (agenda !== null && agenda !== s.calendario && location.hash === '#calendario') await pintar();
    agenda = s.calendario;
  } catch (e) { avisar(e.message, true); }
  reloj = setTimeout(mirar, ocupado ? 1500 : 5000);
}
addEventListener('hashchange', pintar);
$('#plegar').onclick = () => { const p = document.body.classList.toggle('plegado'); localStorage.plegado = p ? '1' : ''; };
if (localStorage.plegado) document.body.classList.add('plegado');
$('#abrir-menu').onclick = () => document.body.classList.toggle('menu');
$('#velo').onclick = () => document.body.classList.remove('menu');
pintar(); mirar();
