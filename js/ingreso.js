// =============================================================
//  ingreso.js — Orden oficial de ingreso por categorías, carreras y ciclos
//  Lógica pura (sin Firebase): la usan admin.html, jurado.html,
//  pantalla.html y las pruebas. El estado vive en config/ingreso.
//
//  Orden: CICLO 1 → Sombrero → Tribus → Cosplay (participante 1 de cada carrera)
//         CICLO 2 → el mismo recorrido con el participante 2.
//  El ciclo de un participante es su número de cupo (slot 1 o 2).
// =============================================================
import { slug } from './ui.js';

export const CICLOS = 2;

/** Carreras del orden oficial. `claves` se buscan como palabras del ID de la carrera. */
export const CARRERAS_INGRESO = {
  gastronomia: { nombre: 'Gastronomía', claves: ['gastronomia'] },
  contaduria: { nombre: 'Contaduría', claves: ['contaduria'] },
  sistemas: { nombre: 'Sistemas', claves: ['sistemas'] },
  psicologia: { nombre: 'Psicología', claves: ['psicologia'] },
  comercial: { nombre: 'Comercial', claves: ['comercial'] },
  educacion: { nombre: 'Educación', claves: ['educacion'] },
  derecho: { nombre: 'Derecho', claves: ['derecho'] },
};

/** Orden obligatorio. No se ordena alfabéticamente ni al azar. */
export const ORDEN_INGRESO = [
  { categoria: 'sombrero', carreras: ['gastronomia', 'contaduria', 'sistemas', 'psicologia', 'comercial', 'educacion', 'derecho'] },
  { categoria: 'tribus', carreras: ['psicologia', 'educacion', 'derecho', 'sistemas', 'contaduria', 'comercial'] },
  { categoria: 'cosplay', carreras: ['educacion', 'psicologia', 'contaduria', 'sistemas', 'derecho', 'gastronomia', 'comercial'] },
];

const palabras = (id) => new Set(slug(id).split('-'));

/**
 * Relaciona cada carrera del orden con una inscripción confirmada.
 * Devuelve { carreras: { clave: { carreraId, carrera } | null }, problemas: [texto] }.
 * Una coincidencia ambigua bloquea el inicio: el orden no puede adivinarse.
 */
export function resolverCarreras(inscripciones) {
  const confirmadas = inscripciones.filter((i) => i.estado === 'confirmado');
  const carreras = {}, problemas = [];
  for (const [clave, def] of Object.entries(CARRERAS_INGRESO)) {
    const hallazgos = confirmadas.filter((i) => def.claves.some((k) => palabras(i.id).has(k)));
    if (hallazgos.length > 1) {
      problemas.push(`${def.nombre}: coincide con varias carreras (${hallazgos.map((i) => i.carrera).join(', ')}).`);
      carreras[clave] = null;
    } else {
      carreras[clave] = hallazgos[0] ? { carreraId: hallazgos[0].id, carrera: hallazgos[0].carrera } : null;
    }
  }
  return { carreras, problemas, ambiguo: problemas.length > 0 };
}

/** Clave del orden (gastronomia, sistemas…) que corresponde a un ID de carrera, o null. */
export function claveDeCarrera(carreraId) {
  const p = palabras(carreraId);
  const claves = Object.entries(CARRERAS_INGRESO).filter(([, def]) => def.claves.some((k) => p.has(k))).map(([k]) => k);
  return claves.length === 1 ? claves[0] : null;
}

/** Categorías en las que participa una carrera según el orden oficial (p. ej. Gastronomía no está en Tribus). */
export function categoriasDeCarrera(carreraId) {
  const clave = claveDeCarrera(carreraId);
  return clave ? ORDEN_INGRESO.filter((b) => b.carreras.includes(clave)).map((b) => b.categoria) : [];
}

/**
 * Carreras del orden de ingreso resueltas contra la lista oficial del evento.
 * lista: [{ id, nombre }]. Devuelve [{ clave, etiqueta, categorias, carreraId, carrera, problema }].
 */
export function carrerasDelOrden(lista) {
  return Object.entries(CARRERAS_INGRESO).map(([clave, def]) => {
    const hallazgos = lista.filter((c) => def.claves.some((k) => palabras(c.id).has(k)));
    const categorias = ORDEN_INGRESO.filter((b) => b.carreras.includes(clave)).map((b) => b.categoria);
    const base = { clave, etiqueta: def.nombre, categorias, carreraId: null, carrera: def.nombre, problema: '' };
    if (hallazgos.length === 1) return { ...base, carreraId: hallazgos[0].id, carrera: hallazgos[0].nombre };
    return { ...base, problema: hallazgos.length
      ? `Coincide con varias carreras: ${hallazgos.map((c) => c.nombre).join(', ')}.`
      : 'No figura en la lista de carreras del evento.' };
  });
}

/**
 * Plan completo e inmutable de turnos: ciclo → categoría → carrera.
 * Un turno sin participante elegible queda vacante (pid: null) y se salta.
 */
export function construirTurnos(carreras, elegibles) {
  const turnos = [];
  for (let ciclo = 1; ciclo <= CICLOS; ciclo++) {
    for (const { categoria, carreras: orden } of ORDEN_INGRESO) {
      orden.forEach((clave, posicion) => {
        const r = carreras[clave];
        const p = r && elegibles.find((x) => x.carreraId === r.carreraId && x.categoria === categoria && x.slot === ciclo);
        turnos.push({
          ciclo, categoria, posicion: posicion + 1, clave,
          carreraId: r?.carreraId || null, carrera: r?.carrera || CARRERAS_INGRESO[clave].nombre,
          pid: p?.id || null, nombre: p?.nombre || '',
        });
      });
    }
  }
  return turnos;
}

