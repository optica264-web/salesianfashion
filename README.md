# Salesian Gala

Aplicación web estática para un único evento. Usa HTML, CSS local, JavaScript modular, Firebase Authentication y Cloud Firestore. No requiere compilación. Firebase Web SDK se carga desde un CDN. El QR, el comprobante PNG y el ZIP también dependen de recursos externos.

## Desarrollo y ensayo

Requisitos locales: Python 3, Firebase CLI y Java compatible con el emulador de Firestore. Usar un navegador reciente. Ejecutar desde la raíz:

```bash
python3 scripts/ensayo.py
```

Abrir `http://127.0.0.1:8000/`. Para varios dispositivos en una red privada de confianza, ejecutar `python3 scripts/ensayo.py IP_PRIVADA --red-de-confianza`, sustituyendo `IP_PRIVADA` por la IPv4 del equipo servidor. Todos deben abrir `http://IP_PRIVADA:8000/`. La aplicación temporal conecta Auth al puerto 19092 y Firestore al 18082 del mismo equipo. Usar perfiles separados para administración, encargados, jurado y voto. No abrir puertos en el router ni usar túneles públicos.

El script crea una copia temporal sin la configuración oficial y arranca `demo-salesian-gala`. Crea seis cuentas sintéticas y tres carreras, y ofrece JPEG y WAV en `/muestras/`. Los usuarios son `admin`, `jurado1`, `jurado2` y `encargado1` a `encargado3`, todos con dominio `@example.test` y clave sintética `Gala-Demo-2026!`. El padrón empieza vacío para probar el registro. Detener con Ctrl+C descarta el estado demo. El modo `pantalla.html?ensayo` usa un guion ficticio sin Firebase.

La validación, los pasos multidispositivo y el checklist están en [05_validacion_final.md](05_validacion_final.md).

## Páginas y roles

| Página | Uso |
|---|---|
| `index.html` / `gala.html` | Portada, información y carreras confirmadas. |
| `login.html` | Acceso por correo y contraseña, recuperación y redirección por rol. |
| `panel.html` | Inscripción y edición del encargado, fotos, pistas, comprobante imprimible o PNG. |
| `admin.html` | Confirmaciones, usuarios, pasarela, voto, cierre oficial, podio y exportaciones CSV/ZIP. |
| `jurado.html` | Calificación y revisión de notas propias. |
| `votar.html` | Voto por favorito mediante QR, con Auth anónima cuando no hay otra sesión. |
| `pantalla.html` | Proyección de escena, candidatos, contador y premiación. Una sesión admin permite reproducir las pistas y mantener la operación automática. |
| `ceremonia.html` | Administración prepara la premiación oficial. Administración y jurado autorizado controlan los pasos. |

## Operación del evento

1. El encargado registra hasta seis participantes, dos por categoría. La organización confirma las carreras y revisa la identidad y los medios. Un reemplazo recibe otro ID. Una corrección previa al bloqueo conserva el ID.
2. La primera presentación o votación fija todo el padrón. Desde entonces se bloquean altas, reemplazos y cambios de elegibilidad. La pasarela permite pausa y reanudación. La pantalla puede avanzar si tiene sesión de admin y conexión.
3. Cada jurado califica cuatro criterios. El voto público registra un favorito por UID y categoría, modificable dentro de la ronda abierta. El anonimato no acredita una persona única. Otro navegador o perfil puede obtener otro UID. Mantener una sesión administrativa activa para actualizar el contador.
4. Al terminar todas las categorías, cerrar el voto, bloquear al jurado y usar **Cerrar resultados oficialmente**. El cierre es irreversible. La ponderación por defecto es 70 % jurado y 30 % público. El podio, la ceremonia y el CSV oficial se basan en la misma instantánea.
5. Un empate exacto tras el criterio secundario de votos comparte puesto. El podio presenta los puestos compartidos. La ceremonia individual no permite una selección que incluya empate.

## Configuración oficial y publicación

Conservar `js/firebase-config.js` fuera de Git. El archivo debe exportar `firebaseConfig` con los campos web de la app del proyecto autorizado. Mantener las credenciales privadas de servicio fuera del repositorio y de Hosting. Habilitar correo/contraseña y acceso anónimo, configurar Firestore y crear el primer admin mediante Authentication y el documento `usuarios/{uid}` con `rol: "admin"`. El panel se encarga de las demás cuentas.

Confirmar el ID oficial con el responsable, revisar las migraciones y respaldar la versión previa. Con autorización, ejecutar con el ID explícito y en ventana de mantenimiento:

```bash
firebase deploy --only firestore:rules --project "$PROYECTO_OFICIAL"
firebase deploy --only hosting --project "$PROYECTO_OFICIAL"
```

Para el orden detallado, las verificaciones posteriores y recuperación, consultar [05_validacion_final.md](05_validacion_final.md). Referencias oficiales de [reglas de Firebase](https://firebase.google.com/docs/rules/manage-deploy) y [rollback de Hosting](https://firebase.google.com/docs/hosting/manage-hosting-resources).
