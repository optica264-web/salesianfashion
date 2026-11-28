// =============================================================
//  formularios.js — Formularios oficiales de calificación (jurado)
//  Fuente: "CALIFICACIÓN DE JURADOS" — Salesian Fashion Week 2026.
//  Textos copiados del documento; no modificar sin el documento oficial.
//  Lógica pura (sin Firebase): la usan jurado.html, admin.html y las pruebas.
// =============================================================

export const ENCABEZADO = {
  universidad: 'UNIVERSIDAD SALESIANA DE BOLIVIA',
  evento: 'SALESIAN FASHION WEEK – SALESIAN DANCE NIGHT 2026',
  fecha: '28 de noviembre de 2026',
  instruccion: 'Asigne de 0 a 20 puntos por criterio según la evidencia observada. 0 = sin evidencia.',
  desempate: 'Desempate: el puesto será definido mediante deliberación y decisión del jurado calificador presente.',
};

/** Escala de cada criterio (0 = sin evidencia). */
export const NIVELES = [
  { id: 'excelente', nombre: 'Excelente', min: 18, max: 20 },
  { id: 'muyBueno', nombre: 'Muy bueno', min: 15, max: 17 },
  { id: 'bueno', nombre: 'Bueno', min: 11, max: 14 },
  { id: 'regular', nombre: 'Regular', min: 6, max: 10 },
  { id: 'deficiente', nombre: 'Deficiente', min: 1, max: 5 },
];
export const NOTA_MAX = 20;
export const TOTAL_MAX = 100;

/** Índice del nivel (0..4) de una nota, o -1 para 0 = sin evidencia. */
export const nivelDe = (n) => NIVELES.findIndex((v) => n >= v.min && n <= v.max);

const c = (id, nombre, ...descripciones) => ({ id, nombre, descripciones });

