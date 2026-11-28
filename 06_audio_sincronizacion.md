# Fase 6 — Audio y sincronización de la gala

## Causas verificadas

- En `pantalla.html`, iniciar sesión como administrador habilitaba el flujo de pistas. Ese flujo descargaba y llamaba a `play()` aunque nunca se hubiera pulsado **Activar sonido**. El botón desbloqueaba los efectos de ceremonia, pero las pistas de participantes seguían otro camino. Dos pantallas con sesión administrativa podían intentarlo al mismo tiempo. La política de autoplay de cada navegador determinaba si llegaban a sonar.
- La pasarela publicaba un sello de Firestore y empezaba el cronómetro desde ese instante. La pantalla aún tenía que leer la ficha y sus partes, decodificar base64, construir el archivo y abrirlo. El fundido de entrada añadía hasta 400 ms para alcanzar el volumen completo. El adelanto previo solo pedía la próxima pista y la conservaba en RAM. Una recarga perdía ese trabajo.
- Administración y pantalla restaban el sello de Firestore de sus relojes locales sin calibrarlos. Al recibir tarde el turno, la pantalla buscaba la posición que correspondía según su propio reloj, lo que podía cortar el comienzo audible. En pausa y reanudación se combinaban el instante calculado por el operador y otro sello aplicado al confirmar la escritura.
- `jurado.html`, `gala.html` y `votar.html` no invocaban descargas ni reproductores de pistas. `ceremonia.html` publicaba cambios de paso y los efectos salían de `pantalla.html`. En administración, la escucha de una pista ya requería una acción en la vista previa. Esa escucha y las funciones de gestión y exportación se conservan.

## Cambios

- **Activar sonido** desbloquea Web Audio mediante el clic y solicita a Firestore un permiso exclusivo para esa instancia de `pantalla.html`. El botón habilita música de participantes y efectos de ceremonia a través de una salida común. Cada recarga requiere otro clic. La opción de administración **Música en la pantalla gigante** sigue permitiendo omitir la música para el evento.
- El permiso se renueva cada cuatro segundos y vence en Firestore a los 15 segundos. La salida local se silencia antes de ese vencimiento, incluso si deja de recibir confirmaciones. Al desactivarla se intenta liberar el permiso inmediatamente. Después de un cierre brusco, otra pantalla puede tener que esperar el vencimiento.
- Administración y las pantallas con sesión administrativa estiman la hora de Firestore con sellos de servidor. El inicio, el avance, la reanudación y el reinicio activo usan el sello confirmado más 1,5 segundos para que la pantalla pueda abrir el archivo antes de que corra el reloj. La pausa usa otro sello de servidor. El tiempo restante y la posición musical se calculan a partir de los mismos datos persistidos, sin escrituras del cronómetro por segundo.
- La pantalla mantiene un solo reproductor de pasarela y distingue la ejecución, el turno, la versión del archivo y los cambios de pausa o reinicio. Si llega tarde o se recarga y se vuelve a activar, busca la posición del turno en curso. El avance verifica la revisión en una transacción para que dos motores concurrentes no salten participantes.
- Antes de iniciar, avanzar, escenificar manualmente o reanudar con música, la transacción comprueba la versión publicada y que la pantalla con permiso vigente la tenga preparada. Los turnos sin pista siguen normalmente. Si falta una pista requerida, el avance automático queda en espera y reintenta. En administración se puede confirmar una excepción para ese turno. Si hay pantalla autorizada y el archivo local falta, se intenta descargar desde Firestore.

## Archivos modificados

| Archivo | Cambio |
| --- | --- |
| `pantalla.html` | Activación y desactivación, panel de preparación y reproductor ligado al turno. |
| `admin.html` | Calibración de hora, aviso de avance en espera y confirmación de excepción. |
| `js/proyeccion.js` | Almacenamiento IndexedDB, permiso de audio, publicación de versiones y calibración. |
| `js/core.js` | Lectura verificada de pistas de proyección desde Firestore, sin pasar por la caché de blobs en RAM. |
| `js/pasarela.js` | Referencias temporales persistidas, cálculo local y control transaccional de pistas. |
| `js/sonido.js` | Salida Web Audio compartida y silenciado por vencimiento del permiso. |
| `firestore.rules` | Datos operativos privados para administradores y protección del permiso contra reemplazos prematuros. |

## Preparación y almacenamiento

**Preparar pistas** usa los participantes elegibles de las inscripciones confirmadas. Identifica cada archivo por participante y versión. Descarga un archivo por vez, con hasta cuatro lecturas de partes en paralelo. Antes de marcarlo como preparado, comprueba el tamaño publicado, que el navegador pueda cargar el audio y que IndexedDB confirme el guardado. Las pistas preparadas permanecen en el perfil del navegador después de recargar.

El panel muestra pendientes, porcentaje de descarga, fallos y participantes sin pista publicada. **Descargar pendientes y reintentar** omite las versiones ya guardadas. Una versión nueva reemplaza la anterior en una misma transacción de IndexedDB después de validarse. Si se llena la cuota se detiene la tanda y conserva los archivos ya guardados. El navegador puede liberar estos datos bajo presión de espacio si el origen usa almacenamiento de mejor esfuerzo. El formato y las rutas de las pistas remotas siguen siendo los mismos.

