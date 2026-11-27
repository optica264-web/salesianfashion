// =============================================================
//  core.js — Conexión a Firebase (SDK v10 modular vía CDN)
//  Inicializa App, Auth y Firestore, y expone helpers de sesión
//  y del documento de control del evento (config/evento).
// =============================================================
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, initializeAuth, inMemoryPersistence, onAuthStateChanged, signOut, createUserWithEmailAndPassword, updateProfile }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, deleteDoc, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';
import { CARRERAS_DEFAULT, PESO_JURADO_DEFAULT, toast, avisoFaltaConfig } from './ui.js';

/** true cuando ya pegaste tus credenciales reales en firebase-config.js */
export const CONFIG_LISTO = !!firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith('TU_');

export const app = CONFIG_LISTO ? initializeApp(firebaseConfig) : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;

if (!CONFIG_LISTO) avisoFaltaConfig();

/**
 * Documento de control en vivo: config/evento
 *  - carreras:              lista editable de carreras
 *  - inscripcionesAbiertas: permite o bloquea nuevas inscripciones
 *  - enEscena:              ID del participante que está en pasarela
 *  - mostrarResultados:     el ranking se ve en los celulares del público (la TV nunca lo muestra)
 *  - juradoBloqueado:       congela las calificaciones del jurado
 *  - pesoJurado:            0.7 = 70 % jurado / 30 % público
 *  - fase:                  'gala' | 'ganadores' (revela el podio)
 */
export const EVENTO_DEFAULT = {
  carreras: CARRERAS_DEFAULT,
  inscripcionesAbiertas: true,
  enEscena: null,
  mostrarResultados: false, // sorpresa: el ranking no se muestra hasta la premiación
  juradoBloqueado: false,
  pesoJurado: PESO_JURADO_DEFAULT,
  fase: 'gala',
  edicionAbierta: true,  // encargados pueden editar participantes después de confirmar
  musicaEnPantalla: true, // pantalla.html reproduce la pista de quien está en escena
};

/** Escucha en tiempo real config/evento (con valores por defecto). */
export function escucharEvento(cb) {
  if (!db) { cb({ ...EVENTO_DEFAULT }); return () => {}; }
  return onSnapshot(doc(db, 'config', 'evento'),
    (s) => cb({ ...EVENTO_DEFAULT, ...(s.exists() ? s.data() : {}) }),
    (e) => { console.error(e); cb({ ...EVENTO_DEFAULT }); });
}

/**
 * Documento LIVIANO que escuchan los celulares del público: config/votacion
 *  { categoria: 'sombrero' | null,   ← categoría con votación abierta
 *    candidatos: [{ id, nombre, carrera, presentacion, mini }] }
 * Cambia solo al abrir/cerrar una votación (pocas veces por noche), así cientos de
 * celulares conectados gastan muy pocas lecturas.
 */
export function escucharVotacion(cb) {
  if (!db) { cb({ categoria: null, candidatos: [] }); return () => {}; }
  return onSnapshot(doc(db, 'config', 'votacion'),
    (s) => cb({ categoria: null, candidatos: [], ...(s.exists() ? s.data() : {}) }),
    (e) => { console.error(e); cb({ categoria: null, candidatos: [] }); });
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
  }
  const { user } = await createUserWithEmailAndPassword(authAltas, email, password);
  await updateProfile(user, { displayName: nombre });
  const uid = user.uid;
  await signOut(authAltas);
  return uid;
}