/** Primer turno con participante a partir de `desde` (o turnos.length si no quedan). */
export function siguienteIndice(turnos, desde) {
  let i = desde;
  while (i < turnos.length && !turnos[i].pid) i++;
  return i;
}

export function nuevoIngreso(turnos, id) {
  if (!turnos.some((t) => t.pid)) throw new Error('No hay participantes elegibles para el orden de ingreso.');
  const pids = turnos.filter((t) => t.pid).map((t) => t.pid);
  if (new Set(pids).size !== pids.length) throw new Error('Un participante aparece en más de un turno.');
  const indice = siguienteIndice(turnos, 0);
  return { id, estado: indice >= turnos.length ? 'finalizado' : 'en-curso', turnos, indice,
    ingresados: [], omitidos: [], historial: [], revision: 0 };
}

/** Participante que está en escena según el ingreso (último confirmado), o null. */
export function ultimoIngresado(historial) {
  for (let k = historial.length - 1; k >= 0; k--) if (historial[k].accion === 'ingresar') return historial[k].pid;
  return null;
}

/**
 * Aplica 'ingresar' | 'omitir' | 'deshacer' sobre el estado (sin mutarlo).
 * `pid` es el participante que el administrador vio en pantalla: si el turno
 * cambió en otra sesión, la acción se rechaza para no registrar a otra persona.
 * Devuelve { estado, enEscena } — enEscena undefined = no tocar la escena.
 */
export function aplicarAccion(actual, accion, pid = null, ahora = Date.now()) {
  if (!actual?.turnos) throw new Error('El ingreso no está iniciado.');
  const d = { ...actual, ingresados: [...actual.ingresados], omitidos: [...actual.omitidos], historial: [...actual.historial] };
  let enEscena;
  if (accion === 'deshacer') {
    const h = d.historial.pop();
    if (!h) throw new Error('No hay ingresos para deshacer.');
    if (pid && h.pid !== pid) throw new Error('El último registro cambió en otra sesión.');
    const lista = h.accion === 'ingresar' ? d.ingresados : d.omitidos;
    lista.splice(lista.lastIndexOf(h.pid), 1);
    d.indice = h.i;
    if (h.accion === 'ingresar') enEscena = ultimoIngresado(d.historial);
  } else if (accion === 'ingresar' || accion === 'omitir') {
    if (d.estado === 'finalizado' || d.indice >= d.turnos.length) throw new Error('Todos los ingresos ya finalizaron.');
    const turno = d.turnos[d.indice];
    if (!turno.pid) throw new Error('El turno actual no tiene participante.');
    if (turno.pid !== pid) throw new Error('El turno cambió en otra sesión. Revisa el participante actual.');
    if (d.ingresados.includes(pid) || d.omitidos.includes(pid)) throw new Error('Este participante ya tiene su turno registrado.');
    (accion === 'ingresar' ? d.ingresados : d.omitidos).push(pid);
    d.historial.push({ i: d.indice, pid, accion, en: ahora });
    d.indice = siguienteIndice(d.turnos, d.indice + 1);
    if (accion === 'ingresar') enEscena = pid;
  } else throw new Error('Acción de ingreso desconocida.');
  d.estado = d.indice >= d.turnos.length ? 'finalizado' : 'en-curso';
  d.revision = (actual.revision || 0) + 1;
  return { estado: d, enEscena };
}

/** 'ingresado' | 'omitido' | 'actual' | 'pendiente' | 'vacante' */
export function estadoTurno(d, i) {
  const t = d.turnos[i];
  if (!t.pid) return 'vacante';
  if (d.ingresados.includes(t.pid)) return 'ingresado';
  if (d.omitidos.includes(t.pid)) return 'omitido';
  return i === d.indice ? 'actual' : 'pendiente';
}

export function progresoIngreso(d) {
  const total = d.turnos.filter((t) => t.pid).length;
  const hechos = d.ingresados.length + d.omitidos.length;
  return { total, hechos, ingresados: d.ingresados.length, omitidos: d.omitidos.length,
    porcentaje: total ? Math.round((hechos / total) * 100) : 100 };
}

/** Una categoría está completa cuando terminaron sus turnos de los dos ciclos. */
export function categoriaCompleta(d, categoria) {
  return d.turnos.every((t, i) => t.categoria !== categoria || !t.pid || estadoTurno(d, i) === 'ingresado' || estadoTurno(d, i) === 'omitido');
}

/** Los turnos de una categoría en un ciclo concreto ya se registraron. */
export function categoriaCicloCompleta(d, categoria, ciclo) {
  return d.turnos.every((t, i) => t.categoria !== categoria || t.ciclo !== ciclo || !t.pid
    || estadoTurno(d, i) === 'ingresado' || estadoTurno(d, i) === 'omitido');
}

/**
 * Categoría y ciclo activos: los del participante que ingresó por última vez
 * o, antes del primer ingreso, los del turno actual. null si no hay ingreso.
 */
export function etapaActiva(d) {
  if (!d?.turnos?.length) return null;
  const ultimo = d.historial?.length ? d.turnos[d.historial[d.historial.length - 1].i] : null;
  const t = ultimo || d.turnos[Math.min(d.indice, d.turnos.length - 1)];
  return { categoria: t.categoria, ciclo: t.ciclo, finalizado: d.estado === 'finalizado' };
}

/** Próximos turnos con participante (para pantalla y panel). */
export function proximosTurnos(d, cantidad = 3) {
  const lista = [];
  for (let i = d.indice; i < d.turnos.length && lista.length < cantidad; i++) if (d.turnos[i].pid) lista.push({ ...d.turnos[i], i });
  return lista;
}
