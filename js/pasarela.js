// =============================================================
//  pasarela.js — Pasarela automática (compartido por admin,
//  pantalla y jurado)
//
//  Documento config/pasarela:
//   { activa, categoria, orden:[participanteId…], indice,
//     duracion,        // segundos por participante (por defecto)
//     usarPista,       // true = cada uno dura lo que dura su pista
//     maxPista,        // tope en segundos cuando usarPista = true
//     restante,        // segundos que quedaban al momento de escribir
//     pausada, abrirVotacionAlFinal, terminada }
//
//  Para no depender de que los relojes de las computadoras estén
//  sincronizados, cada página cuenta el tiempo desde que RECIBE
//  el cambio (restante − segundos transcurridos desde la recepción).
// =============================================================

import { doc, getDoc, setDoc, runTransaction, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { fotoDe } from './core.js';
import { miniDesdeDataUrl } from './ui.js';

/** Segundos que le quedan al participante actual. */
export function restanteDe(p, recibidoEn) {
  if (!p?.activa) return 0;
  if (p.pausada) return Math.max(0, p.restante || 0);
  return Math.max(0, (p.restante || 0) - (Date.now() - recibidoEn) / 1000);
}

/** Duración del turno de un participante. */
export function duracionPara(participante, p) {
  if (p?.usarPista && participante?.pistaDuracion) {
    return Math.round(Math.min(Math.max(participante.pistaDuracion, 20), p.maxPista || 300));
  }
  return p?.duracion || 90;
}

/** 75 → "1:15" */
export const fmtReloj = (s) => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/** Orden inicial sugerido: por carrera y número de participante. */
export const ordenSugerido = (lista) =>
  [...lista].sort((a, b) => a.carrera.localeCompare(b.carrera) || a.slot - b.slot).map((p) => p.id);

// =============================================================
//  MOTOR COMPARTIDO
//  Lo ejecutan la pantalla gigante (si tiene sesión de admin) y el
//  panel admin. Cada uno programa el avance; una transacción asegura
//  que solo UNO avance cada turno, aunque estén abiertos los dos.
// =============================================================

/**
 * @param db
 * @param obtenerParticipante (id) => participante (para calcular su duración)
 * @param alTerminar (pasaradaFinalizada) => void  — solo lo llama quien cerró la pasarela
 */
export function crearMotor({ db, obtenerParticipante, alTerminar }) {
  const refPas = doc(db, 'config', 'pasarela');
  const refEv = doc(db, 'config', 'evento');
  let t = null;

  async function avanzar(desde, delta) {
    let termino = null;
    await runTransaction(db, async (tx) => {
      const s = await tx.get(refPas);
      const d = s.exists() ? s.data() : null;
      if (!d?.activa || d.indice !== desde) return; // otro equipo ya avanzó
      const nuevo = desde + delta;
      if (nuevo < 0) return;
      if (nuevo >= d.orden.length) {
        tx.update(refPas, { activa: false, terminada: true, indice: d.orden.length, restante: 0 });
        tx.set(refEv, { enEscena: null }, { merge: true });
        termino = d;
        return;
      }
      tx.update(refPas, { indice: nuevo, restante: duracionPara(obtenerParticipante(d.orden[nuevo]), d), pausada: false });
      tx.set(refEv, { enEscena: d.orden[nuevo] }, { merge: true });
    });
    if (termino) await alTerminar?.(termino);
    return termino;
  }

  /** Programa el próximo avance según el estado recibido. */
  function programar(pas, recibidoEn) {
    clearTimeout(t);
    if (!pas?.activa || pas.pausada) return;
    const espera = restanteDe(pas, recibidoEn) * 1000 + 250 + Math.random() * 400; // pequeño desfase entre equipos
    t = setTimeout(() => avanzar(pas.indice, 1).catch((e) => console.error('Motor de pasarela:', e)), espera);
  }

  return { avanzar, programar };
}

/**
 * Abre la votación del público de una categoría: publica en config/votacion
 * los candidatos (participantes de carreras confirmadas) con miniaturas.
 */
export async function abrirVotacionCategoria(db, cat, participantes, confirmadas) {
  const lista = participantes.filter((p) => p.categoria === cat && confirmadas.has(p.carreraId))
    .sort((a, b) => a.carrera.localeCompare(b.carrera) || a.slot - b.slot);
  const candidatos = [];
  for (const p of lista) {
    let mini = null;
    if (p.tieneFoto) {
      const m = await getDoc(doc(db, 'minis', p.id));
      if (m.exists() && m.data().v === (p.fotoV || 0)) mini = m.data().mini;
      else {
        const foto = await fotoDe(p.id, p.fotoV || 0);
        if (foto) { mini = await miniDesdeDataUrl(foto); await setDoc(doc(db, 'minis', p.id), { mini, v: p.fotoV || 0 }); }
      }
    }
    candidatos.push({ id: p.id, nombre: p.nombre, carrera: p.carrera, presentacion: p.presentacion || '', ...(mini ? { mini } : {}) });
  }
  if (JSON.stringify(candidatos).length > 900000) candidatos.forEach((c) => delete c.mini); // límite de 1 MB por documento
  await setDoc(doc(db, 'config', 'votacion'), { categoria: cat, candidatos, abierta: serverTimestamp() });
  return candidatos.length;
}