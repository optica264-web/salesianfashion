import { collection, doc, getDocsFromServer, getCountFromServer, query, where, runTransaction, serverTimestamp }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { calcularRanking } from './ui.js';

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
  const [inscripciones, participantes, calificaciones, votos] = await Promise.all(
    ['inscripciones', 'participantes', 'calificaciones', 'votosCategoria'].map(async (nombre) =>
      (await getDocsFromServer(collection(db, nombre))).docs.map((d) => ({ ...d.data(), id: d.id }))),
  );
  const pesoJurado = estado.pesoJurado ?? 0.7;
  const ranking = calcularRanking(inscripciones, participantes, calificaciones, votos, pesoJurado);
  const porCategoria = Object.fromEntries(Object.entries(ranking).map(([cat, filas]) => [cat,
    filas.map(({ id, nombre, carrera, carreraId, categoria, slot, presentacion, final, puesto, empate,
      votos, juradoProm, nJurado, publicoProm, tieneFoto, fotoV }) => ({
      id, nombre, carrera, carreraId, categoria, slot, presentacion: presentacion || '', final, puesto, empate,
      votos, juradoProm, nJurado, publicoProm, tieneFoto: !!tieneFoto, fotoV: Number(fotoV) || 0,
    })),
  ]));
  const podio = Object.fromEntries(Object.entries(porCategoria).map(([cat, filas]) => [cat,
    filas.filter((r) => r.puesto && r.puesto <= 3)
      .map(({ id, nombre, carrera, final, puesto, empate, tieneFoto, fotoV }) =>
        ({ id, nombre, carrera, final, puesto, empate, tieneFoto, fotoV })),
  ]));
  await runTransaction(db, async (tx) => {
    if (!(await tx.get(ref)).exists()) tx.set(ref, { porCategoria, podio, pesoJurado, creado: serverTimestamp() });
  });
}


// Cualquier pantalla autenticada como admin puede mantener el agregado. Cada ronda
// publica únicamente un total por categoría y las escrituras concurrentes no lo reducen.
export function publicarConteoVotos(db, votacion, alContar = () => {}) {
  const voto = doc(db, 'config', 'votacion');
  const conteo = doc(db, 'config', 'conteoVotos');
  let ocupado = false, firma = '';
  async function sincronizar() {
    const { categoria, ronda } = votacion();
    if (!categoria || !ronda || ocupado || navigator.onLine === false) return;
    ocupado = true;
    try {
      const q = query(collection(db, 'votosCategoria'), where('categoria', '==', categoria));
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
  setInterval(sincronizar, 5000);
  addEventListener('online', sincronizar);
  sincronizar();
}
