// =============================================================
//  ui.js — Datos del evento + utilidades de interfaz
//  No depende de Firebase (la portada lo usa sin conectarse).
// =============================================================
import { calificacionValida, promedioBarra } from './formularios.js';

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

/* Criterios del jurado: formularios oficiales en js/formularios.js */

/* Lista inicial de carreras (el administrador la edita desde su panel) */
export const CARRERAS_DEFAULT = [
  'Administración de Empresas', 'Ciencias de la Educación', 'Contaduría Pública', 'Derecho',
  'Gastronomía', 'Ingeniería Comercial', 'Ingeniería de Sistemas', 'Ingeniería en Telecomunicaciones',
  'Psicología', 'Psicomotricidad', 'Trabajo Social', 'Turismo',
];

export const PESO_JURADO_DEFAULT = 0.95; // nota de categoría: 95 % jurado · 5 % público (configurable)
export const PESO_BARRA_DEFAULT = 0.25;  // propuesta del documento: 75 % categoría · 25 % barra (requiere ratificación)

// ---------------- Utilidades DOM ----------------
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/** Escapa texto antes de insertarlo como HTML (evita inyección). */
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function idAleatorio() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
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

export const categoria = (id) => CATEGORIAS.find((c) => c.id === id) || { id, nombre: String(id ?? ''), icono: '✨' };

export function fmtFecha(ts) {
  const d = ts?.toDate ? ts.toDate() : ts instanceof Date ? ts : null;
  return d ? d.toLocaleString('es-BO', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
}
export const fmtNum = (n, d = 1) => (Number.isFinite(n) ? n : 0).toFixed(d);

export function urlSegura(u) {
  try {
    if (typeof u !== 'string' || !/^https:\/\//i.test(u)) return '';
    const url = new URL(u);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export const urlValida = (u) => !!urlSegura(u);

export function imagenJpeg(src) {
  return typeof src === 'string' && src.length < 400000
    && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(src) ? src : '';
}

export function celdaCsv(valor) {
  const s = String(valor ?? '');
  const segura = /^\s*[=+@＝＋＠−－-]|^[\x00-\x1f]/.test(s) ? "'" + s : s;
  return '"' + segura.replace(/"/g, '""') + '"';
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
    // "En vivo" (pantalla.html) ya no está en el menú: la pantalla se usa solo en el proyector
    // (el admin la abre con "🖥 Abrir pantalla gigante"). Así los celulares no la escuchan en vivo.
    ['gala.html', 'La Gala'], ['votar.html', 'Votar'],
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
export function participanteActivo(p, inscripcion) {
  if (inscripcion?.id !== p.carreraId) return false;
  const cupo = `${p.categoria}_${p.slot}`;
  return (inscripcion.cupos ? inscripcion.cupos[cupo] : `${p.carreraId}_${cupo}`) === p.id;
}

export function participantesElegibles(inscripciones, participantes) {
  const confirmadas = new Map(inscripciones.filter((i) => i.estado === 'confirmado').map((i) => [i.id, i]));
  return participantes.filter((p) => participanteActivo(p, confirmadas.get(p.carreraId)));
}

/**
 * Resultados por categoría. Jurado, público y Barra se calculan por separado
 * y solo se combinan en la consolidación (porcentajes configurables por el admin):
 *   notaCategoria = jurado × pesoJurado + público × (1 − pesoJurado)        (sobre 100)
 *   final         = notaCategoria × (1 − pesoBarra) + barra × pesoBarra   (solo si barraAplicada)
 * Jurado: promedio de los totales /100 de los formularios oficiales.
 * Público: votos del participante ÷ votos del más votado de su categoría × 100.
 * Un empate en la nota final comparte puesto; el sistema no lo desempata.
 */
export function calcularRanking(inscripciones, participantes, calificaciones, votos, opciones = {}) {
  const o = typeof opciones === 'number' ? { pesoJurado: opciones } : opciones;
  const pesoJurado = o.pesoJurado ?? PESO_JURADO_DEFAULT;
  const pesoBarra = o.barraAplicada ? (o.pesoBarra ?? PESO_BARRA_DEFAULT) : 0;
  const ambitos = (o.modoVoto || 'final') === 'ciclo' ? ['c1', 'c2'] : ['final'];
  const elegibles = participantesElegibles(inscripciones, participantes);
  const porId = new Map(elegibles.map((p) => [p.id, p]));
  const notas = new Map(), conteo = new Map(), barras = new Map();
  for (const c of calificaciones) {
    const p = porId.get(c.participanteId);
    if (!p || !calificacionValida(c) || c.categoria !== p.categoria || c.carreraId !== p.carreraId) continue;
    const n = notas.get(p.id) || { suma: 0, cantidad: 0 };
    n.suma += c.total; n.cantidad++;
    notas.set(p.id, n);
  }
  for (const v of votos) {
    const p = porId.get(v.participanteId);
    if (p?.categoria === v.categoria && ambitos.includes(v.ambito)) conteo.set(p.id, (conteo.get(p.id) || 0) + 1);
  }
  const barraDe = (carreraId) => {
    if (!barras.has(carreraId)) barras.set(carreraId, promedioBarra(o.barra || [], carreraId));
    return barras.get(carreraId);
  };
  return Object.fromEntries(CATEGORIAS.map(({ id }) => {
    const grupo = elegibles.filter((p) => p.categoria === id);
    const max = Math.max(0, ...grupo.map((p) => conteo.get(p.id) || 0));
    const filas = grupo.map((p) => {
      const n = notas.get(p.id), votos = conteo.get(p.id) || 0;
      const juradoProm = n ? n.suma / n.cantidad : 0;
      const publicoProm = max ? 100 * votos / max : 0;
      const aporteJurado = juradoProm * pesoJurado, aportePublico = publicoProm * (1 - pesoJurado);
      const notaCategoria = aporteJurado + aportePublico;
      const barra = barraDe(p.carreraId);
      const final = notaCategoria * (1 - pesoBarra) + barra.promedio * pesoBarra;
      return { ...p, juradoProm, nJurado: n?.cantidad || 0, votos, publicoProm, aporteJurado, aportePublico,
        notaCategoria, barraProm: barra.promedio, barraCompleta: barra.completa, final };
    });
    // La tolerancia solo absorbe ruido de coma flotante.
    const igual = (a, b) => Math.abs(a.final - b.final) <= 1e-9;
    filas.sort((a, b) => (igual(a, b) ? 0 : b.final - a.final));
    filas.forEach((f, i) => {
      f.puesto = f.final > 0 ? (i && igual(f, filas[i - 1]) ? filas[i - 1].puesto : i + 1) : null;
      f.empate = f.puesto !== null && ((i > 0 && igual(f, filas[i - 1])) || (i + 1 < filas.length && igual(f, filas[i + 1])));
    });
    return [id, filas];
  }));
}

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