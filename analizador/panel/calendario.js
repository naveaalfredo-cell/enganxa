'use strict';
const Cal = (() => {
  const caja = document.querySelector('#editor');
  const ESTADOS = {borrador: 'Borrador', programada: 'Preparando el envío', enviando: 'Enviando a Zernio', agendada: 'Programado en Zernio', procesando: 'Subido, Instagram lo procesa', lista: 'Listo, espera su hora', publicando: 'Publicando', publicada: 'Publicado', fallida: 'No se publicó', perdida: 'Se pasó la hora'};
  const REDES = {instagram: 'Instagram', tiktok: 'TikTok'};
  const TIPOS = {'': 'Reel', MANUAL: 'Trial Reel', SS_PERFORMANCE: 'Trial Reel'};
  const PERMISOS = 'instagram_basic, instagram_content_publish, pages_show_list, pages_read_engagement, business_management';
  const clase = p => ['fallida', 'perdida'].includes(p.estado) ? 'fallo' : ['borrador', 'publicada'].includes(p.estado) ? p.estado : 'viva';
  const hora = s => new Date(s * 1000).toLocaleTimeString('es', {hour: '2-digit', minute: '2-digit'});
  const dia = s => new Date(s * 1000).toLocaleDateString('es', {weekday: 'long', day: 'numeric', month: 'long'});
  const local = s => { const d = new Date(s * 1000); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
  const titulo = p => recortar((p.texto || p.nombre || 'Sin texto').replace(/\s+/g, ' '), 70);
  let mes = new Date(new Date().setDate(1)), datos = {publicaciones: []}, actual = null, archivo = null, blob = '', carga = null;

  const ficha = p => `<li class="pub"><img src="/portada/${p.archivo}.jpg?${p.rev}" alt=""><div><h3>${esc(titulo(p))}</h3>
<p><b class="est ${clase(p)}">${ESTADOS[p.estado]}</b> ${p.red === 'tiktok' ? 'TikTok' : TIPOS[p.prueba]}${p.usuario ? ` en @${esc(p.usuario)}` : ''}${p.cuando ? `, ${dia(p.cuando)} a las ${hora(p.cuando)}` : ''}</p>${p.error ? `<p class="${clase(p) === 'fallo' ? 'mal' : 'sub'}">${esc(p.error)}</p>` : ''}
<div class="acc">${p.enlace ? `<a href="${esc(p.enlace)}" target="_blank" rel="noopener noreferrer">Ver en ${REDES[p.red]}</a>` : ''}${['publicada', 'publicando', 'enviando'].includes(p.estado) ? '' : `<button data-pub="${p.id}">Abrir</button>`}${['publicando', 'enviando'].includes(p.estado) ? '' : `<button class="no" data-quitar="${p.id}">${p.estado === 'publicada' ? 'Quitar de la lista' : 'Quitar'}</button>`}</div></div></li>`;

  function rejilla(l) {
    const a = mes.getFullYear(), m = mes.getMonth(), huecos = (new Date(a, m, 1).getDay() + 6) % 7, dias = new Date(a, m + 1, 0).getDate(), hoy = new Date().toDateString();
    let h = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'].map(d => `<div class="dsem">${d}</div>`).join('') + '<div class="dia vacio"></div>'.repeat(huecos);
    for (let i = 1; i <= dias; i++) {
      const f = new Date(a, m, i), suyas = l.filter(p => p.cuando && new Date(p.cuando * 1000).toDateString() === f.toDateString());
      h += `<div class="dia${f.toDateString() === hoy ? ' hoy' : ''}"><span>${i}</span>${suyas.map(p => `<button class="${clase(p)}" ${['publicada', 'publicando', 'enviando'].includes(p.estado) ? 'disabled' : `data-pub="${p.id}"`} title="${esc(ESTADOS[p.estado])}: ${esc(titulo(p))}">${hora(p.cuando)} ${esc(recortar(titulo(p), 24))}</button>`).join('')}</div>`;
    }
    return `<div class="mes"><button data-mes="-1" aria-label="Mes anterior">‹</button><h2>${mes.toLocaleDateString('es', {month: 'long', year: 'numeric'})}</h2><button data-mes="1" aria-label="Mes siguiente">›</button></div><div class="cuadro">${h}</div>`;
  }

  async function pagina() {
    datos = await api('/api/calendario');
    const l = datos.publicaciones, z = datos.zernio, m = datos.meta, cs = datos.cuentas, listo = cs.some(c => c.bien), grupo = (t, xs) => xs.length ? `<h2>${t}</h2><ul class="pubs">${xs.map(ficha).join('')}</ul>` : '';
    const suyas = z.cuentas.map(c => `<li><strong>@${esc(c.usuario)}</strong> ${REDES[c.red]}${c.bien ? '' : ' <span class="mal">desconectada, vuelve a conectarla</span>'}</li>`).join('');
    const conexion = z.conectado ? `<div class="conexion"><div><p>Publicas con Zernio en:</p>${suyas ? `<ul>${suyas}</ul>` : '<p class="sub">Todavía no hay redes. Conecta la primera.</p>'}</div><div class="acc">${Object.entries(REDES).map(([k, t]) => z.cuentas.some(c => c.red === k && c.bien) ? '' : `<button class="si" data-enlazar="${k}">Conectar ${t}</button>`).join('')}<button data-actualizar-z>Actualizar cuentas</button><button data-desconectar-z>Desconectar</button></div></div>`
      : `<div class="conexion"><p>${esc(z.aviso) || 'Conecta Zernio para publicar en Instagram y TikTok. Mientras tanto puedes guardar borradores.'}</p><button class="${cs.length ? '' : 'si'}" data-zernio>Conectar Zernio</button></div>`;
    return `<h1>Calendario</h1><p class="sub">Programa Reels, Trial Reels y videos de TikTok. ${m ? 'Lo de Zernio se publica aunque el PC esté apagado. Lo de Meta necesita el PC encendido y Enganxa abierto.' : 'Cuando un video sale como «Programado en Zernio», ya puedes apagar el PC.'}</p>
${conexion}${m ? `<div class="conexion"><p>${m.id ? `Conexión directa con Meta: <strong>@${esc(m.usuario)}</strong>` : esc(m.aviso)}</p><button data-desconectar>Desconectar</button></div>` : z.conectado ? '' : '<p class="sub">¿Prefieres conectar con Meta directamente? Es más largo y el PC tiene que quedar encendido. <button data-conectar>Ver los pasos de Meta</button></p>'}
<button class="${listo ? 'si' : ''}" data-nueva>Nueva publicación</button>
${grupo('Necesitan tu atención', l.filter(p => clase(p) === 'fallo'))}${rejilla(l)}
${grupo('Próximas', l.filter(p => clase(p) === 'viva'))}${grupo('Borradores', l.filter(p => p.estado === 'borrador'))}${grupo('Publicadas', l.filter(p => p.estado === 'publicada').reverse().slice(0, 30))}`;
  }

  function soltar() { if (blob) URL.revokeObjectURL(blob); blob = ''; carga?.abort(); carga = null; }
  const revisar = () => {
    const red = [...caja.querySelectorAll('[name=cuentas]')].filter(x => x.checked || x.tagName === 'SELECT').map(x => datos.cuentas.find(c => c.id === x.value)?.red);
    caja.querySelector('#de-tiktok').hidden = !red.includes('tiktok'); caja.querySelector('#de-instagram').hidden = red.length > 0 && !red.includes('instagram');
  };
  function editar(p, ya) {
    soltar(); actual = p; archivo = ya || null;
    const cs = datos.cuentas.filter(c => c.bien), listo = cs.length > 0, tt = JSON.parse(p?.opciones || '{}'), nombre = c => `@${esc(c.usuario)}, ${REDES[c.red]}${c.via ? '' : ' (Meta)'}`;
    const donde = !listo ? '' : p ? `<label>Dónde<select name="cuentas">${cs.some(c => c.id === p.ig) ? '' : '<option value="">Elige la cuenta</option>'}${cs.map(c => `<option value="${esc(c.id)}"${c.id === p.ig ? ' selected' : ''}>${nombre(c)}</option>`).join('')}</select></label>`
      : `<fieldset><legend>Dónde</legend>${cs.map((c, i) => `<label class="marca"><input type="checkbox" name="cuentas" value="${esc(c.id)}"${i ? '' : ' checked'}> ${nombre(c)}</label>`).join('')}</fieldset>`;
    caja.innerHTML = `<div class="dentro"><div class="arriba"><h2>${p ? 'Cambiar publicación' : 'Nueva publicación'}</h2><button type="button" data-cerrar-editor>Cerrar</button></div>
<form id="publicar" class="editor"><div class="lado">${p || ya ? `<img src="/portada/${(p || ya).archivo}.jpg?${p?.rev || 0}" alt="Portada">` : `<label>Video<input type="file" name="video" accept="video/*" required></label><video controls muted playsinline hidden></video><button type="button" data-portada hidden>Usar este fotograma de portada</button>`}<p id="carga" class="sub" role="status"></p></div>
<div class="campos">${donde}<label>Texto<textarea name="texto" rows="7" maxlength="2200">${esc(p?.texto)}</textarea></label>
<label id="de-instagram">Tipo en Instagram<select name="prueba"><option value="">Reel normal: lo ven tus seguidores</option><option value="MANUAL">Trial Reel: tú decides si pasa a tus seguidores</option><option value="SS_PERFORMANCE">Trial Reel: pasa solo a tus seguidores si funciona</option></select></label>
<label>Segundo de la portada<input type="number" name="portada" min="0" max="900" step="0.1" value="${(p?.portada_ms || 0) / 1000}"></label>
<label>Día y hora<input type="datetime-local" name="cuando" value="${p?.cuando ? local(p.cuando) : ''}"></label>
<fieldset id="de-tiktok" hidden><legend>En TikTok saldrá público. Permitir:</legend>${[['comentarios', 'Comentarios'], ['duos', 'Dúos'], ['pegar', 'Pegar (Stitch)']].map(([k, t]) => `<label class="marca"><input type="checkbox" name="${k}"${tt[k] ? ' checked' : ''}> ${t}</label>`).join('')}
<label class="marca ancha"><input type="checkbox" name="permiso"> Vi el video y autorizo publicarlo en TikTok. Acepto su <a href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank" rel="noopener noreferrer">confirmación de uso de música</a>.</label></fieldset>
<p id="fallo" class="mal" role="alert" hidden></p>
<div class="acc"><button class="si" name="que" value="programar" ${listo ? '' : 'disabled'}>Programar</button><button name="que" value="ahora" ${listo ? '' : 'disabled'}>Publicar ahora</button><button name="que" value="borrador">Guardar borrador</button></div>${listo ? '' : '<p class="sub">Para programar o publicar, conecta antes una red.</p>'}</div></form></div>`;
    caja.querySelector('[name=prueba]').value = p?.prueba || ''; revisar();
    if (!caja.open) caja.showModal();
  }
  function conZernio() {
    soltar();
    caja.innerHTML = `<div class="dentro"><div class="arriba"><h2>Conectar Zernio</h2><button type="button" data-cerrar-editor>Cerrar</button></div>
<ol class="pasos"><li><strong>Crea tu cuenta.</strong> Entra en <a href="https://zernio.com" target="_blank" rel="noopener noreferrer">zernio.com</a> y regístrate. Las 2 primeras redes son gratis y no piden tarjeta.</li>
<li><strong>Crea una clave.</strong> Abre <a href="https://zernio.com/dashboard/api-keys" target="_blank" rel="noopener noreferrer">API keys</a>, pulsa «Create API key», ponle de nombre Enganxa y cópiala.</li>
<li><strong>Pégala aquí</strong> y pulsa Conectar. Después aparecerán los botones para conectar Instagram y TikTok.</li></ol>
<form id="zernio"><label>Clave de Zernio<input name="clave" type="password" required autocomplete="off"></label><button class="si">Conectar</button></form>
<p id="fallo" class="mal" role="alert" hidden></p><p class="sub">Pégala solo aquí, nunca en un chat. Queda cifrada en este PC. Tu Instagram tiene que ser profesional (creador o empresa), y los Trial Reels piden 200 seguidores o más.</p></div>`;
    if (!caja.open) caja.showModal();
  }
  async function enlazar(red) {
    const {url} = await api('/api/zernio/enlazar', {red});
    if (!url) return api('/api/zernio/actualizar', {}).then(pintar);
    soltar();
    caja.innerHTML = `<div class="dentro"><div class="arriba"><h2>Conectar ${REDES[red]}</h2><button type="button" data-cerrar-editor>Cerrar</button></div>
<ol class="pasos"><li><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Abre la página de ${REDES[red]}</a>, entra con tu cuenta y acepta los permisos.</li><li>Cuando Zernio diga que está conectada, vuelve aquí y pulsa el botón.</li></ol><button class="si" data-actualizar-z>Ya la conecté</button></div>`;
    if (!caja.open) caja.showModal();
  }
  function conectar() {
    soltar();
    caja.innerHTML = `<div class="dentro"><div class="arriba"><h2>Conectar Instagram</h2><button type="button" data-cerrar-editor>Cerrar</button></div>
<ol class="pasos"><li><strong>Prepara tu cuenta.</strong> Tu Instagram tiene que ser profesional (creador o empresa) y estar vinculado a una página de Facebook tuya.</li>
<li><strong>Crea la app.</strong> Es gratis. Entra en <a href="https://developers.facebook.com/apps/creation/" target="_blank" rel="noopener noreferrer">Meta para desarrolladores</a>, ponle un nombre (por ejemplo, «Mi calendario») y elige el caso de uso «Administrar mensajes y contenido en Instagram». Cuando pregunte por el negocio, di que no quieres conectar uno todavía. No hace falta publicar la app.</li>
<li><strong>Añade los permisos.</strong> En tu app, abre Casos de uso, pulsa «Personalizar» y añade estos: <code>${PERMISOS}</code>.</li>
<li><strong>Genera el token.</strong> Abre el <a href="https://developers.facebook.com/tools/explorer" target="_blank" rel="noopener noreferrer">Explorador de la API Graph</a>, elige tu app y un token de usuario, marca los mismos permisos y pulsa «Generar token de acceso». En la ventana de Facebook, selecciona tu página y tu Instagram.</li>
<li><strong>Copia los datos de la app.</strong> Están en Configuración de la app, Básica: el identificador y la clave secreta.</li></ol>
<form id="conexion"><label>Identificador de la app<input name="app" required inputmode="numeric" autocomplete="off"></label><label>Clave secreta<input name="secreta" type="password" required autocomplete="off"></label><label>Token de acceso<input name="permiso" type="password" required autocomplete="off"></label><div id="elegir" hidden></div><button class="si">Conectar</button></form>
<p id="fallo" class="mal" role="alert" hidden></p><p class="sub">Pégalos solo aquí, nunca en un chat. La clave secreta se usa una vez y no se guarda. El permiso queda cifrado en este PC.</p></div>`;
    if (!caja.open) caja.showModal();
  }
  const fallo = t => { const f = caja.querySelector('#fallo'); if (f) { f.hidden = !t; f.textContent = t || ''; if (t) f.scrollIntoView({block: 'nearest'}); } };

  function subir(f) {
    return new Promise((ok, mal) => {
      const x = carga = new XMLHttpRequest(), e = caja.querySelector('#carga');
      x.open('POST', '/api/subida?nombre=' + encodeURIComponent(f.name)); x.setRequestHeader('X-Enganxa', '1');
      x.upload.onprogress = v => { e.textContent = v.loaded < v.total ? `Copiando ${Math.round(v.loaded / v.total * 100)} %` : 'Preparando el video…'; };
      x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch {} x.status === 200 ? ok(j) : mal(new Error(j.error || 'No se pudo copiar el video.')); };
      x.onerror = () => mal(new Error('No se pudo copiar el video. Comprueba que Enganxa siga abierto.')); x.onabort = () => mal(null);
      x.send(f);
    });
  }
  async function enviar(form, boton) {
    const f = new FormData(form); fallo('');
    const bs = [...form.elements], antes = bs.map(b => b.disabled); bs.forEach(b => b.disabled = true);
    try {
      if (form.id === 'zernio') await api('/api/zernio/conectar', Object.fromEntries(f));
      else if (form.id === 'conexion') {
        const r = await api('/api/instagram/conectar', Object.fromEntries(f));
        if (r.elegir) {
          const z = form.querySelector('#elegir'); z.hidden = false;
          z.innerHTML = `<label>¿Qué cuenta?<select name="elegida">${r.elegir.map(c => `<option value="${esc(c.id)}">@${esc(c.usuario)}</option>`).join('')}</select></label>`;
          return;
        }
      } else {
        const que = boton?.value || 'borrador', d = {texto: f.get('texto'), prueba: f.get('prueba'), portada: f.get('portada') || 0, cuando: null, cuentas: f.getAll('cuentas'), tiktok: Object.fromEntries(['comentarios', 'duos', 'pegar', 'permiso'].map(k => [k, f.has(k)]))};
        const elegidas = datos.cuentas.filter(c => d.cuentas.includes(c.id));
        if (que !== 'borrador' && !elegidas.length) throw new Error('Elige dónde publicar.');
        if (que !== 'borrador' && elegidas.some(c => c.red === 'tiktok') && !d.tiktok.permiso) throw new Error('Marca la autorización de TikTok para publicarlo allí.');
        if (que === 'programar') {
          if (!f.get('cuando')) throw new Error('Elige el día y la hora.');
          d.cuando = new Date(f.get('cuando')).getTime() / 1000;
          if (d.cuando < Date.now() / 1000) throw new Error('Esa hora ya pasó. Elige otra o pulsa «Publicar ahora».');
        } else if (que === 'ahora') {
          if (!confirm(`¿Publicar ahora en ${elegidas.map(c => `@${c.usuario} (${REDES[c.red]})`).join(' y ')}?`)) return;
          d.cuando = Date.now() / 1000;
        }
        if (actual) { d.id = actual.id; d.rev = actual.rev; }
        else { archivo ||= await subir(form.video.files[0]); Object.assign(d, {archivo: archivo.archivo, nombre: archivo.nombre}); if (que === 'ahora') d.cuando = Date.now() / 1000; }
        await api('/api/calendario', d);
        if (archivo?.aviso) avisar(archivo.aviso, true);
      }
      caja.close(); await pintar(); mirar();
    } catch (x) { if (x) fallo(x.message); } finally { bs.forEach((b, i) => b.disabled = antes[i]); const c = caja.querySelector('#carga'); if (c) c.textContent = ''; }
  }

  caja.addEventListener('close', () => { if (caja.open) return; soltar(); caja.innerHTML = ''; });
  caja.addEventListener('change', e => {
    if (e.target.name === 'cuentas') return revisar();
    if (e.target.name !== 'video') return;
    if (blob) URL.revokeObjectURL(blob);
    archivo = null; blob = e.target.files[0] ? URL.createObjectURL(e.target.files[0]) : '';
    const v = caja.querySelector('video'); v.hidden = caja.querySelector('[data-portada]').hidden = !blob; if (blob) v.src = blob; else v.removeAttribute('src');
  });
  async function pulsar(d) {
    if ('nueva' in d) editar(null);
    else if (d.pub) { const p = datos.publicaciones.find(x => x.id === d.pub); if (p) editar(p); }
    else if ('conectar' in d) conectar();
    else if ('zernio' in d) conZernio();
    else if (d.enlazar) await enlazar(d.enlazar);
    else if ('actualizarZ' in d) { await api('/api/zernio/actualizar', {}); if (caja.open) caja.close(); await pintar(); }
    else if ('desconectarZ' in d) { const activas = await api('/api/respuestas').then(r => r.lista.filter(a => a.activa).length, () => -1); if (confirm(`¿Desconectar Zernio? Lo programado se quitará de allí y pasará a borradores.${activas > 0 ? ` Tienes ${activas} respuestas automáticas activas: seguirán contestando aunque desconectes. Si no quieres, cancela y páusalas antes en Respuestas.` : activas < 0 ? ' Si tienes respuestas automáticas activas, seguirán contestando.' : ''}`)) { const r = await api('/api/zernio/desconectar', {}); await pintar(); if (r.quedan) avisar(`${r.quedan} publicaciones siguen programadas en Zernio. Quítalas en zernio.com o se publicarán.`, true); } }
    else if ('cerrarEditor' in d) caja.close();
    else if ('portada' in d) caja.querySelector('[name=portada]').value = caja.querySelector('video').currentTime.toFixed(1);
    else if (d.mes) { mes = new Date(mes.getFullYear(), mes.getMonth() + +d.mes, 1); await pintar(); document.querySelector(`[data-mes="${d.mes}"]`)?.focus(); }
    else if ('desconectar' in d) { if (confirm('¿Desconectar Meta? Lo programado por ahí pasará a borradores.')) { await api('/api/instagram/desconectar', {}); await pintar(); } }
    else if (d.quitar) {
      const p = datos.publicaciones.find(x => x.id === d.quitar);
      if (confirm(p?.estado === 'publicada' ? '¿Quitar de esta lista? En tu red social seguirá publicado.' : '¿Quitar esta publicación? No se publicará.')) { await api(`/api/calendario/${d.quitar}/borrar`, {historial: p?.estado === 'publicada'}); await pintar(); }
    }
    else return false;
    return true;
  }
  return {pagina, pulsar, enviar, con: a => editar(null, a)};
})();