/** Formularios de categoría (evaluación individual del participante). */
export const FORMULARIOS = {
  sombrero: {
    numero: '01', titulo: 'DÍA DEL SOMBRERO - SOMBRERO CREATIVO', tiempoMax: 3,
    campo: { id: 'creacion', etiqueta: 'Nombre de la creación' },
    criterios: [
      c('originalidad', 'Originalidad del diseño', 'Concepto singular y soluciones visuales propias.', 'Diseño novedoso y coherente.',
        'Idea reconocible con aportes propios.', 'Diseño convencional con pocos aportes.', 'Propuesta poco original.'),
      c('construccion', 'Construcción y acabados', 'Estructura estable, uniones limpias y detalles precisos.', 'Construcción sólida con fallas menores.',
        'Estructura funcional y acabados aceptables.', 'Uniones débiles o acabados irregulares.', 'Construcción incompleta o frágil.'),
      c('transformacion', 'Transformación de materiales', 'Recursos transformados con ingenio y aprovechamiento responsable.',
        'Buena combinación y transformación.', 'Uso funcional de materiales.', 'Escasa transformación.', 'Materiales mal integrados.'),
      c('composicion', 'Composición artística', 'Formas, colores y mensaje plenamente integrados.', 'Composición armónica con leves fallas.',
        'Concepto identificable.', 'Composición poco coherente.', 'Concepto no reconocible.'),
      c('exhibicion', 'Exhibición del sombrero', 'Muestra detalles y ángulos con dominio y dentro del tiempo.',
        'Exhibición clara con fallas menores.', 'Exhibición suficiente.', 'Exhibición limitada.', 'No destaca la creación.'),
    ],
  },
  tribus: {
    numero: '02', titulo: 'TRIBUS URBANAS', tiempoMax: 3,
    campo: { id: 'tribu', etiqueta: 'Tribu representada' },
    criterios: [
      c('identidad', 'Identidad cultural', 'Rasgos distintivos precisos, sin caricaturas.', 'Identidad clara con leves omisiones.',
        'Tribu reconocible.', 'Identidad confusa.', 'Rasgos ajenos a la tribu.'),
      c('estetica', 'Estética y símbolos', 'Vestuario y símbolos plenamente representativos.', 'Estética coherente con leves diferencias.',
        'Estética parcialmente representativa.', 'Pocos rasgos distintivos.', 'Estética incongruente.'),
      c('actitud', 'Actitud y lenguaje corporal', 'Gestos y movimientos culturalmente coherentes.', 'Actitud convincente.',
        'Expresión reconocible.', 'Expresión poco relacionada.', 'Actitud ajena a la temática.'),
      c('contexto', 'Contexto musical y cultural', 'Recursos sonoros y visuales reflejan su contexto.', 'Recursos mayormente pertinentes.',
        'Relación cultural parcial.', 'Escasa relación cultural.', 'Recursos incongruentes.'),
      c('comunicacion', 'Comunicación en pasarela', 'Transmite identidad con claridad, creatividad, respeto y puntualidad.',
        'Mensaje claro con leves fallas.', 'Mensaje comprensible.', 'Mensaje poco claro.', 'No comunica la identidad.'),
    ],
  },
  cosplay: {
    numero: '03', titulo: 'COSPLAY', tiempoMax: 5,
    campo: { id: 'personaje', etiqueta: 'Personaje y obra' },
    nota: 'Referencia visual; no valorar constitución física. Utilería segura. Fuente: Cortina Otaku, §§ 3.6 y 4.2–4.6 (adaptado).',
    criterios: [
      c('fidelidad', 'Fidelidad visual', 'Coincidencia precisa de silueta, colores, accesorios y caracterización con referencia.',
        'Leves diferencias no esenciales.', 'Personaje reconocible con omisiones importantes.', 'Numerosas diferencias.', 'Escasa correspondencia.'),
      c('confeccion', 'Confección y dificultad', 'Acabados precisos, estructura funcional y soluciones técnicas justificadas.',
        'Buena ejecución con fallas menores.', 'Construcción funcional con errores visibles.', 'Construcción frágil o poco resuelta.',
        'Traje incompleto o deficiente.'),
      c('interpretacion', 'Interpretación fiel', 'Mantiene personalidad, gestos y voz cuando corresponde, sin rupturas.',
        'Interpretación fiel con leves rupturas.', 'Interpretación reconocible pero irregular.', 'Actuación superficial.', 'No sostiene el personaje.'),
      c('narrativa', 'Narrativa y dirección escénica', 'Secuencia clara, ritmo, clímax y cierre; secundarios apoyan al protagonista.',
        'Secuencia coherente con leves fallas.', 'Historia comprensible, ritmo irregular.', 'Escena fragmentada.', 'Sin narrativa coherente.'),
      c('ejecucion', 'Ejecución técnica y dominio', 'Utilería segura, audio sincronizado, transiciones fluidas y tiempo respetado.',
        'Ejecución sólida con fallas menores.', 'Recursos funcionales con errores visibles.', 'Descoordinación reiterada.', 'Ejecución deficiente.'),
    ],
  },
};

/** Barra: tres momentos, uno por categoría. Solo cambia "Creatividad temática". */
const creatividadBarra = {
  1: 'Animación inspirada en diseños, formas y colores del sombrero.',
  2: 'Cánticos, estética y movimientos relacionados con la tribu, sin estereotipos ofensivos.',
  3: 'Animación vinculada al personaje o universo narrativo, sin interrumpir la actuación.',
};
const barra = (momento, numero, titulo, categoria) => ({
  numero, titulo, momento, categoria,
  instruccion: 'Evaluar durante esta categoría. La nota de barra será el promedio de los tres momentos (sobre 100).',
  campo: { id: 'sector', etiqueta: 'Sector' },
  criterios: [
    c('participacion', 'Participación colectiva', 'Animación sostenida e inclusiva.', 'Mayoría participa.',
      'Participación intermitente.', 'Pocos participan.', 'Animación mínima.'),
    c('creatividad', 'Creatividad temática', creatividadBarra[momento], 'Propuesta pertinente y variada.',
      'Algunos recursos pertinentes.', 'Escasa adaptación temática.', 'Animación ajena a la categoría.'),
    c('coordinacion', 'Coordinación', 'Cánticos y movimientos sincronizados sin interferir.', 'Buena coordinación.',
      'Coordinación irregular.', 'Desorganización frecuente.', 'Sin coordinación.'),
    c('espiritu', 'Espíritu salesiano', 'Respeto, alegría y apoyo fraterno a todas las carreras.', 'Convivencia respetuosa.',
      'Respeto generalmente observable.', 'Actitudes poco fraternas.', 'Conductas ofensivas.'),
    c('ambiental', 'Responsabilidad ambiental', 'No genera basura; usa recursos reutilizables y mantiene limpio el sector.',
      'Minimiza residuos y conserva orden.', 'Recoge los residuos generados.', 'Limpieza parcial.', 'Contamina o deja residuos.'),
  ],
});
export const BARRA = {
  1: barra(1, '04', 'BARRA · MOMENTO 1: SOMBRERO', 'sombrero'),
  2: barra(2, '05', 'BARRA · MOMENTO 2: TRIBUS URBANAS', 'tribus'),
  3: barra(3, '06', 'BARRA · MOMENTO 3: COSPLAY', 'cosplay'),
};
export const momentoDeCategoria = (cat) => ({ sombrero: 1, tribus: 2, cosplay: 3 }[cat] ?? null);
export const CONSOLIDACION_BARRA = 'Propuesta de consolidación: promedio de los tres momentos con igual peso. Para cada participante, '
  + 'nota final = 75 % de la categoría + 25 % del promedio de barra, sujeto a ratificación de la organización.';

