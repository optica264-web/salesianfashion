# Salesian Fashion Week 2026 — Plataforma de Gala

Plataforma web en tiempo real de la gala inter-carreras de la Universidad Salesiana de Bolivia.
Usa HTML5, Tailwind (CDN) y JavaScript modular con **Firebase v10** (Auth + Firestore). No necesita compilación.

## Páginas

| Archivo | Para quién | Qué hace |
|---|---|---|
| `index.html` | Todos | **Portada** estilo afiche (neón, fuegos artificiales, confeti) |
| `gala.html` | Público | Landing de gala: hero, información, categorías, bases, **carreras confirmadas en vivo** |
| `login.html` | Encargados, jurados y admin | Ingreso / creación de cuenta. Redirige según el rol |
| `panel.html` | Encargado de carrera | Inscripción oficial + **6 participantes (2 por categoría)** + comprobante con código `GALA-2026-XXXX` |
| `jurado.html` | Jurado | Ve quién está en escena y califica 4 criterios (1–10) |
| `votar.html` | Público (QR) | Vota 1–10 al participante en escena + ranking en vivo |
| `pantalla.html` | Proyector | Participante en escena, QR, contador de votos con “+1”, ranking y **podio de ganadores** |
| `admin.html` | Organización | Control en vivo, aprobar inscripciones, roles, carreras, exportar CSV |

## Puesta en marcha (unos 15 minutos)

1. **Crea el proyecto** en https://console.firebase.google.com
2. **Authentication → Método de acceso**: activa **Correo/contraseña** y **Anónimo** (el anónimo sirve para el voto del público).
3. **Firestore Database → Crear base de datos** (modo producción).
4. **Firestore → Reglas**: pega el contenido de `firestore.rules` y publica.
5. **Configuración del proyecto → Tus apps → Web (</>)**: copia el `firebaseConfig` y pégalo en `js/firebase-config.js`.
6. **Edita los datos del evento** (fecha, hora, lugar y cuenta regresiva) en `js/ui.js` → objeto `EVENTO`.
7. **Primer administrador** (solo una vez):
   - Crea tu cuenta desde `login.html` → “Crear cuenta” (esa pestaña aparece mientras el evento no esté inicializado).
   - En Firestore abre `usuarios/{tu-uid}` y cambia `rol` de `encargado` a `admin`.
   - Entra a `admin.html`: se crea solo el documento `config/evento` y el auto-registro queda **cerrado**.
8. **Resto de cuentas**: desde `admin.html → 👥 Usuarios → Crear cuenta` (ver abajo).

### Publicar (recomendado: Firebase Hosting)

```bash
npm i -g firebase-tools
firebase login
firebase init hosting   # elige tu proyecto, carpeta pública "." , NO es SPA
firebase deploy
```

También funciona en Netlify, Vercel o GitHub Pages. **No lo abras con doble clic** (`file://`): los módulos JS necesitan un servidor.
Para probar en local: `npx serve .` o `python3 -m http.server`.

> El QR de `pantalla.html` apunta a `votar.html` del mismo dominio, así que proyecta la pantalla desde la **URL publicada**, no desde localhost.

## Cuentas (todo desde el panel del admin)

`admin.html → 👥 Usuarios`:
- **Crear cuenta**: eliges *Encargado*, *Jurado* o *Admin*, escribes nombre y correo; la contraseña temporal se genera sola (🎲).
  Para encargados puedes **asignar su carrera** y su formulario vendrá con la carrera fija.
- Al crearla aparecen las **credenciales listas para copiar o enviar por WhatsApp**. Tu sesión de admin no se cierra.
- En la lista puedes cambiar el rol, asignar carrera, **desactivar** (rol *Inactivo*) o enviar un **correo para cambiar contraseña** (📧).
- Interruptor **Auto-registro de encargados**: si lo activas, vuelve a aparecer “Crear cuenta” en el login.

## Fotos de los participantes

- Al inscribir, cada participante **debe** tener una foto (vertical, cuerpo entero, con el vestuario de su categoría).
- Se comprime en el celular (~60–150 KB) y se guarda en la colección `fotos` de Firestore. **No se usa Firebase Storage**,
  porque hoy exige el plan de pago Blaze; así todo sigue en el plan gratuito.
