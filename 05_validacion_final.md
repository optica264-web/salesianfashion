# Fase 5 — Validación final y preparación del despliegue

## 1. Estado final del sistema

La revisión acumula los cambios de seguridad, integridad y estabilidad de las cuatro fases. El código está preparado para el ensayo del sábado 28 de noviembre de 2026. La publicación oficial queda condicionada a las verificaciones de dispositivos, datos y recuperación de este informe.

## 2. Errores adicionales corregidos

- El ensayo de la Fase 4 solo reconocía loopback. El nuevo lanzador publica una copia temporal que sustituye el módulo oficial por una marca exclusiva de emuladores. Desde una IPv4 privada, Auth y Firestore usan el mismo equipo que sirve el sitio. Una dirección pública con marca demo y una IPv4 privada sin marca se rechazan. El lanzador nunca copia la configuración oficial.
- Los UUID dependían de una API que puede faltar en HTTP sobre LAN. Ahora usan una alternativa criptográfica compatible. La copia de credenciales del panel muestra una indicación para copiar manualmente si el navegador restringe el portapapeles.
- El botón de ceremonia referenciaba un manejador de errores eliminado en la Fase 4. Se restauró el aviso y el botón de inicio permanece deshabilitado hasta cargar el estado.
- El script de ensayo queda excluido de Hosting. Se reemplazaron las instrucciones obsoletas del README.

## 3. Resultados de las pruebas automatizadas

| Prueba | Resultado |
|---|---|
| Firestore y Auth Emulator | **123 comprobaciones repetidas y aprobadas**, con proyecto demo, reglas actuales y datos sintéticos. |
| Firefox headless en loopback | Portada, navegación a gala, voto, ensayo visual, redirección por rol, alta con JPEG, comprobante, confirmación administrativa y rechazo de acceso admin desde jurado. También se comprobó la edición con WAV, pasarela con pausa y recarga, calificación, apertura automática, URL del QR, voto, cambio de favorito, cierre oficial, inicio/avance/fin de ceremonia y revelación del podio. La captura de solicitudes no detectó tráfico a las API oficiales de Firebase. |
| LAN simulada y lanzador | Validación de puertos y host derivados de la URL, rechazo de host público o LAN sin marca y generación criptográfica de UUID sin `randomUUID`. El lanzador arrancó en loopback y sembró seis cuentas, tres carreras y medios sintéticos. |
| Código y Hosting | 27 scripts y módulos, 198 importaciones locales, los nueve destinos HTML y 20 archivos de Hosting. Se comprobó localmente, sin imprimir valores, que el módulo de Firebase tiene los campos esperados y coincide con uno de los alias configurados. La existencia o configuración del proyecto remoto no se comprobó. |

## 4. Procedimiento de ensayo multidispositivo

