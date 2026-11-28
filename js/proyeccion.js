import { doc, getDocFromServer, runTransaction, serverTimestamp, setDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

// Permiso de sonido del proyector (config/audioProyeccion). Antes: 15 s de vigencia y renovación cada 4 s.
// Con 40 s / 12 s quedan 3 renovaciones de margen y se ahorran 2/3 de lecturas y escrituras.
// El inicio y la posición de las pistas (MARGEN_INICIO, reloj) no cambian.
export const VIGENCIA_AUDIO = 40000;
export const RENOVACION_AUDIO = 12000;
export const MARGEN_INICIO = 1500;
const MARGEN_VENCIMIENTO = 2500;
const relojLocal = () => performance.timeOrigin + performance.now();
let desfase = 0, objetivo = 0, ultimoCalculo = relojLocal();
let incertidumbre = Infinity, ultimaMuestra = -Infinity;
export function ahoraServidor() {
  const local = relojLocal();
  const paso = (local - ultimoCalculo) * 0.1;
  ultimoCalculo = local;
  desfase += Math.max(-paso, Math.min(paso, objetivo - desfase));
  return local + desfase;
}

export const relojCalibrado = () => Number.isFinite(incertidumbre);
let calibracion;
export function calibrarReloj(db, id) {
  calibracion ||= tomarMuestra(db, id).finally(() => { calibracion = null; });
  return calibracion;
}

async function tomarMuestra(db, id) {
  const ref = doc(db, 'relojesProyeccion', id);
  const antes = relojLocal();
  await setDoc(ref, { hora: serverTimestamp() });
  const hora = (await getDocFromServer(ref)).data().hora.toMillis();
  const despues = relojLocal();
  const radio = (despues - antes) / 2;
  if (radio < incertidumbre || despues - ultimaMuestra > 90000) {
    const estimado = hora - (antes + despues) / 2;
    // Conserva la estimación si el nuevo intervalo también la contiene.
    objetivo = relojCalibrado()
      ? Math.max(estimado - radio, Math.min(estimado + radio, objetivo)) : estimado;
    if (!relojCalibrado()) { desfase = objetivo; ultimoCalculo = despues; }
    incertidumbre = radio;
    ultimaMuestra = despues;
  }
}

const refAudio = (db) => doc(db, 'config', 'audioProyeccion');
export const versionPista = (p) => p.pistaVersion || '';

export async function renovarAudio(db, token, listas) {
  const inicio = performance.now();
  const ref = refAudio(db);
  await runTransaction(db, async (tx) => {
    const actual = (await tx.get(ref)).data();
    if (actual && actual.token !== token && actual.hora.toMillis() + VIGENCIA_AUDIO > ahoraServidor()) {
      throw Object.assign(new Error('Otra pantalla tiene el sonido activo.'), { code: 'audio-ocupado' });
    }
    tx.set(ref, { token, listas, hora: serverTimestamp() });
  });
  // Caduca localmente antes que en Firestore, incluso si la respuesta fue lenta.
  return inicio + VIGENCIA_AUDIO - MARGEN_VENCIMIENTO;
}

export function soltarAudio(db, token) {
  return runTransaction(db, async (tx) => {
    const ref = refAudio(db);
    if ((await tx.get(ref)).data()?.token === token) tx.delete(ref);
  });
}

export async function verificarAudio(tx, db, pid) {
  const p = (await tx.get(doc(db, 'participantes', pid))).data();
  if (!p?.tienePista) return;
  const audio = (await tx.get(refAudio(db))).data();
  const edadMaxima = VIGENCIA_AUDIO - MARGEN_VENCIMIENTO - MARGEN_INICIO;
  if (!relojCalibrado() || !audio || !audio.listas
    || audio.hora.toMillis() + edadMaxima < ahoraServidor() + incertidumbre
    || !Object.hasOwn(audio.listas, pid) || audio.listas[pid] !== versionPista(p)) {
    throw Object.assign(new Error('La pantalla activa todavía no tiene la pista requerida.'), { code: 'audio-pendiente' });
  }
}

let apertura;
function almacen() {
  if (!apertura) apertura = new Promise((resolve, reject) => {
    const req = indexedDB.open('salesian-gala-pistas', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('pistas');
    req.onsuccess = () => {
      const base = req.result;
      base.onversionchange = () => { base.close(); apertura = null; };
      resolve(base);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Otra pestaña bloquea el almacenamiento local.'));
  }).catch((e) => { apertura = null; throw e; });
  return apertura;
}

async function operar(modo, operacion) {
  const base = await almacen();
  return new Promise((resolve, reject) => {
    const tx = base.transaction('pistas', modo);
    const req = operacion(tx.objectStore('pistas'));
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(req.error || tx.error || new Error('No se pudo guardar la pista.'));
  });
}

export async function versionesLocales() {
  const claves = await operar('readonly', (s) => s.getAllKeys());
  return new Map(claves);
}

export const pistaLocal = (id, version) => operar('readonly', (s) => s.get([id, version]));

export const guardarPistaLocal = (id, version, pista) => operar('readwrite', (s) => {
  // El reemplazo y la eliminación de la versión anterior son atómicos.
  s.delete(IDBKeyRange.bound([id], [id, []]));
  return s.put(pista, [id, version]);
});