- La foto aparece en la pantalla gigante, en el celular del público al votar, en la mesa del jurado, en el podio y en el comprobante.
- El admin ve las fotos con el ícono 📷 (⚠️ = falta foto).

## Cuotas gratuitas y el día de la gala

Plan gratuito (Spark): 50.000 lecturas y 20.000 escrituras por día. Para cuidarlas:
- El celular del público **no** escucha todos los participantes: solo lee al que está en escena y el ranking cuando toca “↻ Actualizar”.
- El ranking del público lo publica `admin.html` en `config/ranking` (máx. cada 8 s). **Deja admin.html abierto durante la gala.**
- Estimación: hasta ~100–150 votantes cabe en el plan gratuito. Si esperas más público, activa el plan **Blaze** solo para ese día
  y pon una **alerta de presupuesto** (p. ej. 5 USD). A esa escala el costo suele ser de centavos.

## Flujo de la noche

1. En `admin.html → Control en vivo`, toca **▶ En escena** sobre un participante.
   → Aparece en la pantalla gigante, en los celulares del jurado y del público.
2. Al terminar la pasarela, **🗳 Abrir votación**. El jurado califica; el público vota desde el QR.
3. **■ Cerrar votación** y pasa al siguiente.
4. Al final: **🏆 Revelar ganadores** muestra el podio por categoría con confeti.

Interruptores extra: ocultar resultados (suspenso), cerrar inscripciones, bloquear jurado y peso jurado/público (70/30 por defecto).

## Cómo se calcula la nota

```
final = promedio_jurado × pesoJurado + promedio_público × (1 − pesoJurado)
```
Ambos en escala 1–10. El promedio del jurado es la media de sus 4 criterios.

## Estructura de datos (Firestore)

```
config/evento                         control en vivo (solo admin escribe)
usuarios/{uid}                        { nombre, email, rol: encargado|jurado|admin|inactivo, carrera? }
inscripciones/{carreraId}             { carrera, agrupacion, delegado, celular, driveUrl,
                                        codigo, estado: pendiente|confirmado|rechazado,
                                        aceptaReglamento, uid, fechaRegistro }
participantes/{carrera_categoria_n}   { carreraId, carrera, categoria, slot (1|2), nombre,
                                        presentacion, driveUrl, tieneFoto, fotoV, votosPublico, sumaPublico }
calificaciones/{participante_jurado}  { criterios{…}, total, juradoUid, juradoNombre }
fotos/{participanteId}                { foto (JPEG base64), carreraId }
config/ranking                        resumen del ranking que leen los celulares
votos/{participante_uid}              { puntaje 1–10 } — 1 por dispositivo
```

## Seguridad incluida (en `firestore.rules`)

- **Una carrera = una inscripción**: el ID del documento es la carrera; si ya existe un registro activo, se rechaza (también se valida en una transacción y el selector la bloquea). Si la organización la **observa (rechaza)**, se libera para inscribirse de nuevo.
- **Máximo 6 participantes por carrera**: IDs fijos `carrera_categoria_1|2`.
- El encargado solo edita **su** inscripción y solo mientras está **pendiente**.
- **Un voto por dispositivo y participante**, solo si la votación está abierta y ese participante está en escena. El contador sube en el mismo lote que el voto (no se puede inflar).
- Solo jurados califican; solo el admin cambia roles y el control del evento.

> Nota honesta: el voto anónimo es por navegador. Alguien que borre los datos del navegador o use otro equipo puede volver a votar. Para una gala universitaria suele bastar; si necesitas más control, se puede exigir inicio de sesión con Google o un código impreso en la entrada.

## Personalización rápida

- **Colores/tipografías**: `js/tw-config.js` y `assets/theme.css`
- **Categorías, cupos y criterios**: `js/ui.js` (`CATEGORIAS`, `CUPOS_POR_CATEGORIA`, `CRITERIOS`). Si cambias los IDs de categorías, actualízalos también en `firestore.rules`.
- **Lista de carreras**: desde `admin.html → Carreras` (sin tocar código).
