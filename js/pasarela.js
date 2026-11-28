import { collection, doc, getDoc, getDocsFromServer, setDoc, runTransaction, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { fotoDe } from './core.js';
import { idAleatorio, miniDesdeDataUrl, participantesElegibles } from './ui.js';
import { ahoraServidor, relojCalibrado, MARGEN_INICIO, verificarAudio } from './proyeccion.js';

export const inicioDe = (p, recibidoEn) => (p.desde?.toMillis() ?? recibidoEn) + (p.esperaInicio || 0);
const segundosActivos = (p, recibidoEn) => {
  const fin = p.pausada ? p.pausadaEn?.toMillis() : ahoraServidor();
  return fin === undefined ? 0 : Math.max(0, fin - inicioDe(p, recibidoEn)) / 1000;
};
export const posicionDe = (p, recibidoEn) => (p.transcurrido || 0) + segundosActivos(p, recibidoEn);

export function restanteDe(p, recibidoEn) {
  return p?.activa ? Math.max(0, (p.restante || 0) - segundosActivos(p, recibidoEn)) : 0;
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

// Un mismo motor se ejecuta en administración y en la pantalla autorizada.
const mismaRevision = (a, b) => a?.id === b?.id && a?.revision === b?.revision
  && a?.indice === b?.indice && a?.activa === b?.activa && a?.pausada === b?.pausada;

export function crearMotor({ db, obtenerParticipante, error = console.error }) {
  const refPas = doc(db, 'config', 'pasarela');
  const refEv = doc(db, 'config', 'evento');
  let t, programacion = 0;
  const cancelar = () => { clearTimeout(t); programacion++; };

  function cambiar(visto, accion, { delta = 1, recibidoEn = ahoraServidor(), automatico = false, omitirAudio = false } = {}) {
    return runTransaction(db, async (tx) => {
      const d = (await tx.get(refPas)).data();
      if (!d?.activa || !mismaRevision(d, visto)) {
        if (automatico) return false;
        throw new Error('Otro operador cambió la pasarela. Revisa el turno actual.');
      }
      if (automatico && !relojCalibrado()) return false;
      const r = restanteDe(d, recibidoEn);
      if (automatico && (d.pausada || r > 0.05)) return false;
      const revision = (d.revision || 0) + 1;
      if (accion === 'detener') {
        tx.update(refPas, { activa: false, terminada: false, revision, votoPendiente: false });
        tx.update(refEv, { enEscena: null, escenaPasarela: d.id || null });
      } else if (accion === 'avanzar') {
        const indice = d.indice + delta;
        if (indice < 0) return false;
        if (indice >= d.orden.length) {
          tx.update(refPas, { activa: false, terminada: true, indice, revision, restante: 0,
            votoPendiente: !!d.id && !!d.abrirVotacionAlFinal });
          tx.update(refEv, { enEscena: null, escenaPasarela: d.id || null });
        } else {
          // La duración queda fijada al iniciar la ejecución. Las versiones antiguas tienen fallback.
          const duracionActual = d.duraciones?.[indice] || duracionPara(obtenerParticipante(d.orden[indice]), d);
          const evento = (await tx.get(refEv)).data();
          if (evento?.musicaEnPantalla !== false && !omitirAudio) await verificarAudio(tx, db, d.orden[indice]);
          tx.update(refPas, { indice, revision, restante: duracionActual, duracionActual,
            pausada: false, pausadaEn: null, transcurrido: 0, desde: serverTimestamp(), esperaInicio: MARGEN_INICIO });
          tx.update(refEv, { enEscena: d.orden[indice], escenaPasarela: d.id || null });
        }
      } else {
        if (accion === 'mas') {
          tx.update(refPas, { revision, restante: (d.restante || 0) + 30 });
          return true;
        }
        if (accion === 'pausa') {
          tx.update(refPas, { revision, pausada: true, pausadaEn: serverTimestamp() });
          return true;
        }
        const pausada = d.pausada && accion !== 'seguir';
        if (accion === 'seguir' || (accion === 'reini' && !pausada)) {
          const evento = (await tx.get(refEv)).data();
          if (evento?.musicaEnPantalla !== false && !omitirAudio) await verificarAudio(tx, db, d.orden[d.indice]);
        }
        const restante = accion === 'reini' ? d.duracionActual : r;
        const transcurrido = accion === 'reini' ? 0 : posicionDe(d, recibidoEn);
        tx.update(refPas, { revision, restante, pausada, transcurrido, desde: serverTimestamp(),
          pausadaEn: pausada ? serverTimestamp() : null,
          esperaInicio: pausada ? 0 : MARGEN_INICIO,
          ...(accion === 'reini' ? { reinicio: revision } : {}) });
      }
      return true;
    });
  }

  function programar(pas, recibidoEn) {
    cancelar();
    if ((!pas?.activa || pas.pausada) && !pas?.votoPendiente) return;
    const boleto = programacion;
    let ultimoError;
    const tarea = async () => {
      if (boleto !== programacion) return;
      if (navigator.onLine === false || (!pas.votoPendiente && !relojCalibrado())) {
        t = setTimeout(tarea, 3000); return;
      }
      try {
        if (pas.votoPendiente) await abrirVotacionCategoria(db, pas.categoria, null, pas.id);
        else {
          const cambio = await cambiar(pas, 'avanzar', { recibidoEn, automatico: true });
          if (!cambio && boleto === programacion && restanteDe(pas, recibidoEn) > 0) {
            const margen = Math.max(0, inicioDe(pas, recibidoEn) - ahoraServidor());
            t = setTimeout(tarea, margen + restanteDe(pas, recibidoEn) * 1000 + 250);
          }
        }
      } catch (e) {
        if (boleto !== programacion) return;
        const clave = e.code || e.message;
        if (clave !== ultimoError) error(e, !!pas.votoPendiente);
        ultimoError = clave;
        // Si otra categoría ya está abierta, el operador debe cerrarla primero.
        if (!['permission-denied', 'invalid-argument', 'failed-precondition'].includes(e.code)) t = setTimeout(tarea, pas.votoPendiente ? 6000 : 3000);
      }
    };
    const espera = pas.votoPendiente ? 150 : restanteDe(pas, recibidoEn) * 1000 + Math.max(0, inicioDe(pas, recibidoEn) - ahoraServidor()) + 250;
    t = setTimeout(tarea, espera + Math.random() * 200);
  }

  function omitirVoto(id) {
    return runTransaction(db, async (tx) => {
      const d = (await tx.get(refPas)).data();
      if (d?.id === id && d.votoPendiente) tx.update(refPas, { votoPendiente: false });
    });
  }
  return { cambiar, programar, cancelar, omitirVoto };
}

export function ponerEscenaManual(db, pid, omitirAudio = false) {
  return runTransaction(db, async (tx) => {
    const pas = (await tx.get(doc(db, 'config', 'pasarela'))).data();
    if (pas?.activa) throw new Error('Detén la pasarela automática antes de cambiar la escena manualmente.');
    const ref = doc(db, 'config', 'evento');
    if (pid && !omitirAudio && (await tx.get(ref)).data()?.musicaEnPantalla !== false) {
      await verificarAudio(tx, db, pid);
    }
    tx.update(ref, pid ? { enEscena: pid, padronFijado: true, escenaPasarela: null } : { enEscena: null, escenaPasarela: null });
  });
}

/** Ámbitos de la votación del público: al final de los dos ciclos o al terminar cada ciclo. */
export const AMBITOS_VOTO = { final: 'Final (ambos ciclos)', c1: 'Ciclo 1', c2: 'Ciclo 2' };

/**
 * Abre la votación del público de una categoría: publica en config/votacion
 * los candidatos (participantes de carreras confirmadas) con miniaturas.
 * ambito 'final' = todos los de la categoría; 'c1' / 'c2' = solo los de ese ciclo (cupo).
 */
export async function abrirVotacionCategoria(db, cat, anterior = null, ejecucion = null, ambito = 'final', duracionSeg = 0) {
  if (!AMBITOS_VOTO[ambito]) throw new Error('Ámbito de votación inválido.');
  const refVoto = doc(db, 'config', 'votacion');
  const refEvento = doc(db, 'config', 'evento');
  const refPas = doc(db, 'config', 'pasarela');
  const vigente = (d) => d?.id === ejecucion && d?.votoPendiente && d.categoria === cat;
  const preparar = await runTransaction(db, async (tx) => {
    const [voto, evento] = await Promise.all([tx.get(refVoto), tx.get(refEvento)]);
    if (ejecucion && !vigente((await tx.get(refPas)).data())) return false;
    if ((voto.data()?.ronda || null) !== anterior || (anterior === null && voto.data()?.categoria)) {
      throw new Error('La votación cambió en otra sesión. Cierra la ronda anterior o reintenta.');
    }
    if (evento.data()?.resultadosCerrados) throw Object.assign(new Error('Los resultados ya están cerrados.'), { code: 'failed-precondition' });
    if (!evento.data()?.padronFijado) tx.update(refEvento, { padronFijado: true });
    return true;
  });
  if (!preparar) return 0;
  const [inscripciones, participantes] = await Promise.all(['inscripciones', 'participantes'].map(async (nombre) =>
    (await getDocsFromServer(collection(db, nombre))).docs.map((d) => ({ ...d.data(), id: d.id })),
  ));
  const lista = participantesElegibles(inscripciones, participantes)
    .filter((p) => p.categoria === cat && (ambito === 'final' || p.slot === Number(ambito.slice(1))))
    .sort((a, b) => a.carrera.localeCompare(b.carrera) || a.slot - b.slot);
  if (!lista.length) throw new Error('No hay participantes elegibles para esta categoría.');
  const candidatos = new Array(lista.length);
  let siguiente = 0;
  async function prepararMiniaturas() {
    while (siguiente < lista.length) {
      const i = siguiente++, p = lista[i];
      let mini = null;
      if (p.tieneFoto) {
        try {
          const ref = doc(db, 'minis', p.id);
          const m = await getDoc(ref);
          if (m.exists() && m.data().v === (p.fotoV || 0)) mini = m.data().mini;
          else {
            const foto = await fotoDe(p.id, p.fotoV || 0);
            if (foto) {
              mini = await miniDesdeDataUrl(foto);
              if (mini) await setDoc(ref, { mini, v: p.fotoV || 0 });
            }
          }
        } catch (e) { console.warn('Miniatura omitida:', e.code || e.message); }
      }
      candidatos[i] = { id: p.id, nombre: p.nombre, carrera: p.carrera, ...(mini ? { mini } : {}) };
    }
  }
  await Promise.all(Array.from({ length: Math.min(lista.length, 4) }, prepararMiniaturas));
  if (JSON.stringify(candidatos).length > 900000) candidatos.forEach((c) => delete c.mini); // límite de 1 MB por documento
  const ronda = idAleatorio();
  return runTransaction(db, async (tx) => {
    const actual = (await tx.get(refVoto)).data();
    const pas = (await tx.get(refPas)).data();
    if (ejecucion && !vigente(pas)) return 0;
    if ((actual?.ronda || null) !== anterior || (anterior === null && actual?.categoria)) {
      throw new Error('Otra sesión cambió la votación mientras se preparaba la lista.');
    }
    // duracionSeg > 0: votación con tiempo (el proyector muestra la cuenta regresiva y admin.html la cierra al vencer).
    tx.set(refVoto, { categoria: cat, ambito, candidatos, ids: candidatos.map((p) => p.id), ronda, abierta: serverTimestamp(),
      ...(Number(duracionSeg) > 0 ? { duracionSeg: Number(duracionSeg) } : {}) });
    if (pas?.votoPendiente && pas.categoria === cat) tx.update(refPas, { votoPendiente: false });
    return candidatos.length;
  });
}