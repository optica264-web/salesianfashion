# Fase 3 — Integridad de votaciones, calificaciones y resultados

## 1. Resumen de cambios

El cupo y la identidad del participante se gestionan por separado. El padrón se fija al comenzar la presentación evaluada o al abrir la primera votación. El cierre oficial sella las fuentes y genera una única instantánea privada para administración, CSV, ceremonia y podio.

## 2. Archivos modificados

- `firestore.rules` — Titularidad de cupos, elegibilidad, fases, inmutabilidad y privacidad.
- `panel.html`, `admin.html`, `votar.html`, `ceremonia.html`, `pantalla.html` — Identidad, control operativo, voto, premiación y agregados.
- `js/ui.js`, `js/core.js`, `js/pasarela.js`, `js/resultados.js` — Elegibilidad y ranking centralizados, apertura por ronda, cierre y contador.

## 3. Hallazgos corregidos

| Hallazgo | Cambio |
|---|---|
| F01 | Las altas y reemplazos explícitos reciben identificador nuevo. Una corrección conserva el ID. Los cupos retirados pierden elegibilidad sin borrar sus votos, notas ni medios. Las reglas impiden reactivar identidades retiradas o alterar el padrón fijado. |
| Ranking | Solo cuentan los cupos activos de inscripciones confirmadas. Se mantienen el peso configurable, 70/30 por defecto, la normalización del voto por categoría y el número de votos como desempate secundario histórico. Una fuente sin datos aporta cero. Una puntuación cero se exporta sin puesto. Un empate exacto tras el criterio secundario comparte puesto y se identifica en CSV y podio. |
| S06, F05, F08 | Un documento por UID y categoría. Los cambios requieren ronda vigente. La transacción comprueba el voto visto y rechaza modificaciones concurrentes de otra pestaña. Los listeners se reinician con el UID y sustituyen la copia local por el estado confirmado de Firestore. Se retiró el botón de borrado y las reglas impiden borrar votos o notas desde el cliente, incluso como admin. |
| S07 | El cierre exige voto cerrado y jurado bloqueado. El peso y las fuentes quedan congelados. Las lecturas del servidor se hacen después del sello y la instantánea se guarda una sola vez. El podio debe coincidir con ella y la ceremonia toma sus finalistas de esa misma instantánea. Se conserva el control por pasos y la lectura pública de la vista activa. |
| F06 | Administración o una pantalla con sesión de admin puede republicar el total agregado. Se reintenta periódicamente y al recuperar conexión. Una escritura de otra ronda o un total menor de la misma ronda se rechazan. Se retiraron el enlace roto de prueba de carga y las utilidades sin consumidores del ranking antiguo. |

## 4. Hallazgos pendientes

- La autenticación anónima distingue UID, no personas. Otro navegador, perfil o reinicio de la identidad puede obtener otro UID.
- Un participante heredado que ya recibió resultados de otra persona no se puede identificar automáticamente. Es necesaria la revisión del historial antes de fijar el padrón. Los votos históricos de un ID retirado quedan excluidos del ranking. El contador público representa papeletas recibidas, incluidas las históricas si ya existían.
- Se requiere al menos una sesión admin activa para actualizar el contador público. Si se desconectan todas, se conserva el último total de la ronda hasta que vuelva una sesión. La instantánea la calcula un navegador administrativo autorizado en el que se confía.
- La ceremonia individual se bloquea cuando la selección incluye un empate. El podio general presenta los puestos compartidos entre los tres primeros sin asignar un ganador único. El flujo no incorpora un desempate nuevo.

## 5. Pruebas ejecutadas y resultados

- **107 comprobaciones aprobadas** en Firestore y Authentication Emulator con datos sintéticos. La matriz adapta los casos de la fase anterior a los nuevos controles e incluye alta de seis participantes y fotos, compatibilidad heredada, cambio de candidato y UID, aislamiento de rondas, cierre, contador, privacidad y control de ceremonia.
- **Node.js** comprobó elegibilidad, exclusión de votos y notas de un ID retirado, puntuaciones sin una o ambas fuentes, ponderación, empate, desempate y contenido de las vistas de ceremonia. También se verificaron los scripts HTML y módulos JavaScript y la lista de Hosting.
- El ensayo completo de interfaz, audio, desconexión y proyección en dispositivos queda pendiente para el 28 de noviembre de 2026. Las comprobaciones del contador verificaron sus reglas; no reprodujeron una desconexión real del navegador.

## 6. Posibles regresiones

- La primera presentación o votación fija el padrón para **todo el evento**. Después quedan cerradas las altas, los cambios de elegibilidad, los reemplazos y los cambios de nombre o foto. Antes del cierre final se permiten correcciones de presentación y metadatos musicales del mismo ID, dentro de los permisos existentes.
- Una vez sellado, si falla la generación de la instantánea, **Completar instantánea oficial** la reintenta desde las fuentes ya congeladas. El botón de podio y la ceremonia requieren que exista.
- El podio general no puede activarse mientras una ceremonia esté en curso. La opción de volver a gala oculta el podio para accesos posteriores, pero los resultados ya mostrados pueden haberse visto o guardado.

## 7. Migraciones necesarias

1. Los IDs de cupo heredados siguen operativos en inscripciones sin `cupos`. Las altas nuevas y los cambios de ocupación usan `inscripciones.cupos`. No se requiere trasladar resultados, medios ni hacer una migración destructiva.
2. Antes de abrir la operación, comprobar que cada ID heredado corresponde a la persona actual. Si hubo sustitución con reutilización, resolverla con un reemplazo explícito y medios nuevos antes del bloqueo. Conservar los documentos históricos. Si las fuentes oficiales ya habían empezado, fijar el padrón durante la inicialización autorizada tras revisar esa correspondencia, antes de abrir las interfaces actualizadas.
3. Una votación anterior requiere cierre y reapertura desde el panel para generar `config/votacion.ronda`. Los votos previos siguen asociados al UID y candidato original. Volver a gala y preparar nuevamente una ceremonia anterior con la instantánea oficial.

## 8. Requisitos previos al despliegue

- Respaldar datos en privado, coordinar reglas y frontend en una pausa operativa y recargar todas las pestañas. No se desplegó esta revisión ni se modificó Firebase remoto.
- Revisar confirmaciones, identidad y medios antes de fijar el padrón. Ensayar una calificación, un voto, un cambio de favorito, un empate, el cierre y la revelación con datos sintéticos.
- Mantener administración o una pantalla con sesión administrativa para el contador. Al terminar todas las categorías, cerrar el voto, bloquear al jurado y usar **Cerrar resultados oficialmente**.
