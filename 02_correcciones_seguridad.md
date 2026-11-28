# Fase 2 — Correcciones de seguridad y permisos

## 1. Resumen de cambios

Se restringieron las lecturas de Firestore por rol y titularidad. La gala y la pantalla pública reciben un catálogo de carreras confirmadas y participantes, totales de voto por categoría y vistas de premiación autorizadas por paso. Los votos y las calificaciones individuales permanecen privados. Se reforzaron los límites de escritura, la representación de datos en HTML, las URL, el CSV y las exclusiones de Hosting.

## 2. Archivos modificados

- `firestore.rules` y `firebase.json` — Autorización, validación y publicación.
- `admin.html`, `panel.html`, `gala.html`, `votar.html`, `jurado.html`, `pantalla.html` y `ceremonia.html` — Consultas, proyecciones públicas, escritura y renderizado.
- `js/core.js`, `js/ui.js`, `js/ceremonia.js` y `js/pasarela.js` — Validación de medios, enlaces y CSV, vistas de ceremonia y datos públicos de votación y pasarela.

## 3. Hallazgos corregidos

| Hallazgo | Cambio |
|---|---|
| S01 | Escape de texto y atributos dinámicos. Fotos y miniaturas limitadas a JPEG base64. Las asignaciones directas de imagen usan fuentes validadas. |
| S02 | Inscripciones limitadas a administración y encargado titular con perfil activo. Los documentos de participantes se consultan por personal autorizado y el acceso público a fotos requiere participante existente y carrera confirmada. El catálogo separa los datos de exhibición de los contactos, UID y enlaces privados. |
| S03 | Administración puede listar votos, cada votante puede consultar solo su propio documento, y el jurado solo sus propias notas. La clasificación de ceremonia es privada y el público solo puede solicitar la vista del paso activo. El podio general se publica al revelar. |
| S04 | El encargado activo debe ser titular y su carrera debe coincidir con la asignación si existe. Se aplican los cierres de inscripción y edición y se protegen campos de identidad y estado. El catálogo administrativo vincula las carreras configuradas con su identificador. |
| S05 y S06 | La calificación exige cuatro criterios válidos, media coherente, identidad, timestamp y carrera confirmada. El voto requiere un ID presente en la lista publicada para su categoría. La unicidad sigue siendo por UID. |
| S07 | Administración prepara la clasificación y sus vistas. El jurado puede iniciar una preparación, avanzar, retroceder o detenerla. Solo puede marcar la categoría correspondiente al llegar al paso de ganador. Las transiciones de interfaz usan transacciones. |
| F07 y F13 | Enlaces HTTPS sin credenciales en el cliente, neutralización de fórmulas y exclusiones de informes, respaldos, claves y directorios ocultos, incluido Git. Se conserva el módulo web que carga Firebase. |

## 4. Hallazgos parcialmente corregidos o pendientes

- Las cuentas de encargado sin asignación conservan **Otra carrera**. Firestore protege los identificadores de las carreras configuradas. Para nombres libres, sigue existiendo la posibilidad de variantes que representen la misma carrera y no hay un límite de una inscripción por UID. Asignar una carrera a cada encargado elimina esa ambigüedad en el evento.
- El límite del voto anónimo continúa siendo por cuenta de Auth. El vínculo histórico entre resultados y cupos reutilizados (F01) sigue pendiente. Tampoco se cambió el almacenamiento fragmentado de pistas.
- El catálogo lo sincroniza una sesión administrativa y el contador público agregado requiere el panel de administración abierto. La proyección con sesión administrativa dispone de su conteo directo. Los cambios de estado desde el panel actualizan el catálogo en el mismo lote. Cambios hechos fuera del panel se reflejan en la siguiente sincronización.

## 5. Pruebas realizadas y resultados

- **Emuladores locales de Firestore y Authentication.** **65 comprobaciones aprobadas**. Compilación de reglas y matriz de autorización con proyecto demo y datos sintéticos. Se cubrieron altas conjuntas, consultas propias y ajenas, cierre de edición, desactivación, privacidad de imágenes, votos y notas, visibilidad del podio y transiciones de ceremonia.
- **Node.js.** Sintaxis de 18 bloques de script HTML y 8 archivos JavaScript. Validación del JSON de Hosting. Comprobaciones de escape HTML, imágenes JPEG, HTTPS y CSV. Verificación de 28 vistas para ceremonias de uno a cuatro finalistas.
- **Firebase CLI.** Su enumerador de Hosting detectó 19 archivos públicos de ejecución, con la configuración web incluida y los informes, Git y archivos internos actuales excluidos.
- Queda pendiente el ensayo visual y funcional del sábado 28 de noviembre de 2026 en teléfonos y proyector, incluidos QR, comprobante, carga de audio y transiciones en red real. No se efectuaron despliegues ni cambios remotos.

## 6. Posibles regresiones

- Enlaces HTTP y fotografías antiguas en formatos distintos de JPEG dejan de mostrarse. El encargado puede corregirlos en una edición autorizada. Los documentos con campos históricos fuera de las validaciones nuevas requieren revisar los datos antes de editar.
- Una reinscripción observada sigue siendo editable por su titular mediante el flujo de reinscripción. Cambiar de titular requiere intervención de administración. Si se cierra la edición y se dejan abiertas las altas, el registro inicial puede guardar participantes y fotos, pero las pistas se suben después en escrituras separadas y quedan sujetas al cierre de edición.
- El jurado requiere una ceremonia preparada por administración y no ve la clasificación privada. El admin sigue pudiendo iniciar y controlar la ceremonia, y su acceso a la mesa de jurado es de consulta.
- El podio publicado es una instantánea. Si se hacen cambios posteriores, hay que volver a gala y revelar de nuevo para publicar un podio actualizado.

## 7. Requisitos previos al despliegue

1. Preparar un respaldo privado fuera del directorio publicado y comprobar el listado de Hosting desde la revisión que se vaya a servir.
2. Coordinar la actualización de reglas y frontend en una pausa operativa. Recargar todas las pestañas existentes y revisar los siguientes pasos de inicialización antes de abrir la gala.
3. Abrir un panel admin y comprobar catálogo, ocupación, perfiles y carrera asignada. Mantener el panel abierto para el contador público. Ensayar con una cuenta por rol, una pantalla de proyección y una ventana sin sesión.
4. Cerrar la votación antes de preparar o revelar y bloquear las calificaciones cuando termine la evaluación. Evitar reemplazar participantes que tengan votos o notas hasta resolver la reutilización de cupos.

## 8. Migraciones necesarias

Las colecciones principales y los identificadores existentes se conservan. El primer acceso del admin completa los mapas de carreras y construye `config/catalogo` y `config/ocupacion` desde las inscripciones y los participantes existentes. Verificar que los nombres de carrera coincidan con sus perfiles y que los identificadores normalizados no colisionen.

Cerrar una votación heredada y abrirla con el panel actualizado para escribir `config/votacion.ids`. Los votos existentes se conservan. Preparar de nuevo cualquier ceremonia antigua desde administración. El flujo nuevo usa `config/ceremoniaEstado`, `config/ceremoniaPlan` y `ceremoniaVistas`; el estado anterior queda reservado a administración. Volver a modo gala si se heredó la fase de ganadores y revelar el podio con el flujo actualizado. No se necesita borrar documentos reales.
