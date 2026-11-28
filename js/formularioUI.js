// =============================================================
//  formularioUI.js — Dibuja un formulario oficial (01–06) para el jurado
//  Cada criterio empieza SIN nota: hay que asignarla expresamente
//  (evita guardar ceros por descuido). 0 = sin evidencia.
// =============================================================
import { esc } from './ui.js';
import { ENCABEZADO, NIVELES, NOTA_MAX, TOTAL_MAX, nivelDe } from './formularios.js';

/**
 * def: formulario de js/formularios.js. opciones:
 *  datos: [[etiqueta, valor]] (Fecha, Jurado, Carrera, Participante…)
 *  valores: { criterio: nota }, campo: texto del campo propio, observaciones,
 *  deshabilitado: bool, onCambio: (total|null) => void
 * Devuelve { leer() } → { criterios, total, campo, observaciones, faltan: [nombres] }.
 */
export function montarFormulario(cont, def, opciones = {}) {
  const { datos = [], valores = {}, campo = '', observaciones = '', deshabilitado = false, onCambio = () => {}, idForm = 'f' } = opciones;
  const notas = Object.fromEntries(def.criterios.map((k) => [k.id, Number.isInteger(valores[k.id]) ? valores[k.id] : null]));
  const dis = deshabilitado ? 'disabled' : '';
  cont.innerHTML = `
    <div class="form-oficial-cab">${esc(ENCABEZADO.universidad)}<br>${esc(ENCABEZADO.evento)}
      <b>FORMULARIO ${esc(def.numero)} | ${esc(def.titulo)}</b></div>
    <div class="form-datos mt-4">
      ${[['Fecha', ENCABEZADO.fecha], ...datos].map(([e, v]) => `<p><span>${esc(e)}:</span> ${esc(v || '—')}</p>`).join('')}
      ${def.tiempoMax ? `<p><span>Tiempo máximo:</span> ${def.tiempoMax} minutos.</p>` : ''}
    </div>
    <div class="mt-4"><label class="label" for="${idForm}_campo">${esc(def.campo.etiqueta)}</label>
      <input id="${idForm}_campo" class="input" maxlength="${def.campo.id === 'sector' ? 80 : 120}" value="${esc(campo)}" ${dis}></div>
    ${def.instruccion ? `<p class="text-xs text-white/60 mt-4">${esc(def.instruccion)}</p>` : ''}
    <p class="text-xs text-white/60 mt-2">${esc(ENCABEZADO.instruccion)}</p>
    <div class="space-y-4 mt-4">${def.criterios.map((k) => `
      <div class="criterio" data-crit="${k.id}">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0"><p class="font-semibold">${esc(k.nombre)}</p>
            <p class="text-[11px] text-white/45" data-nivel-txt></p></div>
          <p class="criterio-nota"><span data-nota>—</span><span class="text-white/40 text-sm"> /${NOTA_MAX}</span></p>
        </div>
        <div class="criterio-pasos">
          <button type="button" data-paso="-1" aria-label="Restar un punto" ${dis}>−</button>
          <input type="range" min="0" max="${NOTA_MAX}" step="1" class="rango" aria-label="${esc(k.nombre)}" ${dis}>
          <button type="button" data-paso="1" aria-label="Sumar un punto" ${dis}>+</button>
        </div>
        <div class="niveles">${NIVELES.map((v, i) => `
          <button type="button" class="nivel" data-i="${i}" ${dis}><b>${esc(v.nombre)} ${v.min}–${v.max}</b><span>${esc(k.descripciones[i])}</span></button>`).join('')}
        </div>
        <button type="button" class="nivel-cero" data-cero ${dis}>0 = sin evidencia</button>
      </div>`).join('')}
    </div>
    <div class="linea-oro opacity-50 my-5"></div>
    <div class="flex items-center justify-between gap-3">
      <p class="text-white/60 text-sm">TOTAL SOBRE ${TOTAL_MAX}</p>
      <p class="total-oficial"><span data-total>—</span><span class="text-white/40 text-lg"> /${TOTAL_MAX}</span></p>
    </div>
    <div class="mt-4"><label class="label" for="${idForm}_obs">Observaciones</label>
      <textarea id="${idForm}_obs" class="input" maxlength="1000" ${dis}>${esc(observaciones)}</textarea></div>
    ${def.nota ? `<p class="text-xs text-amber-300 mt-3">${esc(def.nota)}</p>` : ''}
    <p class="text-[11px] text-white/45 mt-3">${esc(ENCABEZADO.desempate)}</p>`;

  const total = () => (Object.values(notas).every((n) => n !== null) ? Object.values(notas).reduce((a, b) => a + b, 0) : null);
  function pintar(id) {
    const caja = cont.querySelector(`[data-crit="${id}"]`), n = notas[id];
    const rango = caja.querySelector('input[type=range]');
    rango.value = n ?? 10;
    rango.style.setProperty('--p', `${((n ?? 0) / NOTA_MAX) * 100}%`);
    rango.style.opacity = n === null ? '.45' : '1';
    caja.querySelector('[data-nota]').textContent = n ?? '—';
    caja.classList.toggle('sin-nota', n === null);
    const nivel = n === null ? null : nivelDe(n);
    caja.querySelectorAll('.nivel').forEach((b) => b.classList.toggle('activo', Number(b.dataset.i) === nivel));
    caja.querySelector('[data-cero]').classList.toggle('activo', n === 0);
    caja.querySelector('[data-nivel-txt]').textContent = n === null ? 'Sin calificar' : n === 0 ? 'Sin evidencia' : NIVELES[nivel].nombre;
  }
  function poner(id, n) {
    notas[id] = Math.max(0, Math.min(NOTA_MAX, n));
    pintar(id);
    const t = total();
    cont.querySelector('[data-total]').textContent = t ?? '—';
    onCambio(t);
  }
  for (const k of def.criterios) {
    const caja = cont.querySelector(`[data-crit="${k.id}"]`);
    caja.querySelector('input[type=range]').addEventListener('input', (e) => poner(k.id, Number(e.target.value)));
    caja.querySelectorAll('[data-paso]').forEach((b) => (b.onclick = () => poner(k.id, (notas[k.id] ?? 10) + Number(b.dataset.paso))));
    // Tocar un nivel asigna su nota máxima; el ajuste fino se hace con − / + o el deslizador.
    caja.querySelectorAll('.nivel').forEach((b) => (b.onclick = () => poner(k.id, NIVELES[Number(b.dataset.i)].max)));
    caja.querySelector('[data-cero]').onclick = () => poner(k.id, 0);
    pintar(k.id);
  }
  cont.querySelector('[data-total]').textContent = total() ?? '—';

  return {
    leer: () => ({
      criterios: { ...notas }, total: total(),
      campo: cont.querySelector(`#${idForm}_campo`).value.trim(),
      observaciones: cont.querySelector(`#${idForm}_obs`).value.trim(),
      faltan: def.criterios.filter((k) => notas[k.id] === null).map((k) => k.nombre),
    }),
  };
}
