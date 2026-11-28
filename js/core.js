// =============================================================
//  core.js — Conexión a Firebase (SDK v10 modular vía CDN)
//  Inicializa App, Auth y Firestore, y expone helpers de sesión
//  y del documento de control del evento (config/evento).
// =============================================================
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { connectAuthEmulator, getAuth, initializeAuth, inMemoryPersistence, onAuthStateChanged, signOut, createUserWithEmailAndPassword, updateProfile }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { connectFirestoreEmulator, getFirestore, doc, getDoc, getDocFromServer, setDoc, runTransaction, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { idAleatorio, CARRERAS_DEFAULT, PESO_JURADO_DEFAULT, PESO_BARRA_DEFAULT, toast, avisoFaltaConfig, imagenJpeg } from './ui.js';

const ensayoPantalla = location.pathname.endsWith('/pantalla.html')
  && new URLSearchParams(location.search).has('ensayo');
const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const privada = /^(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))(?:\.\d{1,3}){2}$/.test(location.hostname);
let firebaseConfig, hostDemo;
try {
  if (!ensayoPantalla) {
    const configuracion = !local && await import('./firebase-config.js');
    if (local || privada || configuracion?.soloEmuladores === true) {
      if (!local && (!privada || configuracion?.soloEmuladores !== true)) {
        throw new Error('Para ensayar en LAN usa la copia temporal del lanzador.');
      }
      hostDemo = local ? '127.0.0.1' : location.hostname;
      firebaseConfig = { apiKey: 'demo-local', projectId: 'demo-salesian-gala' };
    } else {
      firebaseConfig = configuracion?.firebaseConfig;
    }
  }
} catch (e) { console.error('Configuración de Firebase:', e); }

function inicializar() {
  if (!firebaseConfig?.apiKey || firebaseConfig.apiKey.startsWith('TU_')) return {};
  try {
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app), db = getFirestore(app);
    if (hostDemo) {
      connectAuthEmulator(auth, `http://${hostDemo}:19092`, { disableWarnings: true });
      connectFirestoreEmulator(db, hostDemo, 18082);
    }
    return { app, auth, db };
  } catch (e) {
    console.error('Inicialización de Firebase:', e);
    return {};
  }
}
export const { app = null, auth = null, db = null } = inicializar();
export const CONFIG_LISTO = !!db;
if (!CONFIG_LISTO && !ensayoPantalla) avisoFaltaConfig();

/**
 * Documento de control en vivo: config/evento
 *  - carreras:              lista editable de carreras
 *  - inscripcionesAbiertas: permite o bloquea nuevas inscripciones
 *  - enEscena:              ID del participante que está en pasarela
 *  - juradoBloqueado:       congela las calificaciones del jurado
 *  - pesoJurado:            0.95 = nota de categoría 95 % jurado / 5 % público
 *  - pesoBarra / barraAplicada: peso de Barra en la nota final (solo si el admin lo aplica)
 *  - modoVoto:              'final' (1 voto por categoría) | 'ciclo' (1 por categoría y ciclo)
 *  - fase:                  'gala' | 'ganadores' (revela el podio)
 */
export const EVENTO_DEFAULT = {
  carreras: CARRERAS_DEFAULT,
  inscripcionesAbiertas: true,
  enEscena: null,
  juradoBloqueado: false,
  pesoJurado: PESO_JURADO_DEFAULT,
  pesoBarra: PESO_BARRA_DEFAULT,
  barraAplicada: false,   // la ponderación de Barra requiere ratificación del admin
  modoVoto: 'final',
  intermedio: null,       // momento de Barra en curso { tipo, momento, categoria, inicio, duracionSeg }
  suspensoSeg: 0,         // segundos de suspenso antes de mostrar el podio
  fase: 'gala',
  edicionAbierta: true,  // encargados pueden editar participantes después de confirmar
  musicaEnPantalla: true, // pantalla.html reproduce la pista de quien está en escena
};