/** Fotos de participantes (colección "fotos", 1 doc por participante) con caché en memoria. */
const cacheFotos = new Map();
export const fotoCacheada = (pid, v = 0) => cacheFotos.get(`${pid}:${v}`);
export async function fotoDe(pid, v = 0) {
  const k = `${pid}:${v}`;
  if (cacheFotos.has(k)) return cacheFotos.get(k);
  if (!db) return null;
  try {
    const s = await getDoc(doc(db, 'fotos', pid));
    const src = s.exists() ? s.data().foto : null;
    cacheFotos.set(k, src);
    return src;
  } catch { return null; }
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
  const anterior = await getDoc(doc(db, 'pistas', pid)).catch(() => null);
  const partesAntes = anterior?.exists() ? anterior.data().partes || 0 : 0;

  let hechas = 0, siguiente = 0;
  const trabajador = async () => {
    while (siguiente < partes) {
      const i = siguiente++;
      const d = await aBase64(file.slice(i * TROZO, (i + 1) * TROZO));
      try {
        await conReintentos(() => setDoc(doc(db, 'pistas', pid, 'partes', String(i)), { d, carreraId }));
      } catch (e) { e.etapa = `parte ${i + 1} de ${partes}`; throw e; }
      onProgreso(++hechas / partes);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALELO, partes) }, trabajador));

  const ficha = { nombre: file.name.slice(0, 120), tipo: file.type || 'audio/mpeg', tamano: file.size, partes, duracion: Math.round(duracion) || 0, carreraId, v: Date.now() };
  try { await conReintentos(() => setDoc(doc(db, 'pistas', pid), ficha)); }
  catch (e) { e.etapa = 'ficha de la pista'; throw e; }
  for (let i = partes; i < partesAntes; i++) await deleteDoc(doc(db, 'pistas', pid, 'partes', String(i))).catch(() => {});
  cachePistas.delete(pid);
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

/** Borra la ficha y todas las partes de una pista. */
export async function borrarPista(pid) {
  const f = await getDoc(doc(db, 'pistas', pid)).catch(() => null);
  if (!f?.exists()) return;
  const n = f.data().partes || 0;
  await deleteDoc(f.ref);
  for (let i = 0; i < n; i++) await deleteDoc(doc(db, 'pistas', pid, 'partes', String(i))).catch(() => {});
}

/**
 * Descarga y une las partes → { blob, nombre, url }.
 * - Baja varias partes a la vez (mucho más rápido que de una en una).
 * - Guarda en caché la PROMESA: si la pista ya se está descargando
 *   (por la precarga), quien la pida espera esa misma descarga.
 */
const cachePistas = new Map();
const PARALELO_BAJADA = 6;
const decodificar = (b64) => {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let j = 0; j < bin.length; j++) u8[j] = bin.charCodeAt(j);
  return u8;
};
export function descargarPista(pid, onProgreso = () => {}) {
  if (cachePistas.has(pid)) return cachePistas.get(pid);
  const promesa = (async () => {
    const f = await getDoc(doc(db, 'pistas', pid));
    if (!f.exists()) throw new Error('Este participante no tiene pista subida.');
    const { partes, tipo, nombre } = f.data();
    const trozos = new Array(partes);
    let siguiente = 0, hechas = 0;
    const trabajador = async () => {
      while (siguiente < partes) {
        const i = siguiente++;
        const s = await getDoc(doc(db, 'pistas', pid, 'partes', String(i)));
        if (!s.exists()) throw new Error('La pista está incompleta: vuelve a subirla.');
        trozos[i] = decodificar(s.data().d);
        onProgreso(++hechas / partes);
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALELO_BAJADA, partes) }, trabajador));
    const blob = new Blob(trozos, { type: tipo || 'audio/mpeg' });
    return { blob, nombre, url: URL.createObjectURL(blob) };
  })();
  cachePistas.set(pid, promesa);
  promesa.catch(() => cachePistas.delete(pid)); // si falla, se puede reintentar
  return promesa;
}

/** Precarga pistas en segundo plano, de una en una y en el orden dado. */
let colaPrecarga = Promise.resolve();
export function precargarPistas(ids) {
  for (const id of ids) {
    if (cachePistas.has(id)) continue;
    colaPrecarga = colaPrecarga.then(() => descargarPista(id).catch(() => {}));
  }
  return colaPrecarga;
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