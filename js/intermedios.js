// =============================================================
//  intermedios.js — Pausas del evento con música
//   · Votación del público con tiempo: config/votacion { abierta, duracionSeg }
//     (al vencer, admin.html la cierra; el proyector muestra la cuenta regresiva).
//   · Momento de Barra del jurado: config/evento.intermedio { tipo: 'barra', momento,
//     categoria, inicio, duracionSeg } (al vencer, admin.html lo termina).
//   · Suspenso final: config/evento.suspensoSeg al revelar a los ganadores.
//  La música (assets/audio/intermedio.mp3 y suspenso.mp3) es parte del sitio:
//  solo la descarga el proyector y no genera lecturas de Firestore.
// =============================================================

export const DURACIONES_INTERMEDIO = [60, 120, 180, 240, 300]; // segundos
export const DURACION_DEFAULT = 180;
export const SUSPENSO_SEG = 15;

/** Momento (ms) en que termina un intermedio; null si no tiene tiempo. inicio: Timestamp de Firestore. */
export function finIntermedio(inicio, duracionSeg) {
  const t = inicio?.toMillis?.();
  return Number.isFinite(t) && Number(duracionSeg) > 0 ? t + Number(duracionSeg) * 1000 : null;
}
export const restanteSeg = (fin, ahora) => (fin === null ? null : Math.max(0, Math.ceil((fin - ahora) / 1000)));
export const fmtCuenta = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Momento de Barra en curso (o null). */
export const barraActiva = (ev) => (ev?.intermedio?.tipo === 'barra' ? ev.intermedio : null);

/** La votación abierta ya cumplió su tiempo (solo si se abrió con duración). */
export function votacionVencida(votacion, ahora) {
  const fin = finIntermedio(votacion?.abierta, votacion?.duracionSeg);
  return !!votacion?.categoria && fin !== null && ahora >= fin;
}

/** El momento de Barra ya cumplió su tiempo. */
export function barraVencida(ev, ahora) {
  const b = barraActiva(ev);
  const fin = b ? finIntermedio(b.inicio, b.duracionSeg) : null;
  return fin !== null && ahora >= fin;
}