const estados = new Map();
function pintarConexion() {
  const fallos = [...estados].filter(([, estado]) => estado === 'error').map(([nombre]) => nombre);
  const desdeCache = [...estados.values()].includes('cache');
  const msg = fallos.length ? `Error al sincronizar: ${fallos.join(', ')}.`
    : navigator.onLine === false ? 'Sin conexión. Los datos visibles pueden estar desactualizados.'
    : desdeCache ? 'Reconectando con Firebase. Espera la confirmación del servidor.' : '';
  let panel = document.getElementById('estadoConexion');
  if (!msg) { panel?.remove(); return; }
  if (!panel) {
    panel = document.createElement('aside');
    panel.id = 'estadoConexion';
    panel.setAttribute('role', 'status');
    panel.className = 'fixed bottom-3 right-3 z-[90] card bg-noche px-4 py-3 text-sm max-w-sm';
    document.body.append(panel);
  }
  if (panel.dataset.mensaje === msg) return;
  panel.dataset.mensaje = msg;
  panel.textContent = msg;
  if (fallos.length) {
    const boton = document.createElement('button');
    boton.className = 'btn btn-ghost btn-sm ml-2';
    boton.textContent = 'Recargar';
    boton.onclick = () => location.reload();
    panel.append(boton);
  }
}
if (db) {
  addEventListener('online', pintarConexion);
  addEventListener('offline', pintarConexion);
}

/** Mantiene el último dato válido y comunica si llega de caché. */
export function escucharDatos(ref, nombre, recibir, { soloServidor = false } = {}) {
  let previa;
  const off = onSnapshot(ref, { includeMetadataChanges: true }, (s) => {
    estados.set(nombre, s.metadata.fromCache ? 'cache' : 'servidor');
    pintarConexion();
    if (s.metadata.hasPendingWrites || (soloServidor && s.metadata.fromCache)) return;
    const valor = s.data ? s.data() : s.docs.map((d) => [d.id, d.data()]);
    if (s.metadata.fromCache && valor === undefined && previa === undefined) return;
    const firma = JSON.stringify(valor) ?? '';
    if (firma === previa) return;
    previa = firma;
    recibir(s);
  }, (e) => {
    console.error(nombre, e.code || e.message);
    estados.set(nombre, 'error');
    pintarConexion();
  });
  return () => { off(); estados.delete(nombre); pintarConexion(); };
}

export function escucharEvento(cb) {
  if (!db) { cb({ ...EVENTO_DEFAULT }); return () => {}; }
  return escucharDatos(doc(db, 'config', 'evento'), 'evento',
    (s) => cb({ ...EVENTO_DEFAULT, ...s.data() }));
}

/**
 * Lectura única de config/evento (sin escucha en vivo). Para páginas públicas que solo
 * muestran datos que no cambian durante la gala: evita recibir cada cambio de escena.
 */
export async function leerEvento() {
  if (!db) return { ...EVENTO_DEFAULT };
  try { return { ...EVENTO_DEFAULT, ...(await getDoc(doc(db, 'config', 'evento'))).data() }; }
  catch (e) { console.warn('Evento no disponible:', e.code || e.message); return { ...EVENTO_DEFAULT }; }
}

export function escucharVotacion(cb) {
  if (!db) { cb({ categoria: null, candidatos: [] }); return () => {}; }
  return escucharDatos(doc(db, 'config', 'votacion'), 'votación',
    (s) => cb({ categoria: null, candidatos: [], ...s.data() }));
}

/** Espera a que Firebase Auth resuelva la sesión actual. */
export function usuarioActual() {
  return new Promise((res) => {
    if (!auth) return res(null);
    const off = onAuthStateChanged(auth, (u) => { off(); res(u); });
  });
}

export async function perfilDe(uid) {
  const s = await getDoc(doc(db, 'usuarios', uid));
  return s.exists() ? { id: uid, ...s.data() } : null;
}

