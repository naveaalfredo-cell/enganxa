'use strict';
// Respuestas automáticas y métricas. Usa las ayudas de app.js.
const num = x => Number(x || 0).toLocaleString('es', {useGrouping: 'always'});
const varias = (x, uno, muchos) => `<span><b>${num(x)}</b> ${x === 1 ? uno : muchos}</span>`;
const sinRedes = t => `<div class="conexion"><p>${t}</p><button class="si" data-enlazar="instagram">Conectar Instagram</button></div>`;

// ---------------------------------------------------------------- respuestas
const Resp = (() => {
  let datos = {cuentas: [], lista: []}, actual = null, envio = '', pedido = 0;
  const fila = a => `<li class="resp"><div class="fila"><h3>${esc(a.nombre)}</h3><b class="est ${a.activa ? 'viva' : 'borrador'}">${a.activa ? 'Activa' : 'Apagada'}</b></div>
<p class="sub">${REDES[a.red] || esc(a.red)}${a.usuario ? ` @${esc(a.usuario)}` : ''}, ${a.video ? `en «${esc(a.titulo || 'un video')}»` : 'en todos los videos'}${a.en_dm ? ' y en los privados' : ''}</p>${a.activa && !a.bien ? '<p class="mal">La cuenta está desconectada de Zernio y no puede contestar. Vuelve a conectarla en el Calendario.</p>' : ''}
<p class="claves">${a.palabras.map(p => `<span>${esc(p)}</span>`).join('') || 'Cualquier comentario'}</p>${a.mensaje ? `<p>${esc(recortar(a.mensaje, 180))}${a.boton ? ` <span class="sub">[${esc(a.boton)}]</span>` : ''}</p>` : ''}${a.publicas.length ? `<p class="sub">En público: «${esc(recortar(a.publicas[0], 100))}»${a.publicas.length > 1 ? ` y ${a.publicas.length - 1} más` : ''}</p>` : ''}
${a.editable ? '' : '<p class="sub">Tiene opciones de Zernio que aquí no se ven. Revísala allí antes de activarla.</p>'}
<div class="cifritas">${varias(a.cifras.comentarios, 'comentario', 'comentarios')}${a.red === 'tiktok' ? '' : varias(a.cifras.enviados, 'mensaje enviado', 'mensajes enviados') + varias(a.cifras.vistos, 'visto', 'vistos')}${a.enlace ? varias(a.cifras.clics, 'persona abrió el enlace', 'personas abrieron el enlace') : ''}${a.cifras.fallidos ? varias(a.cifras.fallidos, 'fallo', 'fallos') : ''}</div>
<div class="acc"><button class="${a.activa ? '' : 'si'}" data-resp="${a.activa ? 'pausar' : 'activar'}" data-id="${esc(a.id)}">${a.activa ? 'Pausar' : 'Activar'}</button>${a.editable ? `<button data-resp="cambiar" data-id="${esc(a.id)}">Cambiar</button>` : '<a class="boton" href="https://zernio.com/dashboard" target="_blank" rel="noopener noreferrer">Cambiar en Zernio</a>'}<button data-resp="actividad" data-id="${esc(a.id)}">Ver actividad</button><button class="no" data-resp="borrar" data-id="${esc(a.id)}">Borrar</button></div></li>`;

  async function pagina(vale) {
    const x = await api('respuestas'); if (!vale()) return; datos = x; const bien = datos.cuentas.filter(c => c.bien);
    return `<div class="fila"><h1>Respuestas</h1>${bien.length ? '<button class="si" data-resp="nueva">Nueva respuesta</button>' : ''}</div>
<p class="sub">Alguien comenta tu palabra clave y recibe un mensaje privado al momento, aunque tengas todo apagado. En TikTok la respuesta es pública, porque no permite escribir en privado a quien comenta.</p>
${bien.length ? '' : sinRedes('Conecta tu Instagram para enviar mensajes privados. Tiene que ser una cuenta profesional.')}
${datos.lista.length ? `<ul class="pubs">${datos.lista.map(fila).join('')}</ul>` : bien.length ? '<p>Todavía no hay ninguna. Prueba con algo como: «Comenta GUÍA y te la envío».</p>' : ''}
<p class="sub">Zernio incluye 2.000 respuestas al mes gratis. Sin tarjeta, al llegar al tope se paran hasta el mes siguiente. Con tarjeta, cobra 2 $ por cada 1.000 más.</p>`;
  }
  const cuenta = () => datos.cuentas.find(c => c.id === (actual?.cuenta || caja.querySelector('[name=cuenta]')?.value));
  function segun() {
    const f = $('#respuesta'), tt = cuenta()?.red === 'tiktok'; if (!f) return;
    $('#privado').hidden = tt; f.mensaje.required = !tt; $('#aviso-seguir').hidden = !f.seguir.checked;
    $('#nota-publica').textContent = tt ? 'Obligatoria en TikTok. Hasta 150 caracteres.' : 'Opcional. Sale después de enviar el privado.';
  }
  async function videos(traer) {
    const s = caja.querySelector('[name=video]'), c = cuenta(), yo = ++pedido, nota = $('#nota-video'); if (!c) return;
    nota.textContent = traer ? 'Buscando tus últimos videos' : 'Cargando tus videos';
    try {
      const l = (await api('respuesta_videos', {cuenta: c.id, traer: !!traer})).videos; if (yo !== pedido || !s.isConnected) return;
      const elegido = s.value, ya = elegido && !l.some(v => v.id === elegido) ? [{id: elegido, titulo: s.selectedOptions[0]?.dataset.t || 'El video elegido', cuando: ''}] : [];
      for (const v of l) if (actual?.titulo && v.id === actual.video) v.titulo = actual.titulo; // se respeta el título que ya tenía
      s.innerHTML = '<option value="">Todos mis videos</option>' + [...ya, ...l].map(v => `<option value="${esc(v.id)}" data-t="${esc(v.titulo)}">${v.cuando ? new Date(v.cuando).toLocaleDateString('es', {day: 'numeric', month: 'short'}) + ': ' : ''}${esc(v.titulo)}</option>`).join('');
      s.value = elegido; nota.textContent = l.length ? '' : 'Zernio todavía no tiene videos de esta cuenta.';
    } catch (x) { if (x instanceof Fuera) fuera(x.message); else if (yo === pedido && nota.isConnected) nota.textContent = x.message; }
  }
  function editar(a) {
    const cs = datos.cuentas.filter(c => c.bien).sort((x, y) => (y.red === 'instagram') - (x.red === 'instagram'));
    abrir(a ? 'Cambiar respuesta' : 'Nueva respuesta', `<form id="respuesta" class="editor campos"><button value="" hidden tabindex="-1"></button>${a ? `<p class="sub">${REDES[a.red]} @${esc(a.usuario)}</p>` : `<label>Cuenta<select name="cuenta">${cs.map(c => `<option value="${esc(c.id)}">@${esc(c.usuario)}, ${REDES[c.red]}</option>`).join('')}</select></label>`}
<label>Palabras clave, separadas por comas<input name="palabras" required maxlength="600" value="${esc(a?.palabras.join(', '))}" placeholder="guía, guías" autocomplete="off"></label><p class="sub">Da igual si las escriben en mayúsculas o sin tilde. Pon el singular y el plural: son palabras distintas.</p>
<label>En qué video<select name="video"><option value="">Todos mis videos</option>${a?.video ? `<option value="${esc(a.video)}" data-t="${esc(a.titulo)}" selected>${esc(a.titulo || 'El video elegido')}</option>` : ''}</select></label>
<div class="acc"><button type="button" data-resp="traer">Buscar mis últimos videos</button><span id="nota-video" class="sub" role="status"></span></div>
<div id="privado" class="campos"><label>Mensaje privado<textarea name="mensaje" rows="4" maxlength="1000" placeholder="¡Hola, {nombre}! Aquí tienes la guía que pediste.">${esc(a?.mensaje)}</textarea></label><p class="sub">Escribe {nombre} donde quieras que salga el nombre de la persona.</p>
<div class="dos"><label>Texto del botón (opcional)<input name="boton" maxlength="20" value="${esc(a?.boton)}" placeholder="Abrir la guía"></label><label>Enlace del botón<input name="enlace" type="url" maxlength="1000" value="${esc(a?.enlace)}" placeholder="https://"></label></div>
<label class="marca ancha"><input type="checkbox" name="en_dm"${a?.en_dm ? ' checked' : ''}> Contestar también a quien me escriba la palabra por privado</label>
<label class="marca ancha"><input type="checkbox" name="seguir"${a?.seguir ? ' checked' : ''}> Pedir que me sigan antes de enviarlo</label><p class="sub">Si Instagram no deja comprobar si te sigue, el mensaje se envía igualmente.</p>
<label id="aviso-seguir">Aviso para quien todavía no te sigue<textarea name="aviso_seguir" rows="2" maxlength="640" placeholder="Para enviártelo, sígueme primero y luego pulsa el botón.">${esc(a?.aviso_seguir)}</textarea></label></div>
<label>Respuesta pública al comentario, una por línea<textarea name="publicas" rows="3" maxlength="1800" placeholder="¡Enviado! Mira tus mensajes.">${esc(a?.publicas.join('\n'))}</textarea></label><p id="nota-publica" class="sub"></p>
<label>Nombre para reconocerla (opcional)<input name="nombre" maxlength="80" value="${esc(a?.nombre)}"></label>
<p class="sub">Activa, contesta sola a cualquiera que comente la palabra a partir de ahora. Los comentarios anteriores no reciben nada.</p>
<div class="acc"><button class="si" value="activa">Guardar y activar</button><button value="apagada">Guardar apagada</button></div></form>`);
    actual = a || null; envio = crypto.randomUUID(); segun(); videos();
  }
  async function enviar(form, que) {
    if (!que) que = actual?.activa ? 'activa' : 'apagada'; // al pulsar Intro no se enciende nada que estuviera apagado
    const f = new FormData(form), bs = form.querySelectorAll('button'), nuevo = !actual; let cerrado = false; fallo(''); bs.forEach(b => b.disabled = true);
    try {
      const {avisos} = await api('respuesta_guardar', {...Object.fromEntries(['cuenta', 'palabras', 'video', 'mensaje', 'boton', 'enlace', 'aviso_seguir', 'publicas', 'nombre'].map(k => [k, f.get(k) || ''])), id: actual?.id || '', huella: actual?.huella, envio, titulo: form.video.selectedOptions[0]?.dataset.t || '', en_dm: f.has('en_dm'), seguir: f.has('seguir'), activa: que === 'activa'});
      if (form.isConnected) caja.close(); await ver(); avisar(avisos.length ? avisos.join(' ') : que === 'activa' ? 'Guardada y activa.' : 'Guardada. Está apagada.');
    } catch (x) {
      if (x instanceof Fuera) return fuera(x.message);
      const t = x.duda ? `Se cortó la conexión y no se sabe si quedó guardada: ${nuevo ? 'cierra y mira la lista antes de volver a crearla.' : 'cierra y vuelve a abrirla para comprobarlo.'}` : x.message;
      if (x.duda) { cerrado = true; ver().catch(() => {}); } // hasta comprobarlo no se puede repetir desde aquí
       form.isConnected ? fallo(t) : avisar(t, true);
    } finally { if (!cerrado) bs.forEach(b => b.disabled = false); }
  }
  async function actividad(a) {
    const yo = turno, d = await api('respuesta_actividad', {id: a.id}); if (yo !== turno) return; const tt = a.red === 'tiktok', cuando = t => t ? new Date(t).toLocaleString('es', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}) : '';
    abrir(esc(a.nombre), `${d.sin_palabra ? `<p>${num(d.sin_palabra)} ${d.sin_palabra === 1 ? 'comentario no llevaba' : 'comentarios no llevaban'} la palabra clave${d.dias ? ` en los últimos ${num(d.dias)} días` : ''}.${d.ejemplos.length ? ` Por ejemplo: ${d.ejemplos.map(t => `«${esc(t)}»`).join(', ')}.` : ''}</p>` : ''}
${d.filas.length ? `<div class="rueda"><table><thead><tr><th>Persona</th><th>Comentario</th><th>${tt ? 'Respuesta' : 'Privado'}</th><th>Cuándo</th></tr></thead><tbody>${d.filas.map(x => `<tr><td>${esc(x.quien)}</td><td class="largo-t">${esc(x.texto)}</td><td class="largo-t">${tt ? x.publica ? 'Publicada' : 'No se publicó' : esc(x.estado)}${x.clic ? ', abrió el enlace' : ''}${x.error ? `<br><span class="${x.mal ? 'mal' : 'sub'}">${esc(x.error)}</span>` : ''}</td><td>${cuando(x.cuando)}</td></tr>`).join('')}</tbody></table></div>` : '<p>Todavía nadie ha comentado la palabra clave.</p>'}`);
  }
  async function pulsar(d) {
    const a = datos.lista.find(x => x.id === d.id);
    if (d.resp === 'nueva') return editar();
    if (d.resp === 'traer') return videos(true);
    if (!a) return ver();
    if (d.resp === 'cambiar') { const yo = turno, x = await api('respuesta', {id: a.id}); if (yo !== turno) return; return x.editable ? editar(x) : avisar('Esta respuesta tiene opciones que solo se pueden cambiar en zernio.com.', true); }
    if (d.resp === 'actividad') return actividad(a);
    if (d.resp === 'borrar') { if (!confirm(`¿Borrar «${a.nombre}»? Dejará de contestar y no se puede deshacer.`)) return; await api('respuesta_borrar', {id: a.id}); }
    else await api('respuesta_activar', {id: a.id, activa: d.resp === 'activar'});
    await ver();
  }
  function cambio(e) { if (e.target.name === 'cuenta') { caja.querySelector('[name=video]').innerHTML = '<option value="">Todos mis videos</option>'; videos(); } segun(); }
  return {pagina, enviar, pulsar, cambio};
})();

