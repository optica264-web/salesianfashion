// =============================================================
//  ingresoControl.js — Persistencia del orden de ingreso (config/ingreso)
//  Cada acción es una transacción: lee el estado vigente, comprueba que
//  nadie lo cambió (id + revisión), registra el turno y pone en escena
//  al participante en config/evento. Así no hay ingresos duplicados
//  aunque haya dos pestañas de administración abiertas.
// =============================================================
import { doc, runTransaction, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { verificarAudio } from './proyeccion.js';
import { idAleatorio } from './ui.js';
import { aplicarAccion, nuevoIngreso } from './ingreso.js';

export const refIngreso = (db) => doc(db, 'config', 'ingreso');

const mismoEstado = (a, b) => (a?.id || null) === (b?.id || null) && (a?.revision ?? null) === (b?.revision ?? null);

async function leerBase(tx, db) {
  const [ingreso, pasarela, evento] = await Promise.all([
    tx.get(refIngreso(db)), tx.get(doc(db, 'config', 'pasarela')), tx.get(doc(db, 'config', 'evento')),
  ]);
  if (pasarela.data()?.activa) throw new Error('Detén la pasarela automática anterior antes de usar el orden de ingreso.');
  if (evento.data()?.resultadosCerrados) throw Object.assign(new Error('Los resultados ya están cerrados.'), { code: 'failed-precondition' });
  return { actual: ingreso.exists() ? ingreso.data() : null, evento: evento.data() || {} };
}

/** Crea (o reinicia) el ingreso con un plan fijo de turnos. Fija el padrón. */
export function iniciarIngreso(db, turnos, visto = null) {
  return runTransaction(db, async (tx) => {
    const { actual } = await leerBase(tx, db);
    if (!mismoEstado(actual, visto)) throw new Error('El ingreso cambió en otra sesión. Revisa el estado actual.');
    const estado = nuevoIngreso(turnos, idAleatorio());
    tx.update(doc(db, 'config', 'evento'), { padronFijado: true });
    tx.set(refIngreso(db), { ...estado, iniciado: serverTimestamp(), actualizado: serverTimestamp() });
    return estado.id;
  });
}

/**
 * accion: 'ingresar' | 'omitir' | 'deshacer'. `visto` es el estado que muestra la pantalla
 * del administrador; `pid` el participante de ese turno (o el último registrado al deshacer).
 */
export function accionIngreso(db, visto, accion, pid, { omitirAudio = false } = {}) {
  return runTransaction(db, async (tx) => {
    const { actual, evento } = await leerBase(tx, db);
    if (!actual || !mismoEstado(actual, visto)) throw new Error('El ingreso cambió en otra sesión. Revisa el turno actual.');
    const { estado, enEscena } = aplicarAccion(actual, accion, pid);
    // La pantalla debe tener la pista lista antes de poner al participante en escena.
    if (accion === 'ingresar' && evento.musicaEnPantalla !== false && !omitirAudio) await verificarAudio(tx, db, pid);
    tx.set(refIngreso(db), { ...estado, actualizado: serverTimestamp() });
    if (enEscena !== undefined) {
      tx.update(doc(db, 'config', 'evento'), { enEscena, escenaPasarela: null, ...(enEscena ? { padronFijado: true } : {}) });
    }
    return estado;
  });
}
