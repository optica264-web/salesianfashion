// =============================================================
//  ui.js — Datos del evento + utilidades de interfaz
//  No depende de Firebase (la portada lo usa sin conectarse).
// =============================================================

/* ✏️ EDITA AQUÍ los datos visibles del evento */
export const EVENTO = {
  nombre: 'Salesian Fashion Week 2026',
  universidad: 'Universidad Salesiana de Bolivia',
  fechaTexto: 'Noviembre 2026',            // ej. 'Viernes 28 de noviembre de 2026'
  hora: '19:00 hrs',
  lugar: 'Universidad Salesiana de Bolivia', // ej. 'Coliseo central — Campus Obrajes'
  fechaISO: null,                            // ej. '2026-11-28T19:00:00-04:00' → activa la cuenta regresiva
};

export const CATEGORIAS = [
  { id: 'sombrero', nombre: 'Día del Sombrero', icono: '🎩', desc: 'Elegancia, tradición y personalidad coronadas con estilo.' },
  { id: 'cosplay', nombre: 'Cosplay', icono: '🎭', desc: 'Personajes que cobran vida: detalle, actuación y fidelidad.' },
  { id: 'tribus', nombre: 'Tribus Urbanas', icono: '🧥', desc: 'Identidad de la calle: urbano, punk, k-pop, skater, gótico y más.' },
];
export const CUPOS_POR_CATEGORIA = 2;                 // 2 participantes por categoría
export const TOTAL_CUPOS = CATEGORIAS.length * CUPOS_POR_CATEGORIA; // 6 por carrera

/* Criterios del jurado (cada uno de 1 a 10) */
export const CRITERIOS = [
  { id: 'vestuario', nombre: 'Vestuario y producción' },
  { id: 'pasarela', nombre: 'Actitud y pasarela' },
  { id: 'creatividad', nombre: 'Creatividad e innovación' },
  { id: 'identidad', nombre: 'Fidelidad a la categoría' },
];

/* Lista inicial de carreras (el administrador la edita desde su panel) */
export const CARRERAS_DEFAULT = [
  'Administración de Empresas', 'Ciencias de la Educación', 'Contaduría Pública', 'Derecho',
  'Gastronomía', 'Ingeniería Comercial', 'Ingeniería de Sistemas', 'Ingeniería en Telecomunicaciones',
  'Psicología', 'Psicomotricidad', 'Trabajo Social', 'Turismo',
];

export const PESO_JURADO_DEFAULT = 0.7; // 70 % jurado · 30 % público

// ---------------- Utilidades DOM ----------------
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/** Escapa texto antes de insertarlo como HTML (evita inyección). */
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** "Ingeniería de Sistemas" → "ingenieria-de-sistemas" (ID único por carrera). */
export function slug(t) {
  return String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** Código de registro tipo GALA-2026-8492 */
export function codigoRegistro() {
  const n = (crypto.getRandomValues(new Uint32Array(1))[0] % 9000) + 1000;
  return `GALA-2026-${n}`;
}

export const categoria = (id) => CATEGORIAS.find((c) => c.id === id) || { id, nombre: id, icono: '✨' };

export function fmtFecha(ts) {
  const d = ts?.toDate ? ts.toDate() : ts instanceof Date ? ts : null;
  return d ? d.toLocaleString('es-BO', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
}
export const fmtNum = (n, d = 1) => (Number.isFinite(n) ? n : 0).toFixed(d);

export function urlValida(u) {
  try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:'; } catch { return false; }
}

/** Contraseña temporal legible, ej. "Gala-7Kq4-2026" */
export function claveTemporal() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const r = crypto.getRandomValues(new Uint32Array(4));
  return 'Gala-' + [...r].map((n) => a[n % a.length]).join('') + '-2026';
}

/**
 * Comprime una imagen en el navegador (redimensiona + JPEG).
 * 720 px de lado mayor ≈ 60–120 KB: entra holgado en un documento de Firestore.
 */
export async function comprimirImagen(file, max = 720, calidad = 0.72) {
  if (!file || !file.type.startsWith('image/')) throw new Error('El archivo debe ser una imagen (JPG o PNG).');
  if (file.size > 20 * 1024 * 1024) throw new Error('La imagen pesa más de 20 MB.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error('No se pudo leer la imagen. Prueba con JPG o PNG.')); i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0A0E17'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    let q = calidad, out = c.toDataURL('image/jpeg', q);
    while (out.length > 300000 && q > 0.4) { q -= 0.1; out = c.toDataURL('image/jpeg', q); } // tope ~300 KB
    return out;
  } finally { URL.revokeObjectURL(url); }
}

/** Miniatura (160 px) a partir de una foto ya comprimida en dataURL. */
export async function miniDesdeDataUrl(src, max = 160, calidad = 0.7) {
  const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = src; });
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', calidad);
}

/** 3.4 MB / 820 KB */
export const fmtTamano = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
/** 3:25 */
export const fmtDuracion = (s) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '');