/**
 * Crea una cuenta de Firebase Auth SIN cerrar la sesión del administrador.
 * Usa una segunda instancia de Firebase con sesión solo en memoria.
 * Devuelve el uid de la cuenta nueva (el perfil lo escribe el admin).
 */
let appAltas = null, authAltas = null;
export async function crearCuentaAuth(email, password, nombre) {
  if (!appAltas) {
    appAltas = initializeApp(firebaseConfig, 'altas');
    authAltas = initializeAuth(appAltas, { persistence: inMemoryPersistence });
    if (hostDemo) connectAuthEmulator(authAltas, `http://${hostDemo}:19092`, { disableWarnings: true });
  }
  const { user } = await createUserWithEmailAndPassword(authAltas, email, password);
  await updateProfile(user, { displayName: nombre });
  const uid = user.uid;
  await signOut(authAltas);
  return uid;
}

/** Fotos de participantes (colección "fotos", 1 doc por participante) con caché en memoria. */
export const FOTOS_EN_CACHE = 48; // antes 24: con ~40 participantes, las fotos se volvían a descargar
const cacheFotos = new Map();
export const fotoCacheada = (pid, v = 0) => cacheFotos.get(`${pid}:${v}`);
const fotosEnCurso = new Map();
export async function fotoDe(pid, v = 0) {
  const k = `${pid}:${v}`;
  if (cacheFotos.has(k)) return cacheFotos.get(k);
  if (!db) return null;
  if (fotosEnCurso.has(k)) return fotosEnCurso.get(k);
  const solicitud = getDoc(doc(db, 'fotos', pid)).then((s) => {
    const src = s.exists() ? imagenJpeg(s.data().foto) || null : null;
    if (src) {
      cacheFotos.set(k, src);
      // 48 ≥ 40 participantes: ninguna foto se vuelve a descargar durante la gala.
      if (cacheFotos.size > FOTOS_EN_CACHE) cacheFotos.delete(cacheFotos.keys().next().value);
    }
    return src;
  }).catch((e) => { console.warn('Foto no disponible:', e.code || e.message); return null; })
    .finally(() => fotosEnCurso.delete(k));
  fotosEnCurso.set(k, solicitud);
  return solicitud;
}

// =============================================================
//  PISTAS DE MÚSICA (gratis en Firestore, sin Firebase Storage)
//  Un documento de Firestore admite ~1 MB, así que el MP3 se parte:
//   pistas/{participanteId}            → { nombre, tipo, tamano, partes, duracion, carreraId, v }
//   pistas/{participanteId}/partes/{i} → { d: trozo en base64, carreraId }
//  Las partes se escriben primero y la ficha al final (= pista completa).
// =============================================================
export const PISTA_MAX_BYTES = 8 * 1024 * 1024; // 8 MB
// Trozos de 256 KB (≈350 KB en base64): bien lejos del límite de 1 MB por documento,
// del mismo tamaño que las fotos. 8 MB = 32 partes.
const TROZO = 256 * 1024;
const PARALELO = 3;   // partes que se suben a la vez
const REINTENTOS = 3; // reintentos por parte si falla la red

const aBase64 = (blob) => new Promise((ok, mal) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1]);
  r.onerror = () => mal(r.error);
  r.readAsDataURL(blob);
});

async function conReintentos(fn) {
  let ultimo;
  for (let k = 0; k < REINTENTOS; k++) {
    try { return await fn(); }
    catch (e) {
      ultimo = e;
      // permiso denegado o datos inválidos: reintentar no sirve
      if (['permission-denied', 'invalid-argument', 'failed-precondition'].includes(e.code)) break;
      await new Promise((r) => setTimeout(r, 800 * (k + 1)));
    }
  }
  throw ultimo;
}

