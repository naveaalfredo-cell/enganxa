'use strict';
const Resp = (() => {
  const caja = document.querySelector('#editor'), RED = {instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook'};
  let datos = {lista: [], zernio: {cuentas: []}}, actual = null, envio = '', pedido = 0;
  const cifra = (t, x) => `<span><b>${num(x)}</b> ${t}</span>`;
  const varias = (x, uno, muchos) => x === 1 ? uno : muchos;

  const fila = a => `<li class="resp"><div class="fila"><h3>${esc(a.nombre)}</h3><b class="est ${a.activa ? 'viva' : 'borrador'}">${a.activa ? 'Activa' : 'Apagada'}</b></div>
<p class="sub">${RED[a.red] || esc(a.red)}${a.usuario ? ` @${esc(a.usuario)}` : ''}, ${a.video ? `en «${esc(a.titulo || 'un video')}»` : 'en todos los videos'}${a.en_dm ? ' y en los privados' : ''}</p>${a.activa && !a.bien ? '<p class="mal">La cuenta está desconectada de Zernio y no puede contestar. Vuelve a conectarla en el Calendario.</p>' : ''}
<p class="claves">${a.palabras.map(p => `<span>${esc(p)}</span>`).join('') || 'Cualquier comentario'}</p>${a.mensaje ? `<p>${esc(recortar(a.mensaje, 180))}${a.boton ? ` <span class="sub">[${esc(a.boton)}]</span>` : ''}</p>` : ''}${a.publicas.length ? `<p class="sub">En público: «${esc(recortar(a.publicas[0], 100))}»${a.publicas.length > 1 ? ` y ${a.publicas.length - 1} más` : ''}</p>` : ''}
${a.editable ? '' : '<p class="sub">Tiene opciones de Zernio que aquí no se ven. Revísala allí antes de activarla.</p>'}
<div class="cifritas">${cifra(varias(a.cifras.comentarios, 'comentario', 'comentarios'), a.cifras.comentarios)}${a.red === 'tiktok' ? '' : cifra(varias(a.cifras.enviados, 'mensaje enviado', 'mensajes enviados'), a.cifras.enviados) + cifra(varias(a.cifras.vistos, 'visto', 'vistos'), a.cifras.vistos)}${a.enlace ? cifra(varias(a.cifras.clics, 'persona abrió el enlace', 'personas abrieron el enlace'), a.cifras.clics) : ''}${a.cifras.fallidos ? cifra(varias(a.cifras.fallidos, 'fallo', 'fallos'), a.cifras.fallidos) : ''}</div>
<div class="acc"><button class="${a.activa ? '' : 'si'}" data-resp="${a.activa ? 'pausar' : 'activar'}" data-id="${a.id}">${a.activa ? 'Pausar' : 'Activar'}</button>${a.editable ? `<button data-resp="cambiar" data-id="${a.id}">Cambiar</button>` : '<a class="boton" href="https://zernio.com/dashboard" target="_blank" rel="noopener noreferrer">Cambiar en Zernio</a>'}<button data-resp="actividad" data-id="${a.id}">Ver actividad</button><button class="no" data-resp="borrar" data-id="${a.id}">Borrar</button></div></li>`;

  async function pagina() {
    datos = await api('/api/respuestas');
    const z = datos.zernio, bien = z.cuentas.filter(c => c.bien), ig = bien.some(c => c.red === 'instagram'), tt = bien.some(c => c.red === 'tiktok');
    const conexion = !z.conectado ? `<div class="conexion"><p>${esc(z.aviso) || 'Conecta Zernio para empezar. Es la misma cuenta con la que programas publicaciones.'}</p><button class="si" data-zernio>Conectar Zernio</button></div>`
      : ig && tt ? '' : `<div class="conexion"><p>${ig ? 'Conecta TikTok si también quieres contestar allí en público.' : 'Conecta tu Instagram para enviar mensajes privados. Tiene que ser una cuenta profesional.'}</p>${ig ? '' : '<button class="si" data-enlazar="instagram">Conectar Instagram</button>'}${tt ? '' : '<button data-enlazar="tiktok">Conectar TikTok</button>'}</div>`;
    return `<h1>Respuestas</h1><p class="sub">Alguien comenta tu palabra clave y recibe un mensaje privado al momento. Funciona aunque el PC esté apagado. En TikTok la respuesta es pública, porque no permite escribir en privado a quien comenta.</p>
${conexion}${bien.length ? `<button class="${datos.lista.length ? '' : 'si'}" data-resp="nueva">Nueva respuesta</button>` : ''}
${datos.lista.length ? `<ul class="pubs">${datos.lista.map(fila).join('')}</ul>` : z.conectado && bien.length ? '<p>Todavía no hay ninguna. Prueba con algo como: «Comenta GUÍA y te la envío».</p>' : ''}
${z.conectado ? '<p class="sub">Zernio incluye 2.000 respuestas al mes gratis. Sin tarjeta, al llegar al tope se paran hasta el mes siguiente. Con tarjeta, cobra 2 $ por cada 1.000 más.</p>' : ''}`;
  }

  const cuenta = () => datos.zernio.cuentas.find(c => c.id === (actual?.cuenta || caja.querySelector('[name=cuenta]')?.value));
  function segun() {
    const tt = cuenta()?.red === 'tiktok', f = caja.querySelector('#respuesta'); if (!f) return;
    f.querySelector('#privado').hidden = tt; f.mensaje.required = !tt; f.querySelector('#aviso-seguir').hidden = !f.seguir.checked;
    f.querySelector('#nota-publica').textContent = tt ? 'Obligatoria en TikTok. Hasta 150 caracteres.' : 'Opcional. Sale después de enviar el privado.';
  }
  async function videos(traer) {
    const s = caja.querySelector('[name=video]'), c = cuenta(), yo = ++pedido; if (!c) return;
    const nota = caja.querySelector('#nota-video'); nota.textContent = traer ? 'Buscando tus últimos videos' : 'Cargando tus videos';
    try {
      const l = await api(`/api/respuestas/videos?cuenta=${encodeURIComponent(c.id)}${traer ? '&traer=1' : ''}`);
      if (yo !== pedido || !s.isConnected) return;
      const elegido = s.value, titulo = s.selectedOptions[0]?.dataset.t;
      const ya = elegido && !l.some(v => v.id === elegido) ? [{id: elegido, titulo: titulo || 'El video elegido', cuando: ''}] : [];
      s.innerHTML = '<option value="">Todos mis videos</option>' + [...ya, ...l].map(v => `<option value="${esc(v.id)}" data-t="${esc(v.titulo)}">${v.cuando ? esc(v.cuando) + ' ' : ''}${esc(v.titulo)}</option>`).join('');
      s.value = elegido; nota.textContent = l.length ? '' : 'Zernio todavía no tiene videos de esta cuenta.';
    } catch (x) { if (yo === pedido && nota.isConnected) nota.textContent = x.message; }
  }
  function editar(a) {
    actual = a || null; envio = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
    const cs = datos.zernio.cuentas.filter(c => c.bien).sort((x, y) => (y.red === 'instagram') - (x.red === 'instagram'));
    caja.innerHTML = `<div class="dentro"><div class="arriba"><h2>${a ? 'Cambiar respuesta' : 'Nueva respuesta'}</h2><button type="button" data-cerrar-editor>Cerrar</button></div>
<form id="respuesta" class="campos"><button name="que" value="${a?.activa ? 'activa' : 'apagada'}" hidden tabindex="-1"></button>${a ? `<p class="sub">${RED[a.red]} @${esc(a.usuario)}</p>` : `<label>Cuenta<select name="cuenta">${cs.map(c => `<option value="${esc(c.id)}">@${esc(c.usuario)}, ${RED[c.red]}</option>`).join('')}</select></label>`}
<label>Palabras clave, separadas por comas<input name="palabras" required maxlength="600" value="${esc(a?.palabras.join(', '))}" placeholder="guía, quiero" autocomplete="off"></label><p class="sub">Da igual si las escriben en mayúsculas o sin tilde.</p>
<label>En qué video<select name="video"><option value="">Todos mis videos</option>${a?.video ? `<option value="${esc(a.video)}" data-t="${esc(a.titulo)}" selected>${esc(a.titulo || 'El video elegido')}</option>` : ''}</select></label>
<div class="acc"><button type="button" data-resp="traer">Buscar mis últimos videos</button><span id="nota-video" class="sub" role="status"></span></div>
<div id="privado" class="campos"><label>Mensaje privado<textarea name="mensaje" rows="4" maxlength="1000" placeholder="¡Hola, {nombre}! Aquí tienes la guía que pediste.">${esc(a?.mensaje)}</textarea></label><p class="sub">Escribe {nombre} donde quieras que salga el nombre de la persona.</p>
<div class="dos"><label>Texto del botón (opcional)<input name="boton" maxlength="20" value="${esc(a?.boton)}" placeholder="Abrir la guía"></label><label>Enlace del botón<input name="enlace" type="url" maxlength="1000" value="${esc(a?.enlace)}" placeholder="https://"></label></div>
<label class="marca ancha"><input type="checkbox" name="en_dm"${a?.en_dm ? ' checked' : ''}> Contestar también a quien me escriba la palabra por privado</label>
<label class="marca ancha"><input type="checkbox" name="seguir"${a?.seguir ? ' checked' : ''}> Pedir que me sigan antes de enviarlo</label><p class="sub">Si Instagram no deja comprobar si te sigue, el mensaje se envía igualmente.</p>
<label id="aviso-seguir">Aviso para quien todavía no te sigue<textarea name="aviso_seguir" rows="2" maxlength="640" placeholder="Para enviártelo, sígueme primero y luego pulsa el botón.">${esc(a?.aviso_seguir)}</textarea></label></div>
<label>Respuesta pública al comentario, una por línea<textarea name="publicas" rows="3" maxlength="1800" placeholder="¡Enviado! Mira tus mensajes.">${esc(a?.publicas.join('\n'))}</textarea></label><p id="nota-publica" class="sub"></p>
<label>Nombre para reconocerla (opcional)<input name="nombre" maxlength="80" value="${esc(a?.nombre)}"></label>
<p id="fallo" class="mal" role="alert" hidden></p>
<div class="acc"><button class="si" name="que" value="activa">Guardar y activar</button><button name="que" value="apagada">Guardar apagada</button></div><p class="sub">Activa, contesta sola a cualquiera que comente la palabra a partir de ahora. Los comentarios anteriores no reciben nada.</p></form></div>`;
    if (!caja.open) caja.showModal();
    segun(); videos();
  }
  async function enviar(form, boton) {
    const f = new FormData(form), s = form.video, fallo = caja.querySelector('#fallo'), bs = form.querySelectorAll('.acc button'); fallo.hidden = true; bs.forEach(b => b.disabled = true);
    try {
      const r = await api('/api/respuestas', {id: actual?.id || '', huella: actual?.huella, envio, cuenta: f.get('cuenta'), palabras: f.get('palabras'), video: f.get('video'), titulo: s.selectedOptions[0]?.dataset.t || '', mensaje: f.get('mensaje'), boton: f.get('boton'), enlace: f.get('enlace'),
        en_dm: f.has('en_dm'), seguir: f.has('seguir'), aviso_seguir: f.get('aviso_seguir'), publicas: f.get('publicas'), nombre: f.get('nombre'), activa: boton?.value === 'activa'});
      caja.close(); avisar(r.avisos.join(' ')); await pintar();
    } catch (x) { fallo.textContent = x.message; fallo.hidden = false; fallo.scrollIntoView({block: 'nearest'}); } finally { bs.forEach(b => b.disabled = false); }
  }
  async function actividad(a) {
    const d = await api(`/api/respuestas/${a.id}/actividad`), cuando = t => t ? new Date(t).toLocaleString('es', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}) : '';
    caja.innerHTML = `<div class="dentro"><div class="arriba"><h2>${esc(a.nombre)}</h2><button type="button" data-cerrar-editor>Cerrar</button></div>
${d.sin_palabra ? `<p>${num(d.sin_palabra)} ${varias(d.sin_palabra, 'comentario no llevaba', 'comentarios no llevaban')} la palabra clave${d.dias ? ` en los últimos ${num(d.dias)} días` : ''}.${d.ejemplos.length ? ` Por ejemplo: ${d.ejemplos.map(t => `«${esc(t)}»`).join(', ')}.` : ''}</p>` : ''}
${d.filas.length ? `<div class="rueda"><table><thead><tr><th>Persona</th><th>Comentario</th><th>${a.red === 'tiktok' ? 'Respuesta' : 'Privado'}</th><th>Cuándo</th></tr></thead><tbody>${d.filas.map(x => `<tr><td>${esc(x.quien)}</td><td class="largo-t">${esc(x.texto)}</td><td class="largo-t">${a.red === 'tiktok' ? x.publica ? 'Publicada' : 'No se publicó' : x.estado}${x.clic ? ', abrió el enlace' : ''}${x.error ? `<br><span class="${x.mal ? 'mal' : 'sub'}">${esc(x.error)}</span>` : ''}</td><td>${cuando(x.cuando)}</td></tr>`).join('')}</tbody></table></div>` : '<p>Todavía nadie ha comentado la palabra clave.</p>'}</div>`;
    if (!caja.open) caja.showModal();
  }
  async function pulsar(d, b) {
    if (!d.resp) return false;
    const a = datos.lista.find(x => x.id === d.id);
    if (d.resp === 'nueva') editar();
    else if (d.resp === 'traer') { b.disabled = true; try { await videos(true); } finally { b.disabled = false; } }
    else if (!a) await pintar();
    else if (d.resp === 'cambiar') { b.disabled = true; try { const x = await api(`/api/respuestas/${a.id}`); if (x.editable) editar(x); else avisar('Esta respuesta tiene opciones que solo se pueden cambiar en zernio.com.'); } finally { b.disabled = false; } }
    else if (d.resp === 'borrar' && !confirm(`¿Borrar «${a.nombre}»? Dejará de contestar y no se puede deshacer.`)) return true;
    else { b.disabled = true; try { if (d.resp === 'actividad') await actividad(a); else { await api(`/api/respuestas/${a.id}/${d.resp}`, {}); await pintar(); } } finally { b.disabled = false; } }
    return true;
  }
  caja.addEventListener('change', e => { if (!e.target.closest('#respuesta')) return; if (e.target.name === 'cuenta') { caja.querySelector('[name=video]').innerHTML = '<option value="">Todos mis videos</option>'; videos(); } segun(); });
  return {pagina, enviar, pulsar};
})();
