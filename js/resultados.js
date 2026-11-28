import { collection, doc, getDocsFromServer, getCountFromServer, query, where, runTransaction, serverTimestamp }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { calcularRanking, PESO_JURADO_DEFAULT, PESO_BARRA_DEFAULT } from './ui.js';
import { rankingBarra } from './formularios.js';

/** Ponderaciones vigentes del evento (las mismas que usa el panel y el cierre oficial). */
export function opcionesResultado(ev = {}) {
  return {
    pesoJurado: ev.pesoJurado ?? PESO_JURADO_DEFAULT,
    pesoBarra: ev.pesoBarra ?? PESO_BARRA_DEFAULT,
    barraAplicada: ev.barraAplicada === true,
    modoVoto: ev.modoVoto === 'ciclo' ? 'ciclo' : 'final',
  };
}

export function refResultados(db) {
  return doc(db, 'config', 'resultadosOficiales');
}

export async function cerrarResultados(db) {
  const refEvento = doc(db, 'config', 'evento');
  const refVoto = doc(db, 'config', 'votacion');
  const ref = refResultados(db);
  const estado = await runTransaction(db, async (tx) => {
    const [ev, voto, oficial] = await Promise.all([tx.get(refEvento), tx.get(refVoto), tx.get(ref)]);
    if (oficial.exists()) return null;
    if (!ev.data()?.juradoBloqueado || voto.data()?.categoria) {
      throw new Error('Cierra la votación y bloquea al jurado antes del cierre oficial.');
    }
    if (!ev.data().resultadosCerrados) {
      tx.update(refEvento, { resultadosCerrados: true, padronFijado: true });
    }
    return ev.data();
  });
  if (!estado) return;

  // El sello es irrevocable. Tras confirmarlo, las lecturas del servidor comparten fuentes inmutables.
  const [inscripciones, participantes, calificaciones, votos, barra] = await Promise.all(
    ['inscripciones', 'participantes', 'calificaciones', 'votosCategoria', 'evaluacionesBarra'].map(async (nombre) =>
      (await getDocsFromServer(collection(db, nombre))).docs.map((d) => ({ ...d.data(), id: d.id }))),
  );
  const opciones = opcionesResultado(estado);
  const ranking = calcularRanking(inscripciones, participantes, calificaciones, votos, { ...opciones, barra });
  const porCategoria = Object.fromEntries(Object.entries(ranking).map(([cat, filas]) => [cat,
    filas.map(({ id, nombre, carrera, carreraId, categoria, slot, presentacion, final, puesto, empate, votos, juradoProm,
      nJurado, publicoProm, aporteJurado, aportePublico, notaCategoria, barraProm, tieneFoto, fotoV }) => ({
      id, nombre, carrera, carreraId, categoria, slot, presentacion: presentacion || '', final, puesto, empate,
      votos, juradoProm, nJurado, publicoProm, aporteJurado, aportePublico, notaCategoria, barraProm,
      tieneFoto: !!tieneFoto, fotoV: Number(fotoV) || 0,
    })),
  ]));
  // El podio incluye el desglose (jurado + público [+ barra]) para mostrarlo en pantalla.
  const podio = Object.fromEntries(Object.entries(porCategoria).map(([cat, filas]) => [cat,
    filas.filter((r) => r.puesto && r.puesto <= 3)
      .map(({ id, nombre, carrera, final, puesto, empate, tieneFoto, fotoV, aporteJurado, aportePublico, barraProm }) =>
        ({ id, nombre, carrera, final, puesto, empate, tieneFoto, fotoV, aporteJurado, aportePublico, barraProm })),
  ]));
  // Premio a la mejor Barra: aparte, NO se suma a la nota de los participantes.
  const barraRanking = rankingBarra(inscripciones.filter((i) => i.estado === 'confirmado').map((i) => ({ id: i.id, carrera: i.carrera })), barra)
    .map(({ carreraId, carrera, promedio, puesto, empate, completa, momentos }) => ({ carreraId, carrera, promedio, puesto, empate, completa,
      m1: momentos[1].promedio, m2: momentos[2].promedio, m3: momentos[3].promedio }));
  podio.barra = barraRanking.filter((r) => r.puesto && r.puesto <= 3).map(({ carreraId, carrera, promedio, puesto, empate }) =>
    ({ id: carreraId, nombre: carrera, carrera, final: promedio, puesto, empate, tieneFoto: false, fotoV: 0 }));
  await runTransaction(db, async (tx) => {
    if (!(await tx.get(ref)).exists()) tx.set(ref, { porCategoria, podio, barra: barraRanking, ...opciones, creado: serverTimestamp() });
  });
}


// Lo publica un único lugar: admin.html (siempre tiene sesión de admin). La pantalla del
// proyector solo lee config/conteoVotos. Cada ronda publica únicamente un total por
// categoría y las escrituras concurrentes no lo reducen.
export const INTERVALO_CONTEO = 15000; // ms entre publicaciones del contador (antes 5000)
export function publicarConteoVotos(db, votacion, alContar = () => {}) {
  const voto = doc(db, 'config', 'votacion');
  const conteo = doc(db, 'config', 'conteoVotos');
  let ocupado = false, firma = '';
  async function sincronizar() {
    const { categoria, ronda } = votacion();
    if (!categoria || !ronda || ocupado || navigator.onLine === false) return;
    ocupado = true;
    try {
      // Votos emitidos en la ronda abierta (cada ronda tiene un ID único, así no se mezclan ámbitos ni categorías).
      const q = query(collection(db, 'votosCategoria'), where('ronda', '==', ronda));
      const total = (await getCountFromServer(q)).data().count;
      if (votacion().ronda !== ronda) return;
      alContar({ categoria, ronda, total });
      const nueva = JSON.stringify([ronda, total]);
      if (nueva === firma) return;
      await runTransaction(db, async (tx) => {
        const [actual, anterior] = await Promise.all([tx.get(voto), tx.get(conteo)]);
        if (actual.data()?.ronda !== ronda) return;
        const previo = anterior.data();
        if (previo?.ronda === ronda && previo.total >= total) return;
        tx.set(conteo, { categoria, ronda, total });
      });
      firma = nueva;
    } catch (e) {
      console.warn('Conteo público; se reintentará al reconectar:', e.code || e.message);
    } finally { ocupado = false; }
  }
  setInterval(sincronizar, INTERVALO_CONTEO);
  addEventListener('online', sincronizar);
  sincronizar();
}