// ---------------- Cálculos ----------------
const notaValida = (n) => Number.isInteger(n) && n >= 0 && n <= NOTA_MAX;

/** Suma de los cinco criterios; null si falta alguno o alguno es inválido. */
export function totalDe(formulario, criterios) {
  if (!criterios || typeof criterios !== 'object') return null;
  const ids = formulario.criterios.map((k) => k.id);
  if (Object.keys(criterios).length !== ids.length || !ids.every((id) => notaValida(criterios[id]))) return null;
  return ids.reduce((s, id) => s + criterios[id], 0);
}

/** Calificación de participante con el formulario oficial (las de formato anterior se ignoran). */
export function calificacionValida(cal) {
  const f = FORMULARIOS[cal?.formulario];
  return !!f && cal.formulario === cal.categoria && totalDe(f, cal.criterios) === cal.total;
}

/**
 * Ranking de Barra (premio aparte, NO se suma a los participantes): ordena las carreras por su
 * promedio de los 3 momentos. Un empate exacto comparte puesto (el sistema no desempata).
 * carreras: [{ id, carrera }] → [{ carreraId, carrera, promedio, momentos, completa, puesto, empate }]
 */
export function rankingBarra(carreras, evaluaciones) {
  const filas = carreras.map((c) => ({ carreraId: c.id, carrera: c.carrera, ...promedioBarra(evaluaciones, c.id) }));
  const igual = (a, b) => Math.abs(a.promedio - b.promedio) <= 1e-9;
  filas.sort((a, b) => (igual(a, b) ? a.carrera.localeCompare(b.carrera) : b.promedio - a.promedio));
  filas.forEach((f, i) => {
    f.puesto = f.promedio > 0 ? (i && igual(f, filas[i - 1]) ? filas[i - 1].puesto : i + 1) : null;
    f.empate = f.puesto !== null && ((i > 0 && igual(f, filas[i - 1])) || (i + 1 < filas.length && igual(f, filas[i + 1])));
  });
  return filas;
}

/**
 * Promedio de Barra de una carrera: cada momento es el promedio de los jurados que lo evaluaron;
 * la nota de barra es (M1 + M2 + M3) / 3 como indica el documento. Un momento sin evaluar cuenta 0
 * y se informa en `completa`.
 */
export function promedioBarra(evaluaciones, carreraId) {
  const momentos = {};
  for (const m of [1, 2, 3]) {
    const lista = evaluaciones.filter((e) => e.carreraId === carreraId && e.momento === m
      && totalDe(BARRA[m], e.criterios) === e.total);
    momentos[m] = { promedio: lista.length ? lista.reduce((s, e) => s + e.total, 0) / lista.length : 0, jurados: lista.length };
  }
  const promedio = (momentos[1].promedio + momentos[2].promedio + momentos[3].promedio) / 3;
  return { momentos, promedio, completa: [1, 2, 3].every((m) => momentos[m].jurados > 0) };
}
