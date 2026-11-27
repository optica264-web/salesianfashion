// =============================================================
//  fx.js — Efectos visuales en <canvas> (sin dependencias)
//   • fuegosArtificiales(): portada estilo afiche (fuegos + confeti)
//   • polvoDorado():        fondo de gala (reflectores + polvo de oro)
//   • explosionConfeti():   celebración (voto enviado, ganadores…)
// =============================================================

const COLORES = ['#FF2D55', '#FFD60A', '#D4AF37', '#8B5CF6', '#22D3EE', '#FF6B9A', '#2D7BFF', '#F5D77A'];
const pick = (a) => a[(Math.random() * a.length) | 0];
const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)').matches;

function prepararCanvas(canvas) {
  const ctx = canvas.getContext('2d');
  const s = { ctx, W: 0, H: 0, quitar: () => removeEventListener('resize', resize) };
  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    s.W = canvas.clientWidth; s.H = canvas.clientHeight;
    canvas.width = s.W * dpr; canvas.height = s.H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  addEventListener('resize', resize);
  return s;
}

/**
 * Fuegos artificiales + confeti cayendo (portada y ceremonia).
 * Devuelve { detener(), lanzarRafaga(n) }.  onEstallido: callback opcional (para sonido).
 */
export function fuegosArtificiales(canvas, { intensidad = 1, onEstallido = null } = {}) {
  const s = prepararCanvas(canvas);
  let activo = true;
  const { ctx } = s;
  const cohetes = [], chispas = [], confeti = [], pixeles = [];

  const nuevoConfeti = (inicio) => ({
    x: Math.random() * s.W, y: inicio ? Math.random() * s.H : -12,
    w: 3 + Math.random() * 6, h: 2 + Math.random() * 3,
    vy: 0.35 + Math.random() * 0.9, vx: (Math.random() - 0.5) * 0.4,
    r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.06, c: pick(COLORES),
  });
  for (let i = 0; i < 55; i++) confeti.push(nuevoConfeti(true));

  const lanzar = () => cohetes.push({
    x: s.W * (0.12 + Math.random() * 0.76), y: s.H + 10,
    vy: -(7 + Math.random() * 4) * Math.max(0.7, s.H / 900),
    meta: s.H * (0.08 + Math.random() * 0.38), c: pick(COLORES),
  });

  const explotar = (x, y, c) => {
    onEstallido?.();
    const n = 70 + Math.random() * 50;
    const mono = Math.random() < 0.6;
    const anillo = Math.random() < 0.25;
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n;
      const v = anillo ? 3.2 : 0.8 + Math.random() * 3.6;
      chispas.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vida: 1, dec: 0.007 + Math.random() * 0.012, c: mono ? c : pick(COLORES), t: 1 + Math.random() * 1.6 });
    }
    // "píxeles" cuadrados como en la portada de referencia
    for (let i = 0; i < 18; i++) pixeles.push({ x: x + (Math.random() - 0.5) * 140, y: y + (Math.random() - 0.5) * 140, vida: 1, c, t: 2 + Math.random() * 3 });
  };

  const frame = () => {
    // estela: oscurece en lugar de borrar
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(4,4,10,0.24)';
    ctx.fillRect(0, 0, s.W, s.H);

    if (Math.random() < 0.028 * intensidad) lanzar();

    ctx.globalCompositeOperation = 'lighter';
    for (let i = cohetes.length - 1; i >= 0; i--) {
      const k = cohetes[i];
      k.y += k.vy; k.vy += 0.06;
      ctx.fillStyle = k.c; ctx.beginPath(); ctx.arc(k.x, k.y, 2, 0, 7); ctx.fill();
      if (k.y <= k.meta || k.vy >= -1.2) { explotar(k.x, k.y, k.c); cohetes.splice(i, 1); }
    }
    for (let i = chispas.length - 1; i >= 0; i--) {
      const p = chispas[i];
      p.vx *= 0.982; p.vy = p.vy * 0.982 + 0.035; p.x += p.vx; p.y += p.vy; p.vida -= p.dec;
      if (p.vida <= 0) { chispas.splice(i, 1); continue; }
      ctx.globalAlpha = p.vida; ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.t, 0, 7); ctx.fill();
    }
    for (let i = pixeles.length - 1; i >= 0; i--) {
      const p = pixeles[i]; p.vida -= 0.01; p.y += 0.2;
      if (p.vida <= 0) { pixeles.splice(i, 1); continue; }
      ctx.globalAlpha = p.vida * (Math.random() < 0.15 ? 0.2 : 0.9); ctx.fillStyle = p.c;
      ctx.fillRect(p.x, p.y, p.t, p.t);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < confeti.length; i++) {
      const q = confeti[i];
      q.y += q.vy; q.x += q.vx + Math.sin(q.y / 40) * 0.2; q.r += q.vr;
      if (q.y > s.H + 12) confeti[i] = nuevoConfeti(false);
      ctx.save(); ctx.globalAlpha = 0.85; ctx.translate(q.x, q.y); ctx.rotate(q.r);
      ctx.fillStyle = q.c; ctx.fillRect(-q.w / 2, -q.h / 2, q.w, q.h); ctx.restore();
    }
    ctx.globalAlpha = 1;
    if (!sinMovimiento && activo) requestAnimationFrame(frame);
  };
  ctx.fillStyle = '#040409'; ctx.fillRect(0, 0, s.W, s.H);
  for (let i = 0; i < 3; i++) explotar(s.W * (0.2 + i * 0.3), s.H * (0.18 + Math.random() * 0.2), pick(COLORES));
  frame();
  return {
    detener() { activo = false; s.quitar(); ctx.clearRect(0, 0, s.W, s.H); },
    lanzarRafaga(n = 5) { for (let i = 0; i < n; i++) setTimeout(lanzar, i * 160); },
  };
}

