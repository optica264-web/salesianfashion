# Fase 4 — Estabilidad operativa y optimización

## 1. Resumen de cambios

La pasarela conserva en Firestore la ejecución, revisión e inicio del turno. La escena cambia en la misma transacción. Cada reemplazo de audio usa fragmentos independientes y publica la ficha junto con los metadatos del participante. El cliente local se conecta a un proyecto demo en los emuladores y el ensayo visual de pantalla funciona sin inicializar Firebase.

## 2. Archivos modificados

- `admin.html`, `pantalla.html`, `jurado.html`, `ceremonia.html`, `gala.html`, `panel.html`, `votar.html`.
- `js/pasarela.js`, `js/core.js`, `js/fx.js` y `firestore.rules`.

## 3. Hallazgos corregidos

| Hallazgo | Cambio |
|---|---|
| F02 | Inicio, avance y final actualizan la escena atómicamente. Las operaciones comparan ejecución y revisión. Pausa, reanudación, avance y tiempo adicional conservan su estado al recargar. Una apertura automática pendiente se recupera al reconectar y se puede reintentar u omitir desde administración. Dos operadores no pueden abrir dos rondas para la misma ejecución. |
| F03 y F12 | Fragmentos versionados e inmutables. Tras confirmar todos los fragmentos, una transacción cambia la ficha activa y los metadatos. Una descarga confirma el tamaño. La pantalla previene la reproducción de una descarga obsoleta, restaura volumen al reanudar y muestra los errores de audio. |
| F09 y F10 | Las pantallas conservan el último dato válido ante errores y señalan carga, caché, desconexión o fallo. La proyección repinta al cambiar el contenido de candidatos y reintenta la vista de ceremonia vigente. El jurado deduplica escuchas y evita reenvíos simultáneos desde su formulario. |
| F11 y F14 | Miniaturas en grupos de hasta cuatro y omisión individual ante fallo. Fotos compartidas entre lecturas simultáneas. La caché limita fotos y blobs, solo se precarga la próxima pista y los reproductores liberan sus URL temporales. Se agrupan refrescos de administración y se retiran los listeners de redimensionado del confeti terminado. |

## 4. Problemas pendientes

- El cronómetro usa una marca de servidor y el reloj del dispositivo. Los equipos operadores necesitan hora automática y un navegador administrativo conectado para ejecutar avances o abrir la votación. Una suspensión larga de todos los operadores pospone la siguiente transición.
- Se conservan versiones anteriores y fragmentos de cargas interrumpidas. No se implementó limpieza retrospectiva. La ficha se publica después de confirmar todos los fragmentos desde el cliente y las reglas comprueban los extremos, el tamaño declarado y la referencia del participante. La descarga verifica el tamaño final.
- El ZIP de todas las pistas aún reúne los archivos en memoria. La interfaz pública depende del catálogo publicado y del último conteo agregado disponible. Los emuladores no reproducen los límites de carga, ancho de banda ni políticas de audio de los dispositivos del evento.

## 5. Pruebas ejecutadas y resultados

- **Emuladores** — 123 comprobaciones aprobadas, incluidas las 107 anteriores. Se agregaron pruebas de escrituras de escena parciales y conjuntas, publicación y reemplazo de audio, versión incompleta, fragmentos inmutables y privacidad.
- **Código cliente con SDK simulado en Node.js** — Temporizador tras recarga, pausa, reanudación, dos avances simultáneos, rechazo de una operación obsoleta, reconexión, apertura automática única, reemplazo exitoso e interrumpido y conexiones de ensayo aisladas. La prueba de renderizado confirmó que un cambio de contenido con igual cantidad de candidatos provoca un repintado.
- **Verificación estática** — Sintaxis de HTML y JavaScript y 20 archivos de ejecución en Hosting. Los informes siguen excluidos.
- **Pendiente en dispositivos** — Prueba de sonido y fundidos con los parlantes reales, reproducción tras recarga y gesto del operador, QR accesible en teléfonos, reconexión mediante red real, proyector y rendimiento con el público previsto. Las pruebas simuladas no acreditan esos comportamientos físicos.

## 6. Posibles regresiones

- Las pistas antiguas siguen en su ruta original y siguen siendo legibles si sus fragmentos coinciden con el tamaño publicado. Una pista antigua que ya estaba incompleta debe volver a cargarse. Un reemplazo nuevo no modifica sus fragmentos históricos.
- Reiniciar una pasarela antigua crea la referencia temporal persistida que usa la revisión nueva. Antes de cambiar de versión, finalizar la pasarela anterior para evitar mezclar clientes y temporizadores.
- Abrir el sitio mediante `localhost` o `127.0.0.1` selecciona los emuladores. El equipo que proyecta o escanea por QR debe poder acceder a la URL del entorno que se está probando. Un QR de localhost en un teléfono apunta al propio teléfono.

## 7. Procedimiento de ensayo aislado

Desde la raíz del proyecto, preparar una configuración en un directorio temporal y arrancar exclusivamente un proyecto demo.

```bash
carpeta_ensayo=$(mktemp -d)
cp firestore.rules "$carpeta_ensayo/firestore.rules"
cat > "$carpeta_ensayo/firebase.json" <<'JSON'
{
  "firestore": {"rules": "firestore.rules"},
  "emulators": {
    "auth": {"host": "127.0.0.1", "port": 19092},
    "firestore": {"host": "127.0.0.1", "port": 18082},
    "ui": {"enabled": true, "host": "127.0.0.1", "port": 4000}
  }
}
JSON
(cd "$carpeta_ensayo" && firebase emulators:start --only auth,firestore --project demo-salesian-gala)
```

En otra terminal, desde la raíz, ejecutar `python3 -m http.server 8000 --bind 127.0.0.1` y usar `http://127.0.0.1:8000`. La interfaz de emuladores está en `http://127.0.0.1:4000`. Crear allí una cuenta sintética de Auth y su perfil `usuarios/{uid}` con `rol: "admin"`, `email` y `nombre`. Ingresar desde el sitio y crear encargado y jurado de prueba con el panel. Usar ventanas aisladas para cada rol y el voto.

Crear y confirmar candidaturas de ejemplo, cargar JPEG y audio sintético, iniciar pasarela, probar dos operadores, pausa, recarga y reconexión. Hacer una segunda carga con conexión interrumpida y comprobar que la primera pista sigue publicada. Votar, cambiar favorito, cerrar la evaluación y ejecutar el cierre irreversible **solo en el demo**. Probar ceremonia y podio. Para otro ensayo desde cero, reiniciar los emuladores sin importar ni exportar datos. `pantalla.html?ensayo` permite revisar el guion visual con las flechas sin conectar con Firebase.

## 8. Requisitos previos al despliegue

- Coordinar reglas y frontend, cerrar la pasarela en curso y recargar los equipos operadores. Verificar las recomendaciones y la correspondencia de identidades de la Fase 3 antes de fijar el padrón.
- Sincronizar los relojes y activar sonido en el navegador de la pantalla. Mantener una sesión admin en el panel o la pantalla durante la pasarela y la votación.
- Realizar el ensayo funcional del 28 de noviembre en los dispositivos del evento, incluido el QR en un entorno accesible para los teléfonos. Esta revisión no se desplegó, no modificó Firebase remoto y no eliminó datos.