1. Conectar todos los dispositivos a una red privada de confianza sin aislamiento entre clientes. En el servidor ejecutar `python3 scripts/ensayo.py IP_PRIVADA --red-de-confianza` con la IPv4 del equipo. Abrir en cada dispositivo `http://IP_PRIVADA:8000/`. Para un solo equipo se puede omitir la IP.
2. Permitir en el firewall del servidor solo desde esa red los puertos TCP 8000 (web), 19092 (Auth) y 18082 (Firestore). Los emuladores escuchan en la IP seleccionada. No crear reglas de publicación en el router ni túneles. El navegador necesita acceso a los CDN y al servicio de imagen del QR. Los emuladores no autentican a personas reales y contienen solo datos ficticios.
3. Usar cuentas terminadas en `@example.test` y la clave sintética que muestra el lanzador. Asignar `admin` al equipo de administración y, en otro perfil, a la pantalla si controlará pasarela y audio. Usar `jurado1` y `jurado2` en perfiles separados. Usar `encargado1`, `encargado2` y `encargado3` para Derecho, Turismo y Gastronomía. En los teléfonos abrir el QR en perfiles sin sesión previa.
4. Cada encargado registra una persona ficticia por categoría y adjunta `/muestras/foto.jpg`. Usar `pista.wav` y `reemplazo.wav` para comprobar versiones. Confirmar las tres carreras antes de iniciar la pasarela. Usar los cuatro deslizadores en 5 para un empate inicial y ajustar votos con los mismos totales para conservarlo. En otra categoría, usar notas diferentes para probar una ceremonia sin empate. Añadir votos y cambios de favorito desde los teléfonos.
5. Verificar antes de cualquier escritura que todos usan la URL privada y que el QR decodifica esa misma base seguida de `/votar.html`. Si un dispositivo no conecta, comprobar IP, firewall, conectividad entre clientes y compatibilidad HTTP. El cierre irreversible es parte del ensayo en el demo. Para repetirlo, usar Ctrl+C y volver a arrancar el lanzador.
6. Si la red bloquea el tráfico entre equipos o un navegador impide usar HTTP privado, usar un proyecto Firebase de pruebas totalmente independiente con HTTPS, previa autorización. En una copia separada configurar ese proyecto y comprobar su ID en CLI, Auth y Firestore antes de escribir. Introducir solo datos sintéticos. Un canal de vista previa del proyecto oficial comparte sus servicios y no sirve como aislamiento. No se creó ningún proyecto remoto. [Firebase Emulator Suite](https://firebase.google.com/docs/emulator-suite/connect_auth) · [Vista previa y Hosting](https://firebase.google.com/docs/hosting/test-preview-deploy)

## 5. Checklist de pruebas manuales

Comprobar en los dispositivos del evento. Marcar cada punto después de observarlo.

- [ ] Acceso por rol, cierre de sesión y denegación de paneles ajenos. Desde un teléfono sin sesión, comprobar que contactos, calificaciones, votos individuales y resultados anticipados quedan privados.
- [ ] Registrar tres carreras, confirmar participantes y comprobar el comprobante impreso y PNG. Reemplazar una foto y una pista antes de fijar el padrón. Interrumpir otra carga y reproducir la pista anterior.
- [ ] Ejecutar pasarela manual y automática, dos operadores, pausa, reanudación y recarga. Desconectar y reconectar una estación. Verificar el tiempo, la escena, la apertura automática y el audio real con el nivel del recinto.
- [ ] Calificar con ambos jurados. Escanear el QR en teléfonos, votar, cambiar favorito y observar el contador público. Cerrar la categoría y comprobar que el móvil ya no acepta cambios.
- [ ] Cerrar voto y bloquear jurado. Ejecutar el cierre oficial solo en el demo. Comprobar puesto compartido, podio, avances autorizados de ceremonia, privacidad de próximas vistas y CSV/ZIP con los datos esperados.
- [ ] Probar proyector y teléfonos en la red prevista, pantalla completa, activación de audio tras recarga, interrupción de red y legibilidad del QR a distancia.

## 6. Procedimiento de despliegue

Ejecutar únicamente con la autorización del responsable y después de la validación del ensayo.

1. Confirmar el ID oficial con el responsable, la app web de producción, Firestore habilitado, proveedores correo/contraseña y anónimo, perfiles y situación del padrón. No confiar en un proyecto implícito de CLI. Comparar el ID del módulo web con el destino autorizado en privado.
2. Preparar el respaldo indicado abajo. Coordinar una pausa de escrituras y cerrar cualquier votación o pasarela vigente. Revisar IDs antiguos reutilizados con la Fase 3. Conservar históricos y resolver sustituciones antes de fijar el padrón. Al reabrir una votación anterior, usar el panel actualizado para generar la ronda. Preparar de nuevo la ceremonia desde la instantánea oficial.
3. Verificar que el conjunto de Hosting contiene solo aplicación y configuración web, y excluye repositorio, documentación, informes y scripts auxiliares. Confirmar que el módulo desplegable exporta la configuración web oficial y no tiene la marca `soloEmuladores`.
4. Cargar reglas y después Hosting durante la misma ventana, con el ID explícito. Los operadores deben recargar todas las pestañas una vez publicados ambos componentes.

   ```bash
   read -r -p 'ID exacto del proyecto autorizado: ' PROYECTO_OFICIAL
   firebase deploy --only firestore:rules --project "$PROYECTO_OFICIAL"
   firebase deploy --only hosting --project "$PROYECTO_OFICIAL"
   ```

5. En la URL HTTPS confirmar versión y carga de módulos, roles, catálogo, QR a la URL oficial y protección de datos desde una ventana privada. Comprobar las lecturas y controles sin iniciar una votación ni ejecutar un cierre irreversible de prueba en producción. Registrar versión, hora y responsables. [Firebase CLI](https://firebase.google.com/docs/cli) · [Publicación de reglas](https://firebase.google.com/docs/rules/manage-deploy)

## 7. Procedimiento de recuperación

- **Antes de publicar:** guardar en un destino privado una copia verificable del código anterior, su `firebase.json`, el módulo web protegido, el texto exacto de las reglas publicadas y el ID de la versión anterior de Hosting. Confirmar la retención de esa versión. Tomar un respaldo de Firestore mediante el mecanismo ya autorizado por la organización y verificar que cubra inscripciones, perfiles, resultados, configuración y medios. Los CSV operativos sirven de referencia, pero no restauran Firestore.
- **Ante un fallo:** pausar la operación y preservar las escrituras que ya entraron. En Firebase Console → Hosting → Historial de releases, seleccionar la versión previa y aplicar **Roll back**. Hosting no revierte reglas ni datos. Solo si el frontend recuperado exige otras reglas, validar primero en el demo una copia de las reglas previas compatible con los datos actuales y que mantenga la privacidad. Publicarla desde su copia validada con `firebase deploy --only firestore:rules --project "$PROYECTO_OFICIAL"`.
- Si las reglas previas exponen datos o no admiten las rondas, IDs o cierres actuales, mantener la pausa y corregir hacia adelante con reglas seguras. No intentar deshacer el cierre con la interfaz ni sobrescribir datos reales con resultados sintéticos. Restaurar datos solo con autorización y un respaldo comprobado, preferiblemente en un entorno aislado antes de reconciliar escrituras. Repetir las verificaciones posteriores. [Rollback de Hosting](https://firebase.google.com/docs/hosting/manage-hosting-resources)

## 8. Limitaciones conocidas

- Voto anónimo por UID, no por persona. La pantalla o administración debe conservar una sesión admin conectada para motor y contador.
- Las reglas no verifican la identidad histórica de un cupo reutilizado. Una candidatura ambigua exige revisión previa. El cierre oficial no puede revertirse desde el sistema.
- Los empates conservan puestos compartidos y pueden impedir una ceremonia individual. El podio sigue disponible como alternativa.
- El navegador y la red determinan la disponibilidad de Web Audio, portapapeles, fuentes, QR y servicios CDN. Los relojes de los equipos deben sincronizarse. Los emuladores no representan cuotas ni latencia de producción.

## 9. Bloqueantes pendientes

- Ensayo multidispositivo real, incluida prueba de alcance y puertos en la LAN, audio del recinto, lectura física del QR, reconexión y carga de la audiencia prevista.
- Confirmación autorizada del proyecto y estado remoto, revisión de los IDs heredados y disponibilidad del respaldo, reglas y release anterior. La revisión local no valida esas condiciones operativas.

## 10. Conclusión sobre la preparación del sistema

Listo para el ensayo controlado. Publicación oficial condicionada a completar el checklist y levantar los bloqueantes. No se desplegó ni se modificó Firebase remoto.
