'use strict';
const Crear = (() => {
  const REDES = {tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', reddit: 'Reddit', hackernews: 'Hacker News', web: 'Web'};
  const dolares = x => x == null ? 'sin dato' : x.toLocaleString('es', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' $';
  const x = v => v == null ? 's/d' : v.toLocaleString('es', {maximumFractionDigits: 2}) + '×';
  const enlace = (url, t) => /^https:\/\//.test(url || '') ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${t}</a>` : t;
  let tema = '', antes = {}, datosG = null, datosI = null;

  // ---------------------------------------------------------------- ideas
  async function ideas() {
    const d = datosI = await api('/api/ideas');
    return `<h1>Ideas</h1><p class="sub">Mira de qué se habló en los últimos 30 días y saca ideas que encajen contigo. Cada idea enlaza las publicaciones en las que se apoya. Tarda de 2 a 4 minutos y usa los créditos de tu IA.</p>
<form data-crear="ideas"><label>Tema<input name="tema" maxlength="90" placeholder="${d.nicho ? `Vacío: usa tu nicho, ${esc(d.nicho)}` : 'edición de video, repostería…'}"></label>
${d.apify ? `<label class="marca"><input type="checkbox" name="pagar"> Incluir TikTok e Instagram (como mucho ${dolares(d.tope)} de tu saldo de Apify)</label>` : ''}<button class="si">Buscar ideas</button></form>
${d.apify ? '<p class="sub">Apify está conectado. <button data-apify-fuera>Desconectar</button></p>' : `<details><summary>Añadir TikTok e Instagram con Apify (recomendado)</summary><p>Sin Apify solo se miran YouTube, Reddit y Hacker News, y en español suelen dar poco. Apify regala unos 5 $ de uso al mes y cada búsqueda cuesta como mucho ${dolares(d.tope)}.</p>
<ol class="pasos"><li>Crea tu cuenta gratis en <a href="https://console.apify.com/sign-up" target="_blank" rel="noopener noreferrer">Apify</a>.</li><li>Abre <a href="https://console.apify.com/settings/integrations" target="_blank" rel="noopener noreferrer">API &amp; Integrations</a> y copia tu token personal.</li><li>Pégalo aquí, nunca en un chat. Queda cifrado en este PC.</li></ol>
<form data-crear="apify"><label>Token de Apify<input name="clave" type="password" required autocomplete="off"></label><button class="si">Conectar Apify</button></form></details>`}
${d.lista.map(b => `<div class="fila"><h2>${esc(b.tema)}</h2><button class="no" data-borrar-crear="ideas/${b.id}">Quitar</button></div><p class="sub">${fecha(b.creada)}, ${b.leidas} publicaciones leídas${b.gasto == null ? '' : `, gasto en Apify: ${dolares(b.gasto)}`}. ${b.avisos.map(esc).join(' ')}</p>
<div class="tarjetas">${b.ideas.map((i, k) => `<article class="tarjeta"><h3>${esc(i.titulo)}</h3><p class="hook">«${esc(i.hook)}»</p><p>${esc(i.angulo)}</p><p class="sub">${esc(i.porque)}</p>
<ul>${i.fuentes.map(f => `<li>${enlace(f.url, `${REDES[f.red] || esc(f.red)}${f.autor ? ' de @' + esc(f.autor) : ''}`)}${f.vistas == null ? '' : `, ${corto(f.vistas)} vistas`}: ${esc(recortar(f.texto, 80))}</li>`).join('')}</ul><button data-idea="${b.id}:${k}">Escribir guiones con esta idea</button></article>`).join('')}</div>`).join('') || '<p>Todavía no hay ideas guardadas.</p>'}`;
  }

  // ---------------------------------------------------------------- guiones
  const texto = g => `${g.titulo}\n${g.duracion} s, ${g.formato}\n\nHOOK: ${g.hook}\nEN PANTALLA: ${g.pantalla}\n\n${g.desarrollo}\n\nCIERRE: ${g.cta}\n\nENTREGA: ${g.entrega}${g.post ? `\n\nTEXTO PARA PUBLICAR:\n${g.post}` : ''}`;
  const citas = l => l.map(p => `${enlace(p.url, `«${esc(p.titulo)}»`)} de @${esc(p.usuario)} (${x(p.rendimiento)})`).join(', ');
  const guion = (g, ref) => { const s = g.simulacion; return `<article class="tarjeta"><div class="fila"><h3>${esc(g.titulo)}</h3><span class="nivel ${s.nivel}">Estimación ${s.nivel}</span></div>
<p class="sub">${g.duracion} s, ${esc(g.formato)}, hook de ${esc(g.tipo_hook)}, ${esc(g.emocion)}${g.apuesta ? '. Apuesta: se sale de lo probado' : ''}</p>
<p class="hook">«${esc(g.hook)}»</p>${g.pantalla ? `<p><strong>En pantalla:</strong> ${esc(g.pantalla)}</p>` : ''}<p class="dicho">${esc(g.desarrollo)}</p><p><strong>Cierre:</strong> ${esc(g.cta)}</p><p><strong>Entrega:</strong> ${esc(g.entrega)}</p>${g.post ? `<p><strong>Texto para publicar:</strong></p><p class="dicho">${esc(g.post)}</p>` : ''}
<details><summary>Por qué esta estimación</summary><p>${esc(s.razon)}</p>${s.favor.length ? `<p>A favor: ${citas(s.favor)}.</p>` : ''}${s.contra.length ? `<p>En contra: ${citas(s.contra)}.</p>` : ''}${g.piezas.length ? `<p>Se apoya en: ${citas(g.piezas)}.</p>` : ''}<p class="sub">Estimación basada en patrones sobre ${s.parecidos} videos parecidos. No es una predicción: no ve la hora, la miniatura, la edición ni el audio.</p></details>
<button data-guion="${ref}">Copiar guion</button></article>`; };
  async function guiones() {
    const d = datosG = await api('/api/guiones'), pt = d.patrones, n = d.piezas.length + d.sin_clasificar;
    return `<h1>Guiones</h1><p class="sub">Con la Matriz de Viralidad de ${enlace('https://github.com/soyenriquerocha/matriz-viralidad', 'Enrique Rocha')}: compara cada video con lo normal de su cuenta, busca qué se repite en los que funcionan y escribe 5 guiones. Usa los créditos de tu IA y tarda unos minutos.</p>
${n ? `<form data-crear="guiones"><label>Tema o idea (opcional)<textarea name="tema" rows="2" maxlength="400" placeholder="Vacío: elige dentro de tu nicho">${esc(tema)}</textarea></label><button class="si">Escribir 5 guiones</button></form><p class="sub">Se basa en ${n} videos analizados con voz${n < 20 ? '. Son pocos: analiza más en Cuentas para que los patrones valgan más' : ''}.</p>` : '<p>Primero hacen falta videos analizados con voz. Añade cuentas y pulsa «Analizar» en la pestaña Cuentas.</p>'}
${d.guiones.map(b => `<div class="fila"><h2>${esc(recortar(b.tema || 'Guiones de tu nicho', 80))}</h2><button class="no" data-borrar-crear="guiones/${b.id}">Quitar</button></div><p class="sub">${fecha(b.creado)}, sobre ${b.muestra} videos de ${b.cuentas} cuentas.${b.descartados ? ` ${b.descartados} no se guardaron porque repetían frases de otros videos.` : ''}</p><p>${esc(b.patron)}</p><div class="tarjetas">${b.guiones.map((g, k) => guion(g, `${b.id}:${k}`)).join('')}</div>`).join('')}
${pt.n ? `<h2>El patrón</h2><p>${esc(pt.frase)}</p><div class="rueda"><table><thead><tr><th>Rasgo</th><th>Rendimiento</th><th>Videos</th><th>Aparece en</th><th>Lectura</th></tr></thead><tbody>${pt.filas.filter(f => f.vale || f.clave !== 'tema').map(f => `<tr><td>${f.variable}: ${esc(f.valor)}</td><td>${x(f.rendimiento)}</td><td>${f.n}</td><td>${pct(f.frecuencia)}</td><td>${f.vale ? esc(f.cuadro || {alto: 'funciona', bajo: 'no funciona', normal: 'normal'}[f.nivel]) : 'evidencia insuficiente'}</td></tr>`).join('')}</tbody></table></div>
<p class="sub" style="margin-top:12px">Con menos de 5 videos no se saca ninguna conclusión. Son coincidencias, no causas. La matriz no mide hora, miniatura, edición ni audio.${pt.provisionales.length ? ` Referencia provisional, con menos de 10 videos: ${pt.provisionales.map(u => '@' + esc(u)).join(', ')}.` : ''}</p>
<details><summary>Ver la matriz completa (${d.piezas.length} videos)</summary><div class="rueda"><table class="matriz"><thead><tr>${['Pieza', 'Hook', 'Tipo de hook', 'Tema', 'Formato', 'Duración', 'Emoción', 'CTA', 'Rendimiento', 'Patrón'].map(t => `<th>${t}</th>`).join('')}</tr></thead><tbody>${d.piezas.map(p => `<tr><td>${enlace(p.url, esc(p.titulo))}<br><span class="sub">@${esc(p.usuario)}</span></td>${[p.hook, p.tipo_hook, p.tema, p.formato, p.duracion == null ? 's/d' : p.duracion + ' s', p.emocion, p.cta, x(p.rendimiento), p.patron].map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>` : ''}`;
  }

  // ---------------------------------------------------------------- Cutframe
  async function editor() {
    const d = await api('/api/cutframe');
    if (!d.confirmar) setTimeout(abrirCutframe);
    else return `<h1>Cutframe</h1><p>Encontré Cutframe en esta carpeta:</p><pre>${esc(d.confirmar)}</pre><p class="sub">Al confirmarla, Enganxa ejecutará el programa que hay dentro. Hazlo solo si es tu copia de Cutframe.</p><button class="si" data-confirmar-cutframe="${esc(d.confirmar)}">Es mi Cutframe, usarlo</button>`;
    return `<div class="fila" id="cola"><h1>Cutframe</h1><div class="acc"><label class="boton">Añadir video<input type="file" id="para-cutframe" accept="video/*"></label>${d.exportados.length ? `<select id="exportado" aria-label="Video exportado">${d.exportados.map(e => `<option>${esc(e.nombre)}</option>`).join('')}</select><button class="si" data-exportado>Llevar al Calendario</button>` : ''}<button data-exportados>Actualizar exportados</button><button data-ventana>Abrir en ventana aparte</button></div></div>
<div id="hueco"><p role="status">Abriendo Cutframe…</p></div><p class="sub" style="margin-top:10px">El video que elijas se añade a los medios del proyecto abierto en Cutframe. Al exportar allí, aparece arriba para programarlo.</p>`;
  }
  async function abrirCutframe() {
    const h = $('#hueco'); if (!h) return;
    try {
      const r = await api('/api/cutframe/abrir', {});
      if (!h.isConnected) return;
      if (!r.dentro || !/^http:\/\/127\.0\.0\.1:\d+\/$/.test(r.url)) { h.innerHTML = '<p>Tu Cutframe todavía no permite mostrarse dentro de otra página. Ábrelo en su ventana: los botones de arriba funcionan igual.</p><button class="si" data-ventana>Abrir Cutframe</button>'; return; }
      const f = document.createElement('iframe'); f.id = 'cutframe'; f.title = 'Cutframe, editor de video'; f.allow = 'clipboard-read; clipboard-write; microphone; fullscreen; autoplay'; f.src = r.url; h.replaceChildren(f);
    } catch (e) { if (h.isConnected) h.innerHTML = `<p class="mal">${esc(e.message)}</p>`; }
  }
  document.addEventListener('change', async e => {
    if (e.target.id !== 'para-cutframe' || !e.target.files[0]) return;
    const f = e.target.files[0]; e.target.disabled = true; avisar(`Copiando ${f.name} a Cutframe`);
    try {
      const r = await fetch('/api/cutframe/subida?nombre=' + encodeURIComponent(f.name), {method: 'POST', headers: {'X-Enganxa': '1'}, body: f}), j = await r.json();
      if (!r.ok) throw new Error(j.error);
      avisar(`${f.name} ya está en los medios de Cutframe.`); setTimeout(() => avisar(''), 4000);
    } catch (x) { avisar(x.message || 'No se pudo copiar el video.', true); } finally { e.target.disabled = false; e.target.value = ''; }
  });

  // ---------------------------------------------------------------- órdenes
  async function enviar(form) {
    const f = new FormData(form), que = form.dataset.crear, b = form.querySelector('button'); b.disabled = true;
    try {
      if (que === 'apify') { await api('/api/apify/conectar', {clave: f.get('clave')}); form.reset(); await pintar(); return; }
      if (que === 'guiones') tema = f.get('tema');
      await api('/api/' + que, {tema: f.get('tema'), pagar: f.has('pagar')});
      document.activeElement?.blur(); await mirar();
    } catch (x) { avisar(x.message, true); } finally { b.disabled = false; }
  }
  const de = (l, ref, k) => { const [id, i] = ref.split(':'); return l.find(b => b.id === id)[k][+i]; };
  async function pulsar(d, b) {
    if (d.idea) { const i = de(datosI.lista, d.idea, 'ideas'); tema = `${i.titulo}. ${i.angulo}`.slice(0, 400); location.hash = 'guiones'; }
    else if (d.guion) await copiar(texto(de(datosG.guiones, d.guion, 'guiones')), b);
    else if (d.borrarCrear) { if (confirm('¿Quitar este grupo? No se puede deshacer.')) { await api(`/api/${d.borrarCrear}/borrar`, {}); await pintar(); } }
    else if ('apifyFuera' in d) { if (confirm('¿Desconectar Apify?')) { await api('/api/apify/desconectar', {}); await pintar(); } }
    else if (d.confirmarCutframe) { await api('/api/cutframe/confirmar', {carpeta: d.confirmarCutframe}); await pintar(); }
    else if ('ventana' in d) await api('/api/cutframe/ventana', {});
    else if ('exportados' in d) {
      const l = (await api('/api/cutframe')).exportados, s = $('#exportado');
      if (!l.length) avisar('Cutframe todavía no tiene videos exportados.', true);
      else if (s) s.innerHTML = l.map(e => `<option>${esc(e.nombre)}</option>`).join('');
      else b.insertAdjacentHTML('beforebegin', `<select id="exportado" aria-label="Video exportado">${l.map(e => `<option>${esc(e.nombre)}</option>`).join('')}</select><button class="si" data-exportado>Llevar al Calendario</button>`);
    } else if ('exportado' in d) {
      const nombre = $('#exportado').value; b.disabled = true; avisar('Preparando el video');
      try { const a = await api('/api/cutframe/exportado', {nombre}); avisar(a.aviso || '', !!a.aviso); history.pushState(null, '', '#calendario'); await pintar(); Cal.con(a); } finally { b.disabled = false; if (!$('#estado').classList.contains('mal')) avisar(''); }
    } else return false;
    return true;
  }
  async function seguir(s) {
    for (const k of ['ideas', 'guiones']) {
      const acabo = k in antes && antes[k] !== s[k].vez; antes[k] = s[k].vez;
      if (!acabo) continue;
      if (s[k].error) avisar(s[k].error, true);
      else if (location.hash === '#' + k) await pintar();
      else { avisar(k === 'ideas' ? 'Tus ideas están listas en la pestaña Ideas.' : 'Tus guiones están listos en la pestaña Guiones.'); setTimeout(() => avisar(''), 6000); }
    }
  }
  return {ideas, guiones, editor, enviar, pulsar, seguir};
})();
