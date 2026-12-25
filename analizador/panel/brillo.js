'use strict';
// La luz que sigue al ratón, las tarjetas que se inclinan y las esferas del fondo.
(() => {
  const quieto = matchMedia('(prefers-reduced-motion: reduce)'), GRUPO = 'nav,.acc,.fila,.pie-ed,.solapas,.muestras,.mandos,.barra-ed,.pestanas,.botones,.ideas,.rejilla,.cuadro,.tarjeta,.conexion,.marca-lado,form', TOCA = 'button,.boton,nav a,.tarjeta,.conexion,.resp,.dia';
  let x = 0, y = 0, en = null, pedido = 0, inclinada = null;
  const recta = () => { if (inclinada) { inclinada.style.removeProperty('--ix'); inclinada.style.removeProperty('--iy'); inclinada = null; } };
  function luz() {
    pedido = 0; if (!en?.isConnected) return;
    const g = en.closest(GRUPO), l = new Set(g ? [...g.querySelectorAll(TOCA)].slice(0, 70) : []); for (let e = en.closest(TOCA); e; e = e.parentElement?.closest(TOCA)) l.add(e); if (g?.matches(TOCA)) l.add(g);
    const c = [...l].map(e => [e, e.getBoundingClientRect()]); for (const [e, r] of c) { e.style.setProperty('--gx', `${Math.round(x - r.left)}px`); e.style.setProperty('--gy', `${Math.round(y - r.top)}px`); }
    if (quieto.matches) return;
    const f = en.closest('.v')?.querySelector('.foto') || en.closest('.pieza3d'); if (f !== inclinada) recta();
    if (f) { const r = f.getBoundingClientRect(); inclinada = f; f.style.setProperty('--ix', `${((y - r.top) / r.height - .5) * -14}deg`); f.style.setProperty('--iy', `${((x - r.left) / r.width - .5) * 14}deg`); f.style.setProperty('--gx', `${Math.round(x - r.left)}px`); f.style.setProperty('--gy', `${Math.round(y - r.top)}px`); }
    const a = document.querySelector('#ambiente'); a.style.setProperty('--ax', (x / innerWidth - .5).toFixed(3)); a.style.setProperty('--ay', (y / innerHeight - .5).toFixed(3));
  }
  addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; x = e.clientX; y = e.clientY; en = e.target instanceof Element ? e.target : null; pedido ||= requestAnimationFrame(luz); }, {passive: true});
  document.addEventListener('pointerleave', recta);
})();