/** Duración (segundos) de un archivo de audio; 0 si el navegador no puede leerla. */
export function duracionAudio(file) {
  return new Promise((ok) => {
    const a = new Audio(); const url = URL.createObjectURL(file);
    const fin = (v) => { URL.revokeObjectURL(url); ok(v); };
    a.preload = 'metadata';
    a.onloadedmetadata = () => fin(Number.isFinite(a.duration) ? a.duration : 0);
    a.onerror = () => fin(0);
    setTimeout(() => fin(0), 5000);
    a.src = url;
  });
}

/** Círculo con iniciales (cuando no hay foto). */
export const iniciales = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

// ---------------- Notificaciones ----------------
export function toast(msg, tipo = 'ok', ms = 3800) {
  let cont = document.getElementById('toasts');
  if (!cont) {
    cont = document.createElement('div');
    cont.id = 'toasts';
    cont.className = 'fixed z-[100] top-20 inset-x-0 flex flex-col items-center gap-2 px-4 pointer-events-none';
    document.body.appendChild(cont);
  }
  const color = { ok: 'border-oro/70 text-oro2', error: 'border-neonr/70 text-[#ff9db0]', info: 'border-neonb/70 text-[#a9c8ff]' }[tipo];
  const t = document.createElement('div');
  t.className = `toast card pointer-events-auto max-w-md w-full px-4 py-3 text-sm font-medium bg-noche/95 ${color}`;
  t.textContent = msg;
  cont.appendChild(t);
  setTimeout(() => { t.classList.add('salir'); setTimeout(() => t.remove(), 400); }, ms);
}

/** Aviso cuando aún no se pegaron las credenciales de Firebase. */
export function avisoFaltaConfig() {
  if (document.getElementById('avisoCfg')) return;
  const d = document.createElement('div');
  d.id = 'avisoCfg';
  d.className = 'fixed bottom-4 inset-x-4 z-[90] mx-auto max-w-xl card bg-noche/95 px-5 py-4 text-sm';
  d.innerHTML = `<button class="float-right ml-3 text-white/50 hover:text-white text-lg leading-none" aria-label="Cerrar aviso">✕</button>
    <b class="text-oro2">⚙️ Modo demostración:</b> Firebase aún no está configurado.
    Pega tus credenciales en <code class="text-oro">js/firebase-config.js</code> y recarga la página.`;
  d.querySelector('button').onclick = () => d.remove();
  document.body.appendChild(d);
}

// ---------------- Barra de navegación ----------------
export function montarNavbar(activo = '', opciones = {}) {
  const el = document.getElementById('nav');
  if (!el) return;
  const links = [
    ['gala.html', 'La Gala'], ['votar.html', 'Votar'], ['pantalla.html', 'En vivo'],
    ...(opciones.salir ? [] : [['login.html', 'Acceso']]),
  ];
  const a = (href, txt, extra = '') =>
    `<a href="${href}" class="px-4 py-2 rounded-full text-sm font-medium transition ${activo === href ? 'text-oro bg-oro/10' : 'text-white/75 hover:text-oro2'} ${extra}">${txt}</a>`;
  const usuario = opciones.usuario
    ? `<span class="max-sm:!hidden text-xs text-white/50 mr-1">${esc(opciones.usuario)}</span>` : '';
  const salir = opciones.salir ? `<button id="btnSalir" class="btn btn-ghost btn-sm">Salir</button>` : '';
  el.innerHTML = `
  <nav class="fixed top-0 inset-x-0 z-40 bg-noche/75 backdrop-blur-xl border-b border-oro/15">
    <div class="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
      <a href="index.html" class="flex items-center gap-2.5 shrink-0">
        <span class="w-9 h-9 rounded-full grid place-items-center border border-oro/60 text-oro font-display font-bold bg-oro/5">S</span>
        <span class="font-display text-lg leading-none"><b class="texto-oro">SFW</b> <span class="text-white/50 text-sm">2026</span></span>
      </a>
      <div class="max-md:!hidden flex items-center gap-1">${links.map(([h, t]) => a(h, t)).join('')}</div>
      <div class="flex items-center gap-2">${usuario}${salir}
        <button id="navBtn" class="md:hidden w-10 h-10 rounded-full border border-oro/30 text-oro text-lg" aria-label="Abrir menú">☰</button>
      </div>
    </div>
    <div id="navMenu" class="md:hidden hidden border-t border-oro/10 px-3 py-3 flex flex-col gap-1 bg-noche/95">
      ${links.map(([h, t]) => a(h, t, 'block')).join('')}
    </div>
  </nav><div class="h-16"></div>`;
  $('#navBtn').onclick = () => $('#navMenu').classList.toggle('hidden');
  if (opciones.salir) $('#btnSalir').onclick = opciones.salir;
}

// ---------------- Resultados ----------------
/**
 * Cuenta los votos del público: { participanteId: cantidad }.
 * Cada documento de votosCategoria es el voto de UNA persona en UNA categoría.
 */