/** Reflectores en movimiento + polvo dorado flotante (fondo de gala). */
export function polvoDorado(canvas, { reflectores = true, cantidad = 70 } = {}) {
  const s = prepararCanvas(canvas);
  const { ctx } = s;
  const motas = Array.from({ length: cantidad }, () => ({
    x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.8,
    v: 0.0002 + Math.random() * 0.0006, f: Math.random() * 6.28,
  }));
  let t = 0;
  const frame = () => {
    t += 0.004;
    ctx.clearRect(0, 0, s.W, s.H);
    if (reflectores) {
      ctx.globalCompositeOperation = 'lighter';
      [[0.18, '212,175,55', 0], [0.82, '45,123,255', 2], [0.5, '255,45,85', 4]].forEach(([bx, col, fase]) => {
        const ang = Math.sin(t + fase) * 0.35;
        const x0 = s.W * bx, largo = s.H * 1.1;
        const x1 = x0 + Math.sin(ang) * largo;
        const g = ctx.createLinearGradient(x0, 0, x1, largo);
        g.addColorStop(0, `rgba(${col},0.16)`); g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g; ctx.beginPath();
        ctx.moveTo(x0 - 8, -10); ctx.lineTo(x0 + 8, -10);
        ctx.lineTo(x1 + s.W * 0.13, largo); ctx.lineTo(x1 - s.W * 0.13, largo); ctx.closePath(); ctx.fill();
      });
      ctx.globalCompositeOperation = 'source-over';
    }
    for (const m of motas) {
      m.y -= m.v; if (m.y < -0.02) { m.y = 1.02; m.x = Math.random(); }
      const brillo = 0.35 + Math.sin(t * 8 + m.f) * 0.3;
      ctx.fillStyle = `rgba(245,215,122,${Math.max(0.05, brillo)})`;
      ctx.beginPath(); ctx.arc(m.x * s.W + Math.sin(t * 2 + m.f) * 12, m.y * s.H, m.r, 0, 7); ctx.fill();
    }
    if (!sinMovimiento) requestAnimationFrame(frame);
  };
  frame();
}

/** Lluvia de confeti a pantalla completa durante `ms` milisegundos. */
export function explosionConfeti(ms = 3500) {
  if (sinMovimiento) return;
  const c = document.createElement('canvas');
  c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:120;pointer-events:none';
  document.body.appendChild(c);
  const s = prepararCanvas(c);
  const piezas = Array.from({ length: 170 }, () => ({
    x: s.W / 2 + (Math.random() - 0.5) * 120, y: s.H * 0.35,
    vx: (Math.random() - 0.5) * 16, vy: -6 - Math.random() * 11,
    w: 5 + Math.random() * 7, h: 3 + Math.random() * 4, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, c: pick(COLORES),
  }));
  const t0 = performance.now();
  const frame = (t) => {
    s.ctx.clearRect(0, 0, s.W, s.H);
    for (const p of piezas) {
      p.vy += 0.28; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      s.ctx.save(); s.ctx.translate(p.x, p.y); s.ctx.rotate(p.r); s.ctx.fillStyle = p.c;
      s.ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); s.ctx.restore();
    }
    if (t - t0 < ms) requestAnimationFrame(frame); else c.remove();
  };
  requestAnimationFrame(frame);
}