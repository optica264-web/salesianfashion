// =============================================================
//  sonido.js — Efectos de sonido de la ceremonia (Web Audio API)
//  Todo se sintetiza en el navegador: no hace falta ningún archivo.
//
//  🎵 Música propia (opcional): coloca archivos MP3 con derechos de uso en
//     assets/audio/suspenso.mp3  → suena durante "Y el ganador es…"
//     assets/audio/ganador.mp3   → suena al revelar al ganador
//  Si existen, se usan en lugar de los sonidos sintetizados.
//
//  Los navegadores exigen un clic antes de reproducir audio:
//  en pantalla.html toca "🔊 Activar sonido" una vez.
// =============================================================

let ctx = null, master = null, salida = null, bufRuido = null, limite = 0;
const pistas = {};
let buscandoEfectos = false;

export const audioActivo = () => ctx?.state === 'running' && performance.now() < limite;

export function conectarAudio(el) {
  ctx.createMediaElementSource(el).connect(salida);
}

export async function activarAudio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    salida = ctx.createGain();
    salida.gain.value = 0;
    salida.connect(ctx.destination);
  }
  await ctx.resume();
}

export function habilitarSalida(hasta, cargarEfectos = true) {
  limite = hasta;
  if (!master) {
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(salida);
  }
  const t = ctx.currentTime;
  salida.gain.cancelScheduledValues(t);
  salida.gain.setValueAtTime(hasta > performance.now() ? 1 : 0, t);
  if (Number.isFinite(hasta) && hasta > performance.now()) {
    salida.gain.setValueAtTime(0, t + (hasta - performance.now()) / 1000);
  }
  if (cargarEfectos && !buscandoEfectos) {
    buscandoEfectos = true;
    for (const n of ['suspenso', 'ganador', 'intermedio']) {
      const url = `assets/audio/${n}.mp3`;
      fetch(url, { method: 'HEAD' }).then((r) => {
        if (!r.ok || !r.headers.get('Content-Type')?.startsWith('audio/')) return;
        const a = new Audio(url);
        a.preload = 'auto';
        conectarAudio(a);
        pistas[n] = a;
      }).catch(() => {});
    }
  }
}

export function silenciarSalida() {
  limite = 0;
  if (!ctx) return;
  salida.gain.cancelScheduledValues(ctx.currentTime);
  salida.gain.setValueAtTime(0, ctx.currentTime);
  master?.disconnect();
  master = null;
  Object.values(pistas).forEach((a) => a.pause());
}

function ruido() {
  if (bufRuido) return bufRuido;
  bufRuido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = bufRuido.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return bufRuido;
}

function reproducirPista(nombre, { loop = false } = {}) {
  const a = pistas[nombre];
  if (!a) return null;
  a.loop = loop; a.currentTime = 0; a.volume = 1;
  clearTimeout(a.fundido);
  a.play().catch(() => {});
  return () => { // detener con fundido
    const paso = () => { a.volume = Math.max(0, a.volume - 0.08); if (a.volume > 0 && audioActivo()) a.fundido = setTimeout(paso, 50); else a.pause(); };
    paso();
  };
}

/**
 * Música de intermedio (assets/audio/intermedio.mp3) en bucle mientras dure la pausa.
 * Sale por la misma salida autorizada del proyector; si el archivo no existe, no suena nada.
 */
let pararIntermedio = null;
export function musicaIntermedio(encender) {
  if (pararIntermedio && pistas.intermedio?.paused) pararIntermedio = null; // se silenció la salida
  if (encender && audioActivo()) {
    if (!pararIntermedio) pararIntermedio = reproducirPista('intermedio', { loop: true });
  } else if (pararIntermedio) { pararIntermedio(); pararIntermedio = null; }
}
export const hayMusica = (n) => !!pistas[n];

/** Golpe de redoblante (ruido filtrado) */
function golpe(t, vol, dur = 0.07, f = 1800) {
  const s = ctx.createBufferSource(); s.buffer = ruido();
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 0.7;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(bp).connect(g).connect(master);
  s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02);
}