## Validación

- El emulador compiló las reglas y aprobó las **123 comprobaciones** previas con datos sintéticos. También aprobó **9 comprobaciones nuevas** del permiso, su renovación y vencimiento, la privacidad y los sellos temporales.
- Las pruebas del cliente con reloj y transacciones simulados comprobaron pausa y reanudación, espera programada, avance concurrente único, reconexión del motor, apertura única de la votación al finalizar, bloqueo por pista ausente o por versión anterior, excepción manual y conservación del flujo de reemplazo de pistas.
- Los módulos modificados y los scripts de las dos páginas pasaron la comprobación de sintaxis. La ausencia de descargas automáticas en jurado y público se verificó en sus puntos de entrada y en los módulos que importan.
- En Firefox se comprobó la precarga completa, la recuperación de una descarga fallida, la reutilización de los archivos tras recargar, la sustitución por versión, el rechazo de una segunda pantalla y el silencio de administración, jurado, público y ceremonia. También se comprobó la pausa, la reanudación, el cambio rápido de turno y la reactivación tras recargar y esperar el vencimiento del permiso anterior. Al simular la señal de desconexión del navegador, se verificó el silenciado por vencimiento y la recuperación del permiso al volver en línea. Un avance automático quedó en espera de la nueva versión de una pista y continuó al terminar su preparación.
- En Firefox sin interfaz, con Auth y Firestore Emulator en el mismo equipo, el evento `playing` de una pista preparada ocurrió **entre 1 y 6 ms después** del inicio programado en tres ensayos recientes. La medida compara el evento del navegador con `desde + esperaInicio` y excluye la salida física de audio. La reconstrucción del flujo anterior con una pista sintética de 192 044 bytes tardó **57–58 ms** en dos intentos desde la solicitud en frío a Firestore hasta `playing`. Esa reconstrucción excluye la entrega del cambio de escena y el fundido posterior. Ambas mediciones corresponden al entorno local.

## Limitaciones

- La conexión y los equipos de proyección determinan el desfase audible. El margen de 1,5 segundos es una decisión de operación. Con una conexión que entregue el cambio después de ese margen, o si se usa la descarga de respaldo, parte de la pista puede quedar atrás antes de que empiece a sonar. Queda pendiente medir el desfase audible con la red, el navegador y la salida física del evento.
- La precisión de la calibración depende de la latencia y su asimetría. Las pantallas de consulta sin sesión administrativa usan su hora local para el cronómetro. Conviene mantener sincronizados los relojes del sistema. Jurado y público siguen el estado visual publicado en Firestore.
- La proyección sigue mostrando el último estado disponible durante un corte. Si pierde la confirmación del permiso, se silencia antes de que otra pantalla pueda tomarlo. Los cambios de turno se reanudan cuando hay conexión. Si se recarga estando desconectado, IndexedDB conserva los archivos pero la pantalla necesita conexión para confirmar turno y permiso antes de emitir sonido.
- La caché pertenece al navegador, perfil y origen del sitio. El ensayo local, una pestaña privada y el sitio de producción tienen almacenes distintos. Los formatos compatibles dependen del navegador.

## Operación el día del evento

1. Inicia sesión como administrador en el navegador del equipo conectado al proyector y al sonido. Abre `pantalla.html` en el origen que se usará durante el evento.
2. En **Preparar pistas**, pulsa **Descargar pendientes y reintentar**. Revisa los fallos y los participantes sin pista publicada. Si se reemplaza una pista, vuelve a preparar las pendientes y confirma el total.
3. Cierra el panel y pulsa **Activar sonido**. Cuando se confirme el permiso, el botón mostrará **Desactivar sonido**. Prueba un turno con música y verifica el audio en la salida física. Deja la pestaña de proyección en primer plano y evita que el equipo entre en suspensión. Puedes controlar la pasarela desde `admin.html` en otro dispositivo.
4. Si se bloquea un avance, prepara la versión pendiente en la pantalla. El motor reintenta por sí mismo. Para seguir sin exigir esa preparación, usa **Siguiente** y confirma la excepción.
5. Para trasladar la salida, pulsa **Desactivar sonido** en la pantalla anterior, abre la nueva y pulsa **Activar sonido**. Si la anterior perdió la conexión, espera el vencimiento del permiso. Prepara los archivos también en el perfil de respaldo si se usará otro equipo.

## Actualización del despliegue

La actualización debe incluir las reglas de Firestore y los cambios de Hosting, incluido `js/proyeccion.js`. Publica primero las reglas y después Hosting, fuera de una pasarela activa. Al actualizar, recarga las pestañas abiertas de administración y proyección, cierra las pantallas de la versión anterior y prepara los archivos en el origen publicado. Los documentos operativos se crean al usar la aplicación y no hace falta migrar o volver a cargar las pistas remotas. Esta fase se validó en local y queda pendiente de publicación.
