// =============================================================
//  ceremonia.js — Guion compartido de la premiación
//  Lo usan el control remoto (ceremonia.html) y la pantalla
//  gigante (pantalla.html) para estar siempre sincronizados:
//  en Firestore solo se guarda el número de paso.
//
//  Documento config/ceremonia:
//   { activa, categoria, finalistas:[…ordenados por puesto], paso, iniciadaPor }
// =============================================================

/**
 * Secuencia de pasos para N finalistas (ej. N = 4):
 *  intro → nominado 1..4 → 4° lugar → 3° lugar → suspenso (duelo final) → GANADOR → podio
 */
export function construirPasos(n) {
  const pasos = [{ tipo: 'intro' }];
  for (let i = 0; i < n; i++) pasos.push({ tipo: 'nominado', i });
  for (let puesto = n; puesto >= 3; puesto--) pasos.push({ tipo: 'lugar', puesto });
  if (n >= 2) pasos.push({ tipo: 'suspenso' });
  pasos.push({ tipo: 'ganador' });
  pasos.push({ tipo: 'podio' });
  return pasos;
}

/** Texto para el botón del control remoto. */
export function textoPaso(p, n) {
  if (!p) return 'Fin';
  return {
    intro: '🎬 Presentar la categoría',
    nominado: `🃏 Mostrar nominado ${(p.i ?? 0) + 1} de ${n}`,
    lugar: `🎖 Revelar ${p.puesto}° lugar`,
    suspenso: '🥁 Suspenso: "Y el ganador es…"',
    ganador: '🏆 ¡REVELAR AL GANADOR!',
    podio: '🏅 Mostrar podio final',
  }[p.tipo];
}

/** Orden de presentación de nominados: alfabético (no delata posiciones). */
export const ordenNominados = (finalistas) => [...finalistas].sort((a, b) => a.nombre.localeCompare(b.nombre));

// Cada vista sale de la clasificación privada y contiene solo lo revelado hasta ese paso.
export function vistaCeremonia(finalistas, paso) {
  const orden = ordenNominados(finalistas);
  const etapa = construirPasos(orden.length)[paso];
  const tarjetas = orden.map(({ id, nombre, carrera, tieneFoto, fotoV, puesto, final, presentacion }, i) => {
    if (etapa.tipo === 'intro' || (etapa.tipo === 'nominado' && i > etapa.i)) return {};
    const visible = { id, nombre, carrera, tieneFoto, fotoV };
    if (etapa.tipo === 'ganador' || etapa.tipo === 'podio') return { ...visible, puesto, final, presentacion };
    if (etapa.tipo === 'lugar' && puesto >= etapa.puesto || etapa.tipo === 'suspenso' && puesto > 2) {
      return { ...visible, puesto, final };
    }
    return etapa.tipo === 'suspenso' ? { ...visible, finalista: true } : visible;
  });
  return { finalistas: tarjetas };
}
