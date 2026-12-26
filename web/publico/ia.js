'use strict';
// La IA y el Apify de cada persona. Las claves nunca llegan a esta página: las guarda el servidor en cookies cifradas que JavaScript no puede leer.
const Ia = (() => {
  const MODELOS = {rapida: 'Haiku, la más barata', normal: 'Sonnet, equilibrada', mejor: 'Opus, la mejor y más cara'};
  const AVISO = {lista: 'Tu IA quedó conectada.', negada: 'No diste permiso, así que la IA no se conectó.', caducada: 'La conexión tardó demasiado. Pulsa otra vez «Conectar mi IA».', fallo: 'OpenRouter no completó la conexión. Inténtalo de nuevo.'};
  let e = null, vida = 0, tareas = {}, lanzadas = new Map(), corte = new AbortController();
  const dolar = x => x == null ? 'sin dato' : x > 0 && x < .01 ? 'menos de 0,01 $' : x.toLocaleString('es', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' $';
  const espera = (ms, s) => new Promise((ok, mal) => { const t = setTimeout(ok, ms); s?.addEventListener('abort', () => { clearTimeout(t); mal(new DOMException('', 'AbortError')); }, {once: true}); });

  // Lo que se crea se guarda en este navegador, separado por persona, y se borra al salir.
  const lugar = k => { if (!e?.quien) throw new Fuera('Tu sesión terminó. Vuelve a entrar.'); return `enganxa:${e.quien}:${k}`; };
  const leer = (k, si) => { try { return JSON.parse(localStorage.getItem(lugar(k))) ?? si; } catch { return si; } };
  const poner = (k, v) => { const l = lugar(k); try { localStorage.setItem(l, JSON.stringify(v)); } catch { throw new Error('Este navegador no tiene sitio para guardar más. Quita ideas, guiones o chats antiguos.'); } };
  const modelo = () => { const m = leer('modelo', 'normal'); return Object.hasOwn(MODELOS, m) ? m : 'normal'; };

  async function estado(nuevo) { if (!e || nuevo) { const yo = vida, r = await api('ia_estado'); if (yo !== vida) throw new Fuera(); e = r; heredar(); } return e; }
  // Si cambia el identificador de la persona (por ejemplo, al conectar su primera red), lo que tenía guardado pasa al nuevo.
  function heredar() { for (const x of e.mios) if (x !== e.quien) for (const k of Object.keys(localStorage)) if (k.startsWith(`enganxa:${x}:`)) { const n = `enganxa:${e.quien}:${k.slice(`enganxa:${x}:`.length)}`; try { if (localStorage.getItem(n) === null) { const v = localStorage.getItem(k); localStorage.removeItem(k); localStorage.setItem(n, v); } } catch { /* sin sitio */ } } }
  // Cada petición dice de qué sesión sale: si en otra pestaña entró otra persona, el servidor la rechaza y no gasta nada.
  const cabecera = () => e?.sesion ? {'x-sesion': e.sesion} : {}, OTRA = 'En otra pestaña entró otra cuenta. Recarga la página.';
  // Al salir o cambiar de persona se para todo lo que estuviera en marcha.
  function fin(borrar) { const ids = e?.mios || []; vida++; corte.abort(); corte = new AbortController(); e = null; tareas = {}; lanzadas = new Map(); if (borrar) for (const k of Object.keys(localStorage)) if (ids.some(x => k.startsWith(`enganxa:${x}:`))) localStorage.removeItem(k); }

  async function llamarIa(ruta, d, senal) { // sin turno: una respuesta larga no puede bloquear el calendario
    let r; try { r = await fetch('/api/' + ruta, {method: 'POST', signal: senal ? AbortSignal.any([senal, corte.signal]) : corte.signal, headers: {'x-enganxa': '1', ...cabecera(), 'content-type': 'application/json'}, body: JSON.stringify(d)}); }
    catch (x) { if (x.name === 'AbortError') throw x; throw new Error('No hay conexión. Comprueba tu internet e inténtalo de nuevo.'); }
    if (r.ok) return r;
    const j = await r.json().catch(() => ({})); if (r.status === 401) throw new Fuera(j.error); if (r.status === 412) throw new Fuera(OTRA); if (r.status === 424 && e) e = {...e, [ruta === 'ia' ? 'ia' : 'apify']: null}; // la persona sigue siendo la misma
    throw new Error(j.error || 'Algo falló. Inténtalo de nuevo.');
  }
  const simple = async (ruta, d = {}, senal) => (await llamarIa(ruta, d, senal)).json();
  const enTurno = (ruta, d) => navigator.locks.request('enganxa', () => simple(ruta, d)); // conectar y desconectar no se cruzan con una renovación del permiso

  // La voz de una toma: devuelve cada palabra con sus segundos.
  async function oir(wav, senal) {
    let r; try { r = await fetch('/api/oir', {method: 'PUT', signal: AbortSignal.any([senal, corte.signal]), headers: {'x-enganxa': '1', ...cabecera(), 'content-type': 'audio/wav'}, body: wav}); } catch (x) { if (x.name === 'AbortError') throw x; throw new Error('No hay conexión. Comprueba tu internet e inténtalo de nuevo.'); }
    const j = await r.json().catch(() => ({})); if (r.ok) return j; if (r.status === 401) throw new Fuera(j.error); if (r.status === 412) throw new Fuera(OTRA); if (r.status === 424 && e) e = {...e, ia: null}; throw new Error(j.error || 'No se pudo transcribir. Inténtalo de nuevo.');
  }

  // Una respuesta de la IA: texto, herramientas que pide usar y lo que costó.
  async function pedir(mensajes, {herramientas, alTexto, senal, cual} = {}) {
    const r = await llamarIa('ia', {modelo: cual || modelo(), mensajes, herramientas}, senal), lector = r.body.pipeThrough(new TextDecoderStream()).getReader(), sal = {texto: '', llamadas: [], razon: [], gasto: 0, fin: ''}; let resto = '';
    const parte = l => {
      if (!l.startsWith('data:')) return; const t = l.slice(5).trim(); if (!t || t === '[DONE]') return;
      let d; try { d = JSON.parse(t); } catch { return; }
      if (d.error) throw new Error(/limit|credit|insufficient/i.test(d.error.message || '') ? 'La respuesta se cortó porque OpenRouter llegó a un límite. Mira tu saldo y tu tope.' : 'La IA se cortó a mitad de la respuesta. Inténtalo de nuevo.');
      if (typeof d.usage?.cost === 'number') sal.gasto = d.usage.cost;
      const c = d.choices?.[0]; if (!c) return; if (c.finish_reason) sal.fin = c.finish_reason;
      if (c.delta?.content) { sal.texto += c.delta.content; alTexto?.(c.delta.content); }
      for (const x of c.delta?.tool_calls || []) { const y = sal.llamadas[x.index] ||= {id: '', type: 'function', function: {name: '', arguments: ''}}; if (x.id) y.id = x.id; if (x.function?.name) y.function.name = x.function.name; y.function.arguments += x.function?.arguments || ''; }
      for (const x of c.delta?.reasoning_details || []) { const i = x.index ?? 0, y = sal.razon[i]; if (!y) sal.razon[i] = {...x}; else for (const k in x) if (['text', 'summary', 'data'].includes(k)) y[k] = (y[k] || '') + (x[k] || ''); else if (x[k] != null) y[k] = x[k]; }
    };
    for (;;) { const {value, done} = await lector.read(); if (done) break; const ls = (resto + value).split('\n'); resto = ls.pop(); ls.forEach(l => parte(l.trimEnd())); }
    parte(resto); sal.llamadas = sal.llamadas.filter(Boolean); sal.razon = sal.razon.filter(Boolean);
    if (!sal.fin) throw new Error('La respuesta se cortó antes de terminar. Inténtalo de nuevo.');
    return sal;
  }
  // El primer objeto JSON completo que haya en la respuesta.
  function sacar(t) {
    for (let i = t.indexOf('{'); i >= 0; i = t.indexOf('{', i + 1)) {
      let n = 0, com = false;
      for (let j = i; j < t.length; j++) { const c = t[j]; if (com) { if (c === '\\') j++; else if (c === '"') com = false; continue; } if (c === '"') com = true; else if (c === '{') n++; else if (c === '}' && !--n) { try { return JSON.parse(t.slice(i, j + 1)); } catch { break; } } }
    }
    throw new Error('La IA no devolvió un resultado que se pueda leer. Inténtalo de nuevo.');
  }
  async function json(texto, t) { const r = await pedir([{role: 'user', content: texto}]); t.ia += r.gasto; if (r.fin === 'length') throw new Error('La respuesta salió demasiado larga y se cortó. Inténtalo de nuevo.'); return sacar(r.texto); }
  async function web(consulta, dominios, t) { const r = await simple('ia', {web: {consulta, dominios}}, t?.senal); if (t) t.ia += r.gasto || 0; return r.citas; }

  // Una búsqueda en Apify. Lo ya pagado se reutiliza durante 6 horas.
  async function buscar(d, t) {
    const cual = JSON.stringify(d), vigentes = () => Object.fromEntries(Object.entries(leer('pagadas', {})).filter(([, v]) => Date.now() - v.hora < 216e5)), antes = vigentes()[cual], mias = lanzadas, repetida = !!antes || mias.has(cual);
    if (!repetida) mias.set(cual, simple('apify_lanzar', d).then(r => { if (mias === lanzadas) try { poner('pagadas', {...vigentes(), [cual]: {id: r.id, hora: Date.now()}}); } catch { /* sin sitio: queda en memoria */ } return r.id; }, x => { mias.delete(cual); throw x; }));
    const id = antes ? antes.id : await mias.get(cual), olvidar = () => { mias.delete(cual); const p = leer('pagadas', {}); delete p[cual]; try { poner('pagadas', p); } catch { /* ya no importa */ } };
    for (const fin = Date.now() + 36e4, yo = vida; Date.now() < fin;) {
      if (yo !== vida) throw new Fuera();
      let r; try { r = await simple('apify_ver', {id, voz: d.que === 'voz' && d.red === 'tiktok'}, t?.senal); } catch (x) { if (/no terminó bien|no dejó hacer/.test(x.message)) olvidar(); if (!/esperar|conexión/.test(x.message)) throw x; }
      if (r?.listo) { if (t && !repetida) t.apify += r.gasto || 0; return r.videos; }
      await espera(4000, t?.senal);
    }
    throw new Error('Apify está tardando demasiado. Repite dentro de unos minutos: no se vuelve a pagar.');
  }

  // ---------------------------------------------------------------- trabajos largos: siguen aunque se cambie de sección
  const donde = s => seccion() === s && !vista.hidden;
  const repintar = s => donde(s) && ver().catch(falla);
  function trabajo(s, hacer, listo) {
    if (tareas[s]?.paso) throw new Error('Todavía estoy con lo anterior.');
    const yo = vida, t = tareas[s] = {paso: 'Empezando', ia: 0, apify: 0, dice(x) { t.paso = x; const p = donde(s) && $('#paso'); if (p) p.textContent = x + '…'; }}; repintar(s);
    hacer(t).then(() => yo === vida && (donde(s) || avisar(listo)), x => { if (yo !== vida) return; if (x instanceof Fuera) return fuera(x.message); avisar(x.message + (t.ia || t.apify ? ` ${gasto(t.ia, t.apify)}.` : ''), true); }).finally(() => { if (yo === vida) { t.paso = ''; estado(true).catch(() => {}).then(() => repintar(s)); } });
  }
  const paso = s => tareas[s]?.paso ? `<p class="paso"><span id="paso" role="status">${esc(tareas[s].paso)}…</span> <span class="sub">Puedes cambiar de sección, pero no cierres esta página.</span></p>` : '';
  const ocupada = s => !!tareas[s]?.paso;
  const gasto = (ia, ap) => `Gasto: IA ${dolar(ia)}${ap ? `, Apify ${dolar(ap)}` : ''}`;
  addEventListener('beforeunload', x => { if (Object.values(tareas).some(t => t.paso)) x.preventDefault(); });

  // ---------------------------------------------------------------- conexiones
  const conectar = s => `<h1>${SECCIONES[s][0]}</h1><p class="sub">${{ideas: 'Mira qué se está publicando este mes en tu nicho y saca ideas de video.', guiones: 'Busca qué se repite en los videos que funcionan y escribe 5 guiones.', editor: 'Monta tus videos.', chat: 'Pregunta por tus videos, pide hooks o busca cuentas de tu nicho.'}[s]}</p><div class="conexion"><div><h2>Conecta tu IA</h2><p>Enganxa usa la IA con tu propia cuenta de OpenRouter: pagas solo lo que gastas y pones un tope. Es aparte de tu suscripción de Claude o ChatGPT.</p>
<ol class="pasos"><li>Pulsa el botón y entra en OpenRouter, o crea tu cuenta allí.</li><li>Acepta el permiso. El tope sale en 5 $; cámbialo si quieres.</li><li>Si tu cuenta es nueva, <a href="https://openrouter.ai/settings/credits" target="_blank" rel="noopener noreferrer">añade saldo</a>.</li></ol></div><a class="boton si" href="/ia/entrar?a=${s}">Conectar mi IA</a></div>`;
  function ajustes(conApify) {
    const i = e.ia, a = e.apify;
    return `<details class="ajustes"><summary>Tu IA${conApify ? ' y Apify' : ''}: ${i.queda != null ? `te quedan ${dolar(i.queda)} de tope` : `${dolar(i.gastado)} gastados`}${conApify && !a ? '. Apify sin conectar' : ''}</summary>
<div class="dos"><label>Modelo<select data-ia="modelo">${Object.entries(MODELOS).map(([k, t]) => `<option value="${k}"${k === modelo() ? ' selected' : ''}>${t}</option>`).join('')}</select></label></div>
<p class="sub">Llevas ${dolar(i.gastado)} gastados con este permiso${i.tope != null ? `, con un tope de ${dolar(i.tope)}` : ', sin tope'}. <a href="${esc(i.enlace)}" target="_blank" rel="noopener noreferrer">Cambiar el tope o anular el permiso en OpenRouter</a></p><div class="acc"><button data-ia="salir">Desconectar IA</button></div>
${!conApify ? '' : a ? `<p class="sub">Apify conectado${a.uso != null ? `: ${dolar(a.uso)} usados este mes${a.tope != null ? ` de ${dolar(a.tope)}` : ''}` : ''}.</p><div class="acc"><button data-ia="apify-salir">Desconectar Apify</button></div>` : ''}</details>${conApify && !a ? ponApify() : ''}`;
  }
  const ponApify = () => `<details class="ajustes"><summary>Conectar Apify para leer TikTok e Instagram</summary><p>Apify es el servicio que busca y transcribe videos públicos. Pagas en tu cuenta y su plan gratis incluye algo de uso cada mes.</p>
<ol class="pasos"><li>Crea tu cuenta en <a href="https://console.apify.com/sign-up" target="_blank" rel="noopener noreferrer">Apify</a>.</li><li>Abre <a href="https://console.apify.com/settings/integrations" target="_blank" rel="noopener noreferrer">API &amp; Integrations</a> y copia tu token personal.</li><li>Pégalo aquí, nunca en un chat. Queda cifrado en tu navegador.</li></ol>
<form id="apify"><label>Token de Apify<input name="clave" type="password" required autocomplete="off"></label><button class="si">Conectar Apify</button></form></details>`;
  async function pagina(s, conApify, dentro) { await estado(); return e.ia ? dentro(ajustes(conApify), e) : conectar(s); }
  async function enviarApify(form) { const b = form.querySelector('button'); b.disabled = true; try { await enTurno('apify_conectar', {clave: form.clave.value}); form.reset(); await estado(true); await ver(); avisar('Apify quedó conectado.'); } finally { b.disabled = false; } }
  async function pulsar(d) {
    if (d.ia === 'salir') { if (!confirm('¿Desconectar tu IA de Enganxa? Tus ideas y guiones se quedan. Para anular el permiso del todo, hazlo también en OpenRouter.')) return; await enTurno('ia_salir'); }
    else if (d.ia === 'apify-salir') { if (!confirm('¿Desconectar Apify de Enganxa?')) return; await enTurno('apify_salir'); } else return;
    await estado(true); await ver();
  }
  return {AVISO, OTRA, cabecera, get mios() { if (!e?.quien) throw new Fuera('Tu sesión terminó. Vuelve a entrar.'); return e.mios; }, estado, fin, leer, poner, pedir, oir, sacar, ajustes: () => ajustes(false), get lista() { return !!e?.ia; }, get quien() { if (!e?.quien) throw new Fuera('Tu sesión terminó. Vuelve a entrar.'); return e.quien; }, json, web, buscar, trabajo, paso, ocupada, gasto, dolar, pagina, enviarApify, pulsar, repintar, donde, elegir: m => poner('modelo', m), get apify() { return !!e?.apify; }, get cuentas() { return e?.cuentas.filter(c => c.bien) || []; }};
})();