// ---------------------------------------------------------------- métricas
const Medidas = (() => {
  let d = null, por = 'cuando', cual = '';
  const media = xs => { xs = xs.filter(x => x != null).sort((a, b) => a - b); const n = xs.length; return n ? n % 2 ? xs[(n - 1) / 2] : (xs[n / 2 - 1] + xs[n / 2]) / 2 : null; };
  const dec = x => x.toLocaleString('es', {maximumFractionDigits: 1}), pct = x => x == null ? 'sin dato' : `${dec(x)} %`, tasa = (r, k) => r.vistas && r[k] != null ? r[k] / r.vistas * 100 : null;
  const ORDEN = {cuando: 'Más recientes', veces: 'Mejores', vistas: 'Más vistas', t_guardados: 'Más guardados', t_compartidos: 'Más compartidos'};
  // Mismas reglas que el panel: lo normal es la mediana de los reels con más de 3 días, sin contar los de prueba, y hacen falta 4.
  function preparar(l) {
    for (const r of l) { r.dias = (Date.now() - Date.parse(r.cuando)) / 864e5; // sin fecha no es un número y no cuenta
      for (const k of ['likes', 'comentarios', 'compartidos', 'guardados']) r['t_' + k] = tasa(r, k); }
    const base = l.filter(r => r.dias >= 3 && !r.prueba), normal = base.length >= 4 ? media(base.map(r => r.vistas)) : null;
    for (const r of l) r.veces = normal ? r.vistas / normal : null;
    return {normal, base};
  }
  const nivel = r => r.veces == null ? '' : r.dias < 3 && r.veces < 3 ? '<b class="est borrador">Aún es pronto</b>' : `<b class="est ${r.veces >= 1.5 ? 'publicada' : r.veces <= .5 ? 'fallo' : 'borrador'}">${dec(r.veces)}× lo normal</b>`;
  const dato = (t, v) => `<div><dt>${t}</dt><dd>${v}</dd></div>`;
  function dibujar() {
    const {normal, base} = preparar(d.reels), tt = d.red === 'tiktok', cosa = tt ? 'video' : 'reel', cosas = tt ? 'videos' : 'reels', hay = k => d.reels.some(r => r[k] != null), orden = Object.entries(ORDEN).filter(([k]) => !k.startsWith('t_') || hay(k)); if (!orden.some(([k]) => k === por)) por = 'cuando';
    const mes = d.reels.filter(r => r.dias <= 30), mejor = d.reels.filter(r => !r.prueba).sort((a, b) => b.vistas - a.vistas)[0], l = [...d.reels].sort((a, b) => por === 'cuando' ? (Date.parse(b.cuando) || 0) - (Date.parse(a.cuando) || 0) : (b[por] ?? -1) - (a[por] ?? -1));
    const suma = k => mes.length && !mes.some(r => r[k] != null) ? 'sin dato' : num(mes.reduce((s, r) => s + (r[k] || 0), 0)), parte = (r, k, t) => r[k] == null ? '' : `<span><b>${pct(r[k])}</b> ${t}</span>`, puedo = d.cuentas.some(c => c.red === 'instagram');
    return `<div class="fila"><h1>Métricas</h1>${d.cuentas.length > 1 || d.ajena ? `<label class="corta">Cuenta<select data-medida="cuenta">${d.ajena ? `<option value="" selected>@${esc(d.usuario)}</option>` : ''}${d.cuentas.map(c => `<option value="${esc(c.id)}"${c.id === d.cuenta ? ' selected' : ''}>@${esc(c.usuario)}, ${REDES[c.red]}</option>`).join('')}</select></label>` : ''}</div>
${puedo ? `<form id="mirar" class="conexion"><label>Mira otra cuenta de Instagram<input name="usuario" required maxlength="100" placeholder="@usuario" autocomplete="off" autocapitalize="none" spellcheck="false"></label><button class="si">Mirar cuenta</button></form>` : ''}
${!d.reels.length ? `<p>${d.ajena ? `@${esc(d.usuario)} no muestra reels con vistas.` : `Zernio todavía no tiene cifras de tus ${cosas}. Si acabas de conectar la cuenta, vuelve a mirar mañana.`}</p>` : `<p class="sub">${d.ajena ? `Últimos ${num(d.reels.length)} reels de @${esc(d.usuario)}. De las cuentas ajenas, Instagram solo enseña vistas, me gusta y comentarios.` : `${tt ? 'Videos' : 'Reels'} de @${esc(d.usuario)} de los últimos 300 días${d.reels.length >= 200 ? ' (los 200 más recientes como máximo)' : ''}. Zernio actualiza las cifras cada cierto tiempo, así que pueden ir por detrás de ${REDES[d.red]}.`}</p>
<dl class="cifras">${dato(`Vistas normales de un ${cosa}`, normal == null ? `Faltan ${cosas}` : num(Math.round(normal)))}${dato(`${tt ? 'Videos' : 'Reels'} en 30 días`, num(mes.length))}${dato(`Vistas de esos ${cosas}`, suma('vistas'))}${hay('guardados') ? dato('Guardados en 30 días', suma('guardados')) : ''}${hay('compartidos') ? dato('Compartidos en 30 días', suma('compartidos')) : ''}</dl>
${normal == null ? `<p class="sub">Hacen falta 4 ${cosas} con más de 3 días para saber qué es lo normal en ${d.ajena ? 'esta' : 'tu'} cuenta.</p>` : `<p class="sub">«Lo normal» es el valor central de ${num(base.length)} ${cosas} con más de 3 días.${tt || d.ajena ? '' : ' Los Trial Reels no cuentan, porque los ve otro público.'}</p>`}
${mejor ? `<p>El más visto: ${mejor.enlace ? `<a href="${esc(mejor.enlace)}" target="_blank" rel="noopener noreferrer">${esc(titulo(mejor))}</a>` : esc(titulo(mejor))}, con ${num(mejor.vistas)} vistas.</p>` : ''}
<div class="fila"><h2>${d.ajena ? 'Sus reels' : `Tus ${cosas}`}</h2><label class="corta">Orden<select data-medida="orden">${orden.map(([k, t]) => `<option value="${k}"${k === por ? ' selected' : ''}>${t}</option>`).join('')}</select></label></div>
<ul class="pubs">${l.slice(0, 60).map(r => `<li class="resp"><div class="fila"><h3>${esc(titulo(r))}</h3>${nivel(r)}</div>
<p class="sub">${r.cuando ? new Date(r.cuando).toLocaleDateString('es', {day: 'numeric', month: 'long', year: 'numeric'}) : 'Sin fecha'}${r.dura ? `, ${Math.round(r.dura)} s` : ''}${r.prueba ? ', Trial Reel' : ''}</p>
<div class="cifritas">${varias(r.vistas, 'vista', 'vistas')}${parte(r, 't_guardados', 'guardados')}${parte(r, 't_compartidos', 'compartidos')}${parte(r, 't_likes', 'me gusta')}${parte(r, 't_comentarios', 'comentarios')}</div>
${r.abandono != null || r.vista != null || r.entero != null ? `<p>${r.abandono != null ? `El ${dec(r.abandono)} % se va en los 3 primeros segundos. ` : ''}${r.vista != null ? `Lo ven ${dec(r.vista)} segundos de media. ` : ''}${r.entero != null ? `El ${dec(r.entero)} % lo ve entero.` : ''}</p>` : ''}${r.enlace ? `<p><a href="${esc(r.enlace)}" target="_blank" rel="noopener noreferrer">Ver en ${REDES[d.red]}</a></p>` : ''}</li>`).join('')}</ul>${l.length > 60 ? `<p class="sub">Se muestran 60 de ${num(l.length)}. Cambia el orden para ver otros.</p>` : ''}`}`;
  }
  async function pagina(vale) { const x = await api('metricas', {cuenta: cual}); if (!vale()) return; d = x; return d.cuentas.length ? dibujar() : `<h1>Métricas</h1>${sinRedes('Conecta tu Instagram para ver cómo van tus reels. Tiene que ser una cuenta profesional.')}`; }
  async function pedirla(q) { // la página de antes sigue a la vista hasta que llega la nueva
    const yo = ++turno; let x;
    try { x = await api('metricas', q, () => yo === turno); } catch (e) { const s = vista.querySelector('[data-medida=cuenta]'); if (yo === turno && s) s.value = d.cuenta || ''; throw e; }
    if (yo !== turno) return;
    cual = q.cuenta || cual; d = x; vista.innerHTML = dibujar();
  }
  async function mirar(form) {
    const b = form.querySelector('button'); b.disabled = true; b.textContent = 'Mirando…';
    try { avisar(''); await pedirla({usuario: form.usuario.value}); } finally { b.disabled = false; b.textContent = 'Mirar cuenta'; }
  }
  function cambio(e) {
    if (e.target.dataset.medida === 'cuenta') return e.target.value && pedirla({cuenta: e.target.value});
    por = e.target.value; vista.innerHTML = dibujar(); vista.querySelector('[data-medida=orden]').focus();
  }
  return {pagina, cambio, mirar};
})();
