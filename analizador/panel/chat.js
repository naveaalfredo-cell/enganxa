'use strict';
// El chat de Enganxa. Todo lo que llega se escapa antes de darle formato.
const Chat = (() => {
  let id = '', msgs = [], corte = null, tarea = null, apertura = 0, paso = '', borrador = '';
  const ideas = ['¿Qué cambiarías del inicio de mis videos más flojos?', 'Busca cuentas de mi nicho y dime qué puedo aprender de ellas', 'Escríbeme 10 hooks para esta semana', 'Hazme una estrategia de 4 semanas', 'Compara mi cuenta con las de referencia'];

  const linea = t => esc(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  const celdas = l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
  function formato(texto) {
    const ls = texto.split('\n'), sal = [];
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i]; let m;
      if (!l.trim() || /^\s*([-*_])\1{2,}\s*$/.test(l)) continue;
      if (/^```/.test(l)) { const c = []; while (++i < ls.length && !/^```/.test(ls[i])) c.push(ls[i]); sal.push(`<pre>${esc(c.join('\n'))}</pre>`); }
      else if (m = l.match(/^(#{1,4})\s+(.*)/)) sal.push(`<h3>${linea(m[2])}</h3>`);
      else if (/^\s*\|/.test(l) && /^\s*\|?[\s:|-]+\|?\s*$/.test(ls[i + 1] || '') && (ls[i + 1] || '').includes('-')) {
        const cab = celdas(l), filas = []; i++;
        while (/^\s*\|/.test(ls[i + 1] || '')) filas.push(celdas(ls[++i]));
        sal.push(`<div class="rueda"><table><thead><tr>${cab.map(c => `<th>${linea(c)}</th>`).join('')}</tr></thead><tbody>${filas.map(f => `<tr>${f.map(c => `<td>${linea(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      } else if (m = l.match(/^\s*([-*•]|\d+[.)])\s+/)) {
        const num = /\d/.test(m[1]), ini = num ? parseInt(m[1]) : 1, it = [];
        const es = x => num ? /^\s*\d+[.)]\s+/.test(x) : /^\s*[-*•]\s+/.test(x);
        for (; i < ls.length; i++) {
          if (es(ls[i])) it.push(ls[i].replace(/^\s*([-*•]|\d+[.)])\s+/, ''));
          else if (/^\s{2,}\S/.test(ls[i])) it[it.length - 1] += '\n' + ls[i].trim().replace(/^[-*•]\s+/, '');
          else if (!ls[i].trim() && es(ls[i + 1] || '')) continue;
          else break;
        }
        i--;
        sal.push(`<${num ? `ol start="${ini}"` : 'ul'}>${it.map(x => `<li>${x.split('\n').map(linea).join('<br>')}</li>`).join('')}</${num ? 'ol' : 'ul'}>`);
      } else if (/^>\s?/.test(l)) sal.push(`<blockquote>${linea(l.replace(/^>\s?/, ''))}</blockquote>`);
      else { const p = [l]; while (ls[i + 1]?.trim() && !/^\s*([-*•]\s|\d+[.)]\s|\||#{1,4}\s|>|```)/.test(ls[i + 1])) p.push(ls[++i]); sal.push(`<p>${p.map(linea).join('<br>')}</p>`); }
    }
    return sal.join('');
  }

  const visible = () => !!$('#chat');
  const uno = (m, i) => `<article class="m ${m.rol}">${m.rol === 'persona' ? `<p>${esc(m.texto)}</p>` : formato(m.texto) + (corte && i === msgs.length - 1 ? '' : `<button data-chat="copiar" data-i="${i}">Copiar</button>`)}</article>`;
  const hilo = () => msgs.length ? msgs.map(uno).join('') + (corte ? `<p class="paso" role="status">${esc(paso || 'Pensando')}…</p>` : '')
    : `<div class="vacio"><h1>Pregúntale a Enganxa</h1><p class="sub">Conoce las cuentas y los videos que tienes guardados, y puede buscar cuentas de tu nicho.</p><div class="ideas">${ideas.map(t => `<button data-chat="idea">${t}</button>`).join('')}</div></div>`;
  const pagina = async () => `<div class="chat"><div class="barra"><select id="chats" aria-label="Chats guardados"></select><button data-chat="nuevo">Nuevo chat</button><button data-chat="borrar" class="no" ${id ? '' : 'hidden'}>Borrar chat</button></div>
<div id="hilo">${hilo()}</div>
<form id="chat"><textarea name="texto" rows="2" maxlength="8000" aria-label="Tu pregunta" placeholder="Escribe tu pregunta">${esc(borrador)}</textarea><button class="si" ${corte ? 'type="button" data-chat="parar"' : ''}>${corte ? 'Parar' : 'Enviar'}</button></form></div>`;

  function refrescar(mover) {
    if (!visible()) return;
    const abajo = innerHeight + scrollY > document.documentElement.scrollHeight - 160;
    $('#hilo').innerHTML = hilo();
    const b = $('#chat button'); b.textContent = corte ? 'Parar' : 'Enviar'; b.type = corte ? 'button' : 'submit';
    if (corte) b.dataset.chat = 'parar'; else delete b.dataset.chat;
    $('[data-chat=borrar]').hidden = !id || !!corte;
    if (mover || abajo) scrollTo(0, document.documentElement.scrollHeight);
  }
  async function lista() {
    const cs = await api('/api/chats'), s = $('#chats'); if (!s) return;
    s.innerHTML = `<option value="">${cs.length ? 'Chats guardados' : 'Sin chats guardados'}</option>` + cs.map(c => `<option value="${c.id}"${c.id === id ? ' selected' : ''}>${esc(c.titulo)}</option>`).join('');
    s.disabled = !cs.length;
    if (msgs.length) scrollTo(0, document.documentElement.scrollHeight);
  }
  let pendiente = 0;
  const luego = () => { pendiente ||= requestAnimationFrame(() => { pendiente = 0; refrescar(); }); };

  const enviar = texto => corte ? tarea : tarea = responder(texto);
  async function responder(texto) {
    const caja = $('#chat textarea'); texto = (texto ?? caja.value).trim();
    if (!texto || corte) return;
    const mio = corte = new AbortController(), resp = {rol: 'enganxa', texto: ''}; let fin = false, fallo = '';
    msgs = [...msgs, {rol: 'persona', texto}, resp]; paso = ''; caja.value = borrador = ''; refrescar(true);
    try {
      const r = await fetch('/api/chat', {method: 'POST', signal: mio.signal, headers: {'X-Enganxa': '1', 'Content-Type': 'application/json'}, body: JSON.stringify({chat: id, texto})});
      if (!r.ok) throw new Error((await r.json()).error);
      const lector = r.body.pipeThrough(new TextDecoderStream()).getReader(); let resto = '';
      for (;;) {
        const {value, done} = await lector.read(); if (done) break;
        const ls = (resto + value).split('\n'); resto = ls.pop();
        for (const l of ls) {
          const {t, v} = JSON.parse(l);
          if (t === 'chat') { id = v; lista(); }
          else if (t === 'texto') { resp.texto += v; paso = 'Escribiendo'; }
          else if (t === 'paso') { paso = v; mirar(); }
          else if (t === 'fin') fin = true;
          else if (t === 'parado') { fin = true; resp.texto += (resp.texto ? '\n\n' : '') + '*Parado.*'; }
          else if (t === 'error') fallo = v;  // se sigue leyendo: al cerrarse, el servidor ya liberó el chat
        }
        luego();
      }
      if (fallo) throw new Error(fallo);
      if (!fin) throw new Error('La respuesta se cortó antes de terminar.');
    } catch (e) {
      if (e.name === 'AbortError') resp.texto += resp.texto ? '\n\n*Parado.*' : '*Parado.*';
      else { if (!resp.texto) { msgs.splice(-2); if (visible() && !$('#chat textarea').value) $('#chat textarea').value = texto; } avisar(e.message === 'Failed to fetch' ? 'Enganxa está cerrado. Vuelve a abrirlo con «Abrir Enganxa».' : e.message, true); }
    } finally { corte = null; refrescar(); }
  }
  async function parar() {
    if (!corte) return;
    paso = 'Parando'; refrescar();
    if (id) await api(`/api/chats/${id}/parar`, {}); else corte.abort();
    await tarea;
  }
  async function abrir(cual) {
    const yo = ++apertura;
    await parar();
    const l = cual ? await api('/api/chats/' + cual) : [];
    if (yo !== apertura || corte) return;  // mientras tanto se eligió otro chat o se envió algo
    id = cual; msgs = l; refrescar(true); $('#chat textarea')?.focus();
    if (!cual) await lista();
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-chat]'); if (!b) return;
    try {
      switch (b.dataset.chat) {
        case 'idea': return await enviar(b.textContent);
        case 'parar': return await parar();
        case 'nuevo': return await abrir('');
        case 'copiar': return await copiar(msgs[b.dataset.i].texto, b);
        case 'borrar': if (confirm('¿Borrar este chat? No se puede deshacer.')) { await api(`/api/chats/${id}/borrar`, {}); await abrir(''); }
      }
    } catch (x) { avisar(x.message, true); }
  });
  document.addEventListener('change', e => { if (e.target.id === 'chats') abrir(e.target.value).catch(x => avisar(x.message, true)); });
  document.addEventListener('input', e => { if (e.target.closest('#chat')) borrador = e.target.value; });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.closest?.('#chat textarea')) { e.preventDefault(); enviar(); } });
  return {pagina, lista, enviar: () => enviar(), visible, formato};
})();