/** Sube un archivo de audio en partes. onProgreso(0..1). Devuelve la ficha guardada. */
export async function subirPista(pid, carreraId, file, duracion = 0, onProgreso = () => {}) {
  if (!file?.size) throw Object.assign(new Error('El archivo está vacío.'), { code: 'archivo' });
  if (file.size > PISTA_MAX_BYTES) throw Object.assign(new Error('La pista supera 8 MB.'), { code: 'archivo' });
  const partes = Math.ceil(file.size / TROZO);
  const v = idAleatorio();
  const ref = doc(db, 'pistas', pid);
  const anterior = (await getDocFromServer(ref)).data()?.v ?? null;
  const parte = (i) => doc(ref, 'versiones', v, 'partes', String(i));

  let hechas = 0, siguiente = 0;
  const trabajador = async () => {
    while (siguiente < partes) {
      const i = siguiente++;
      const d = await aBase64(file.slice(i * TROZO, (i + 1) * TROZO));
      try {
        await conReintentos(() => setDoc(parte(i), { d, carreraId }));
      } catch (e) { e.etapa = `parte ${i + 1} de ${partes}`; throw e; }
      onProgreso(++hechas / partes);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALELO, partes) }, trabajador));

  const ficha = { nombre: file.name.slice(0, 120), tipo: file.type || 'audio/mpeg',
    tamano: file.size, partes, duracion: Math.round(duracion) || 0, carreraId, v };
  try {
    await runTransaction(db, async (tx) => {
      const actual = (await tx.get(ref)).data()?.v ?? null;
      if (actual !== anterior) throw new Error('Otra sesión cambió la pista. Vuelve a seleccionarla si quieres reemplazarla.');
      tx.set(ref, ficha);
      tx.update(doc(db, 'participantes', pid), {
        tienePista: true, pistaNombre: ficha.nombre, pistaDuracion: ficha.duracion, pistaVersion: v,
      });
    });
  } catch (e) { e.etapa = 'publicar la pista'; throw e; }
  return ficha;
}

/** Explica en palabras simples por qué falló una subida. */
export function motivoFalloPista(e) {
  const c = e?.code || '';
  if (c === 'permission-denied') return 'permiso denegado: falta publicar las reglas nuevas (firebase deploy) o la edición está cerrada';
  if (c === 'resource-exhausted') return 'se agotó la cuota diaria gratuita de Firebase';
  if (c === 'unavailable' || c === 'deadline-exceeded') return 'conexión inestable';
  if (c === 'archivo') return e.message;
  return e?.message || c || 'error desconocido';
}

// La caché conserva blobs, no URLs. Cada reproductor libera su propia URL.
const cachePistas = new Map();
const PARALELO_BAJADA = 4;
const decodificar = (b64) => Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
async function obtenerPista(pid, onProgreso, version, guardarEnRAM = true) {
  const leer = guardarEnRAM ? getDoc : getDocFromServer;
  const ref = doc(db, 'pistas', pid);
  let ficha;
  let clave = `${pid}:${version}`;
  if (guardarEnRAM && version && cachePistas.has(clave)) return cachePistas.get(clave);
  const f = await leer(ref);
  if (!f.exists()) throw new Error('Este participante no tiene pista publicada.');
  ficha = f.data();
  const { partes, tipo, nombre, tamano, v } = ficha;
  if (!guardarEnRAM && (v || '') !== version) throw new Error('La versión publicada cambió. Actualiza la lista de pistas.');
  if (!Number.isInteger(partes) || partes < 1 || partes > 40) throw new Error('La ficha de la pista es inválida.');
  clave = `${pid}:${v ?? 'legado'}`;
  if (guardarEnRAM && cachePistas.has(clave)) return cachePistas.get(clave);
  const promesa = (async () => {
    const trozos = new Array(partes);
    let siguiente = 0, hechas = 0;
    const trabajador = async () => {
      while (siguiente < partes) {
        const i = siguiente++;
        const parte = typeof v === 'string'
          ? doc(ref, 'versiones', v, 'partes', String(i)) : doc(ref, 'partes', String(i));
        const s = await leer(parte);
        if (!s.exists()) throw new Error('La pista está incompleta. Solicita una nueva carga.');
        trozos[i] = decodificar(s.data().d);
        onProgreso(++hechas / partes);
      }
    };
    const lecturas = await Promise.allSettled(Array.from({ length: Math.min(PARALELO_BAJADA, partes) }, trabajador));
    const fallo = lecturas.find((r) => r.status === 'rejected');
    if (fallo) throw fallo.reason;
    const blob = new Blob(trozos, { type: tipo || 'audio/mpeg' });
    if (blob.size !== tamano) throw new Error('La pista descargada no coincide con su tamaño publicado.');
    return { blob, nombre };
  })();
  if (!guardarEnRAM) return promesa;
  cachePistas.set(clave, promesa);
  if (cachePistas.size > 3) cachePistas.delete(cachePistas.keys().next().value);
  promesa.catch(() => { if (cachePistas.get(clave) === promesa) cachePistas.delete(clave); });
  return promesa;
}

