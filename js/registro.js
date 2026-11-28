// =============================================================
//  registro.js — Alta y edición de participantes de una carrera
//  La organización (admin) registra a los participantes. Cada carrera
//  tiene un documento inscripciones/{carreraId} y hasta 2 participantes
//  por categoría: el cupo 1 ingresa en el ciclo 1 y el cupo 2 en el ciclo 2.
// =============================================================
import { doc, getDocFromServer, runTransaction, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { CATEGORIAS, CUPOS_POR_CATEGORIA, idAleatorio, codigoRegistro, urlValida } from './ui.js';
import { subirPista, motivoFalloPista, descargarPista } from './core.js';

export const SLOTS = CATEGORIAS.flatMap((c) => Array.from({ length: CUPOS_POR_CATEGORIA }, (_, i) => `${c.id}_${i + 1}`));

/**
 * Guarda la inscripción de una carrera y sus participantes en una transacción.
 *  modo: 'nuevo' | 'editar'; id: carreraId; carrera: nombre oficial (solo al crear)
 *  datos: { agrupacion, delegado, celular, driveUrl, participantes: [{ idAnterior, reemplazar, categoria, slot,
 *           nombre, presentacion, foto, pista }] }
 *  usuario: { uid, email }; esAdmin: la organización crea la inscripción ya confirmada.
 * Devuelve { codigo, id, personas } (personas lleva el pid definitivo de cada participante).
 */
export function guardarInscripcion(db, { modo, id, carrera, datos, usuario, esAdmin = false, padronFijado = false }) {
  const ref = doc(db, 'inscripciones', id);
  const nuevosIds = Object.fromEntries(SLOTS.map((k) => [k, `${id}_${k}_${idAleatorio().replaceAll('-', '')}`]));
  return runTransaction(db, async (tx) => {
    const actual = await tx.get(ref);
    const ant = actual.data();
    if (modo === 'nuevo' && ant && ant.estado !== 'rechazado') {
      throw new Error(`${carrera} ya tiene una inscripción activa.`);
    }
    if (modo === 'editar' && !['pendiente', 'confirmado'].includes(ant?.estado)) {
      throw new Error('Esta inscripción ya no se puede editar.');
    }
    const previos = ant ? await Promise.all(SLOTS.map(async (k) => {
      const pid = ant.cupos ? ant.cupos[k] : `${id}_${k}`;
      const d = pid ? await tx.get(doc(db, 'participantes', pid)) : null;
      return [k, d?.exists() ? { ...d.data(), id: d.id } : null];
    })) : [];
    const porCupo = Object.fromEntries(previos);
    const cupos = {};
    const personas = datos.participantes.map((p) => {
      const k = `${p.categoria}_${p.slot}`;
      const anterior = porCupo[k];
      if (modo === 'editar' && (anterior?.id || null) !== p.idAnterior) {
        throw new Error('El cupo cambió en otra sesión. Vuelve a abrir el formulario.');
      }
      const conservar = modo === 'editar' && !p.reemplazar && anterior;
      const pid = conservar ? anterior.id : nuevosIds[k];
      cupos[k] = pid;
      return { ...p, pid, anterior: conservar || null };
    });
    const base = {
      agrupacion: datos.agrupacion, delegado: datos.delegado, celular: datos.celular,
      driveUrl: datos.driveUrl ? new URL(datos.driveUrl).href : '',
      totalParticipantes: personas.length, aceptaReglamento: true,
    };
    const cambianCupos = SLOTS.some((k) => (porCupo[k]?.id || null) !== (cupos[k] || null));
    if (padronFijado && cambianCupos) throw new Error('El padrón de participantes ya está fijado.');
    let codigo = ant?.codigo;
    if (modo === 'nuevo') {
      codigo = codigoRegistro();
      tx.set(ref, {
        ...base, cupos, carrera, carreraId: id, codigo, estado: esAdmin ? 'confirmado' : 'pendiente',
        uid: usuario.uid, email: usuario.email, fechaRegistro: serverTimestamp(),
      });
    } else {
      tx.update(ref, {
        ...base, ...(cambianCupos || ant.cupos ? { cupos } : {}), actualizado: serverTimestamp(),
        ...(ant.estado === 'confirmado' && !esAdmin ? { editadoTrasConfirmar: true } : {}),
      });
    }
    for (const p of personas) {
      const a = p.anterior;
      if (p.foto) tx.set(doc(db, 'fotos', p.pid), { foto: p.foto, carreraId: id, actualizado: serverTimestamp() });
      tx.set(doc(db, 'participantes', p.pid), {
        categoria: p.categoria, slot: p.slot, nombre: p.nombre, presentacion: p.presentacion,
        driveUrl: urlValida(a?.driveUrl) ? a.driveUrl : '',
        tienePista: !!a?.tienePista, pistaNombre: a?.pistaNombre || '', pistaDuracion: a?.pistaDuracion || 0,
        ...(a?.pistaVersion ? { pistaVersion: a.pistaVersion } : {}),
        carreraId: id, carrera: modo === 'nuevo' ? carrera : ant.carrera,
        tieneFoto: !!p.foto || !!a?.tieneFoto, fotoV: p.foto ? Date.now() : a?.fotoV || 0,
        votosPublico: a?.votosPublico || 0, sumaPublico: a?.sumaPublico || 0,
        creado: a?.creado || serverTimestamp(),
      });
    }
    return { codigo, id, personas };
  });
}

/**
 * Intercambia los ciclos de una categoría: quien ingresaba en el ciclo 1 pasa al 2 y viceversa.
 * El ciclo forma parte del ID del participante (cupo), así que se crean de nuevo en el cupo
 * contrario copiando nombre, presentación, foto y pista. Solo antes de fijar el padrón.
 * Devuelve los fallos de copia de pista (el participante queda registrado sin pista).
 */
export async function intercambiarCiclos(db, { carreraId, categoria, usuario, onProgreso = () => {} }) {
  const insc = (await getDocFromServer(doc(db, 'inscripciones', carreraId))).data();
  if (!insc) throw new Error('La carrera no tiene participantes registrados.');
  const porCupo = Object.fromEntries(await Promise.all(SLOTS.map(async (k) => {
    const pid = insc.cupos ? insc.cupos[k] : `${carreraId}_${k}`;
    const s = pid ? await getDocFromServer(doc(db, 'participantes', pid)) : null;
    return [k, s?.exists() ? { ...s.data(), id: s.id } : null];
  })));
  const k1 = `${categoria}_1`, k2 = `${categoria}_2`;
  const a = porCupo[k1], b = porCupo[k2];
  if (!a && !b) throw new Error('No hay participantes en esta categoría.');
  const fotoDe = async (p) => (p?.tieneFoto ? (await getDocFromServer(doc(db, 'fotos', p.id))).data()?.foto || null : null);
  const [fotoA, fotoB] = await Promise.all([fotoDe(a), fotoDe(b)]);
  const participantes = SLOTS.filter((k) => porCupo[k] && k !== k1 && k !== k2).map((k) => ({
    idAnterior: porCupo[k].id, reemplazar: false, categoria: porCupo[k].categoria, slot: porCupo[k].slot,
    nombre: porCupo[k].nombre, presentacion: porCupo[k].presentacion || '', foto: null, pista: null }));
  const mover = (origen, foto, slot, ocupante) => ({ idAnterior: ocupante?.id || null, reemplazar: true, categoria, slot,
    nombre: origen.nombre, presentacion: origen.presentacion || '', foto, pista: null, origen });
  if (b) participantes.push(mover(b, fotoB, 1, a));
  if (a) participantes.push(mover(a, fotoA, 2, b));
  const { personas } = await guardarInscripcion(db, { modo: 'editar', id: carreraId, usuario, esAdmin: true,
    datos: { agrupacion: insc.agrupacion, delegado: insc.delegado, celular: insc.celular || '', driveUrl: insc.driveUrl || '', participantes } });
  // Las pistas se copian aparte (no caben en la transacción).
  const fallos = [];
  for (const p of personas.filter((x) => x.origen?.tienePista)) {
    try {
      onProgreso(`Copiando la pista de ${p.nombre}…`);
      const { blob, nombre } = await descargarPista(p.origen.id, undefined, p.origen.pistaVersion, false);
      await subirPista(p.pid, carreraId, new File([blob], nombre || 'pista.mp3', { type: blob.type || 'audio/mpeg' }), p.origen.pistaDuracion || 0);
    } catch (e) { fallos.push({ nombre: p.nombre, motivo: motivoFalloPista(e) }); }
  }
  return fallos;
}

/**
 * Sube las pistas elegidas después de guardar (no caben en la transacción).
 * onProgreso(texto, fraccion 0..1). Devuelve los fallos para reintentar.
 */
export async function subirPistas(carreraId, personas, onProgreso = () => {}) {
  const conPista = personas.filter((p) => p.pista);
  const fallos = [];
  for (let i = 0; i < conPista.length; i++) {
    const p = conPista[i];
    onProgreso(`Subiendo pista ${i + 1} de ${conPista.length}: ${p.nombre}`, i / conPista.length);
    try {
      await subirPista(p.pid, carreraId, p.pista.file, p.pista.duracion, (x) => onProgreso(null, (i + x) / conPista.length));
    } catch (e) {
      console.error('Fallo al subir pista', p.pid, e.etapa, e.code, e);
      fallos.push({ ...p, motivo: motivoFalloPista(e), etapa: e.etapa });
    }
  }
  return fallos;
}