/** Bombo grave */
function bombo(t, vol = 0.9) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.45);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
  o.connect(g).connect(master); o.start(t); o.stop(t + 0.65);
}

/** Redoble de tambor con crescendo + zumbido de tensión. Devuelve una función para detenerlo. */
export function redoble() {
  if (!audioActivo()) return () => {};
  const pararPista = reproducirPista('suspenso', { loop: true });
  if (pararPista) return pararPista;

  let activo = true;
  const t0 = ctx.currentTime; let t = t0 + 0.05;
  const programar = () => {
    if (!activo || !audioActivo()) return;
    const hasta = ctx.currentTime + 0.5;
    while (t < hasta) {
      const k = Math.min(1, (t - t0) / 9);
      golpe(t, 0.1 + 0.4 * k, 0.06, 1400 + Math.random() * 700);
      t += 0.08 - 0.04 * k + Math.random() * 0.006;
    }
    setTimeout(programar, 200);
  };
  programar();
  // zumbido grave que crece
  const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = 'sawtooth'; o.frequency.value = 55;
  lp.type = 'lowpass'; lp.frequency.value = 160;
  g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(0.14, ctx.currentTime + 6);
  o.connect(lp).connect(g).connect(master); o.start();
  return () => {
    activo = false;
    g.gain.cancelScheduledValues(ctx.currentTime);
    g.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    o.stop(ctx.currentTime + 0.5);
  };
}

/** Platillo + bombo (el "¡PUM!") */
export function platillo(vol = 0.55) {
  if (!audioActivo()) return;
  const t = ctx.currentTime;
  const s = ctx.createBufferSource(); s.buffer = ruido();
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4500;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 2.4);
  s.connect(hp).connect(g).connect(master); s.start(t); s.stop(t + 2.5);
  bombo(t);
}

/** Barrido de aire al voltear una tarjeta */
export function whoosh() {
  if (!audioActivo()) return;
  const t = ctx.currentTime;
  const s = ctx.createBufferSource(); s.buffer = ruido();
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
  bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(3200, t + 0.55);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.25); g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
  s.connect(bp).connect(g).connect(master); s.start(t); s.stop(t + 0.75);
}

/** Campanita brillante (revelar un lugar) */
export function campana() {
  if (!audioActivo()) return;
  const t = ctx.currentTime;
  [1046.5, 1568, 2093].forEach((f, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t + i * 0.06); g.gain.exponentialRampToValueAtTime(0.18, t + i * 0.06 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.06 + 1.4);
    o.connect(g).connect(master); o.start(t + i * 0.06); o.stop(t + i * 0.06 + 1.5);
  });
}

/** Nota de "metales" sintetizada */
function metal(f, t, dur, vol = 0.16) {
  const g = ctx.createGain(), lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.Q.value = 2;
  lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(3200, t + 0.08); lp.frequency.linearRampToValueAtTime(1800, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.04);
  g.gain.setValueAtTime(vol * 0.85, t + dur - 0.08); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.25);
  lp.connect(g).connect(master);
  [-6, 6].forEach((det) => {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
    o.connect(lp); o.start(t); o.stop(t + dur + 0.3);
  });
}

/** Fanfarria triunfal (o assets/audio/ganador.mp3 si existe) */
export function fanfarria() {
  if (!audioActivo()) return;
  if (reproducirPista('ganador')) return;
  const t = ctx.currentTime + 0.05;
  // G G G | C (sostenido) | E-G-C acorde final
  [[392, 0, 0.16], [392, 0.2, 0.12], [392, 0.36, 0.12], [523.25, 0.52, 0.75], [466.16, 1.32, 0.16], [523.25, 1.52, 0.16]]
    .forEach(([f, d, du]) => metal(f, t + d, du));
  [523.25, 659.25, 783.99, 1046.5].forEach((f) => metal(f, t + 1.75, 2.6, 0.11));
  [0, 0.52, 1.75].forEach((d) => bombo(t + d, 0.7));
}

/** Estallido grave de fuego artificial */
export function estallido() {
  if (!audioActivo()) return;
  const t = ctx.currentTime;
  bombo(t, 0.5);
  golpe(t, 0.25, 0.5, 600);
}