export async function descargarPista(pid, onProgreso = () => {}, version, crearUrl = true) {
  const pista = await obtenerPista(pid, onProgreso, version);
  return crearUrl ? { ...pista, url: URL.createObjectURL(pista.blob) } : pista;
}

export function descargarPistaProyeccion(pid, version, progreso = () => {}) {
  return obtenerPista(pid, progreso, version, false);
}

export const rutaPorRol = (rol) => ({ admin: 'admin.html', jurado: 'jurado.html', encargado: 'panel.html' }[rol] || 'gala.html');

/**
 * Protege una página: exige sesión iniciada y uno de los roles indicados.
 * Devuelve { user, perfil } o redirige al login.
 */
export async function requiereRol(roles) {
  if (!CONFIG_LISTO) throw new Error('sin-config');
  const user = await usuarioActual();
  const pagina = location.pathname.split('/').pop() || 'index.html';
  if (!user || user.isAnonymous) {
    location.replace(`login.html?next=${encodeURIComponent(pagina)}`);
    throw new Error('sin-sesion');
  }
  const perfil = await perfilDe(user.uid);
  if (!perfil || !roles.includes(perfil.rol)) {
    toast('Tu cuenta no tiene permiso para esta sección.', 'error');
    setTimeout(() => location.replace(perfil ? rutaPorRol(perfil.rol) : 'login.html'), 1600);
    throw new Error('sin-permiso');
  }
  return { user, perfil };
}

export async function salir() {
  if (auth) await signOut(auth);
  location.href = 'index.html';
}

/** Traduce errores de Firebase a mensajes claros en español. */
export function mensajeError(e) {
  const c = e?.code || e?.message || '';
  const m = {
    'auth/invalid-credential': 'Correo o contraseña incorrectos.',
    'auth/invalid-email': 'El correo no es válido.',
    'auth/user-not-found': 'No existe una cuenta con ese correo.',
    'auth/wrong-password': 'Contraseña incorrecta.',
    'auth/email-already-in-use': 'Ya existe una cuenta con ese correo. Inicia sesión.',
    'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
    'auth/too-many-requests': 'Demasiados intentos. Espera un momento.',
    'auth/operation-not-allowed': 'Activa este método de acceso en Firebase → Authentication.',
    'auth/admin-restricted-operation': 'Activa el acceso Anónimo en Firebase → Authentication.',
    'auth/network-request-failed': 'Sin conexión a internet.',
    'permission-denied': 'Acción no permitida (revisa tu rol o el estado del evento).',
    'unavailable': 'Sin conexión con el servidor. Reintenta.',
  };
  for (const k in m) if (c.includes(k)) return m[k];
  return e?.code ? 'Ocurrió un error: ' + (e.message || c) : (e?.message || 'Ocurrió un error inesperado.');
}