export function contarVotos(votos) {
  const c = {};
  for (const v of votos) c[v.participanteId] = (c[v.participanteId] || 0) + 1;
  return c;
}

/**
 * Calcula la nota final de cada participante (escala 0 a 10).
 *  • Jurado:  promedio de las calificaciones (1–10).
 *  • Público: el más votado de su categoría recibe 10 y el resto en proporción
 *             (ej. 40 votos = 10, 20 votos = 5, 0 votos = 0).
 *  final = jurado × pesoJurado + público × (1 − pesoJurado)
 */
export function calcularRanking(participantes, calificaciones, pesoJurado = PESO_JURADO_DEFAULT, conteo = {}) {
  const notas = {};
  for (const c of calificaciones) (notas[c.participanteId] ||= []).push(Number(c.total) || 0);
  const maxPorCat = {};
  for (const p of participantes) maxPorCat[p.categoria] = Math.max(maxPorCat[p.categoria] || 0, conteo[p.id] || 0);
  return participantes.map((p) => {
    const n = notas[p.id] || [];
    const juradoProm = n.length ? n.reduce((a, b) => a + b, 0) / n.length : 0;
    const votos = conteo[p.id] || 0;
    const max = maxPorCat[p.categoria] || 0;
    const publicoProm = max ? (10 * votos) / max : 0;
    const final = juradoProm * pesoJurado + publicoProm * (1 - pesoJurado);
    return { ...p, juradoProm, nJurado: n.length, votos, publicoProm, final };
  }).sort((a, b) => b.final - a.final || b.votos - a.votos);
}

export function htmlRanking(filas, { limite = 5, grande = false, compacto = false } = {}) {
  const conNota = filas.filter((r) => r.final > 0);
  if (!conNota.length) return `<p class="text-white/40 text-sm py-5 text-center">Aún sin presentaciones calificadas</p>`;
  const medallas = ['🥇', '🥈', '🥉'];
  return conNota.slice(0, limite).map((r, i) => `
    <div class="${grande ? 'py-3' : compacto ? 'py-1.5' : 'py-2.5'} border-b border-white/5 last:border-0">
      <div class="flex items-center gap-3">
        <span class="w-8 text-center shrink-0 ${grande ? 'text-2xl' : 'text-lg'}">${medallas[i] || `<span class="text-white/40 text-sm font-semibold">${i + 1}</span>`}</span>
        <div class="flex-1 min-w-0">
          <div class="flex items-baseline justify-between gap-2">
            <p class="truncate font-semibold ${grande ? 'text-xl' : ''}">${esc(r.nombre)}</p>
            <p class="font-display font-bold text-oro tabular-nums ${grande ? 'text-2xl' : 'text-lg'}">${fmtNum(r.final, 2)}</p>
          </div>
          <p class="text-xs text-white/50 truncate">${esc(r.carrera)} · Jurado ${fmtNum(r.juradoProm)} · Público ${r.votos} voto${r.votos === 1 ? '' : 's'}</p>
          <div class="barra mt-1.5"><span style="width:${Math.min(100, r.final * 10)}%"></span></div>
        </div>
      </div>
    </div>`).join('');
}

// ---------------- Animaciones ----------------
/** Anima un número desde su valor actual hasta `valor`. */
export function animarNumero(el, valor, dec = 0, ms = 900) {
  if (!el) return;
  const desde = Number(el.dataset.v || 0);
  el.dataset.v = valor;
  const t0 = performance.now();
  const paso = (t) => {
    const k = Math.min(1, (t - t0) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = (desde + (valor - desde) * e).toFixed(dec);
    if (k < 1) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}

/** Aparición suave de los elementos .reveal al hacer scroll. */
export function activarReveal() {
  const io = new IntersectionObserver((ents) => ents.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); }
  }), { threshold: 0.12 });
  $$('.reveal').forEach((el) => io.observe(el));
}

/** Cuenta regresiva hacia EVENTO.fechaISO */
export function cuentaRegresiva(el, iso) {
  if (!el || !iso) return;
  const meta = new Date(iso).getTime();
  const caja = (n, t) => `<div class="card px-3 py-2 min-w-[64px]"><p class="font-display text-2xl text-oro tabular-nums">${String(n).padStart(2, '0')}</p><p class="text-[10px] uppercase tracking-widest text-white/50">${t}</p></div>`;
  const tick = () => {
    const d = Math.max(0, meta - Date.now());
    const s = Math.floor(d / 1000);
    el.innerHTML = d === 0 ? '<p class="text-oro2 font-semibold">¡La gala está en curso!</p>'
      : caja(Math.floor(s / 86400), 'días') + caja(Math.floor(s / 3600) % 24, 'horas') + caja(Math.floor(s / 60) % 60, 'min') + caja(s % 60, 'seg');
  };
  el.classList.remove('hidden');
  tick(); setInterval(tick, 1000);
}