# Finito

Aplicacion web para descubrir, publicar y intercambiar rompecabezas.

## Requisitos

- Node.js 24.12 o superior
- Cuenta y proyecto de Firebase
- Firebase CLI
- Java para ejecutar las pruebas con emuladores de Firebase

## Configuracion

Crear un archivo `.env.local` con las variables publicas del proyecto:

```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_MEASUREMENT_ID=
VITE_FIREBASE_APPCHECK_SITE_KEY=
```

## Scripts

```bash
npm install
npm run dev
npm run build
npm run lint
npm test
npm run test:watch
```

## Publicar en Firebase Hosting

El build de Vite genera el sitio estatico en `dist/`; Firebase Hosting esta
configurado para servir la aplicacion y redirigir las rutas al punto de entrada.
Inicia sesion en Firebase CLI. Si tambien vas a publicar cambios de reglas,
primero sigue el orden de migracion indicado en la seccion Firebase:

```bash
firebase login
npm run build
firebase deploy --only hosting --project finito-app-f3a4c
firebase deploy --only firestore:indexes --project finito-app-f3a4c
```

El archivo `.env.local` debe estar presente al ejecutar el build para que Vite
incluya la configuracion publica de Firebase. No subas ese archivo al repositorio.

## Firebase

Las reglas de Firestore y Storage estan en `firestore.rules` y `storage.rules`.
Las fotos JPEG, PNG y WebP de publicaciones y puzzles terminados se optimizan
en el navegador antes de subirlas: se limitan a 2400 px y se convierten a JPEG
si el resultado reduce el tamaño. El limite de Storage sigue siendo 5 MB; los
avatares solo se convierten cuando necesitan superar ese limite.
La coleccion `users` guarda datos privados; `publicProfiles` solo contiene los
campos publicos necesarios para mostrar perfiles. La ciudad es publica; los
rompecabezas usan coordenadas redondeadas a dos decimales y no publican el
codigo postal. Los documentos antiguos se pueden limpiar con el script de
migracion descrito abajo.
Los mensajes del formulario de sugerencias se guardan en la coleccion privada
`feedback`. La bandeja de administracion dentro de la app requiere el custom
claim `admin`; los mensajes no se envian por correo. Cada mensaje queda
vinculado a su cuenta y se borra al eliminarla.
Las publicaciones almacenan la ubicacion como enteros `latBucket`/`lonBucket`
en centesimas de grado; las reglas limitan sus rangos y rechazan coordenadas
crudas. La app solo inicia Firebase Analytics si la persona acepta en
Preferencias de privacidad.

Las cuentas nuevas deben verificar el correo para usar funciones protegidas.
Las cuentas existentes tendran que verificarlo y aceptar los terminos vigentes
al volver a ingresar. Las reglas verifican la fecha de nacimiento declarada y
la version de terminos; la fecha es una autodeclaracion, no una verificacion de
identidad. Al cambiar los textos legales, actualizar juntos
`src/utils/legalVersion.js` y `firestore.rules`.

App Check usa Google Cloud Fraud Defense con una clave web de reCAPTCHA
Enterprise basada en puntuacion. Crea una clave de tipo Web en el proyecto
correcto, agrega los dominios de produccion y deja desactivado el desafio de
casilla. Registra esa clave en Firebase App Check con Fraud Defense y configúrala
como `VITE_FIREBASE_APPCHECK_SITE_KEY`; es una clave publica. No uses ni publiques
la clave secreta de reCAPTCHA Classic. Revisa las metricas de trafico despues de
desplegar y solo entonces activa enforcement para Firestore y Storage.

### Migrar datos existentes y habilitar administracion

Los scripts usan Firebase Admin SDK y Application Default Credentials. Inicia
sesion localmente con una cuenta que tenga permisos de administrador del
proyecto; no guardes claves de servicio en el repositorio:

```powershell
gcloud auth application-default login
$env:FIREBASE_PROJECT_ID="finito-app-f3a4c"
npm run admin:migrate-public-location
```

El primer comando solo informa cuantos documentos cambiaria. Haz un backup y
revisa el resultado; luego ejecutalo con `--apply` para quitar `cp`, `lat` y
`lon` de los perfiles publicos y convertir coordenadas de publicaciones a
centesimas de grado:

```powershell
npm run admin:migrate-public-location -- --apply
```

Antes de desplegar las reglas nuevas, completa esa migracion. Coordina reglas y
Hosting en una ventana breve de mantenimiento: los clientes antiguos escriben
coordenadas crudas, que las reglas nuevas rechazan, y el cliente nuevo necesita
las reglas nuevas para publicar:

```powershell
firebase deploy --only firestore:rules --project finito-app-f3a4c
firebase deploy --only firestore:indexes --project finito-app-f3a4c
npm run build
firebase deploy --only hosting --project finito-app-f3a4c
```

Los clientes que aun tengan una version antigua deberan recargar la pagina para
usar el nuevo formato de mensajes.

Otorga acceso a la bandeja usando el UID de Firebase Authentication del
administrador. Para retirar el permiso, reemplaza `grant` por `revoke`:

```powershell
npm run admin:set-claim -- <firebase-auth-uid> grant
```

El usuario debe cerrar y volver a iniciar sesion para recibir el claim. Las
reglas de Firestore, no solo la interfaz, limitan la lectura y actualizacion de
la bandeja a cuentas con ese claim.

Antes de abrir el registro a mas personas, configura las plantillas de correo
de Firebase Authentication para verificacion y recuperacion de contrasena.
Prepara tambien un proyecto Firebase separado para staging, alertas de
presupuesto, backups programados y una prueba de restauracion. Las alertas de
presupuesto notifican; no son un limite automatico de gasto.

Los chats existentes conservan sus mensajes anteriores en el documento de la
propuesta; los mensajes nuevos se guardan en
`proposals/{proposalId}/messages`. No hace falta migrar manualmente el historial.
Las fotos asociadas a intercambios se conservan cuando un registro del chat
todavia puede necesitarlas.

Para ejecutar las pruebas de reglas en los emuladores (no toca el proyecto remoto):

```bash
npm run test:rules
```

Para iniciar los emuladores y probar manualmente:

```bash
firebase --config firebase.json emulators:start --only auth,firestore,storage --project demo-finito
```

Para que la app local se conecte a esos emuladores, agregá estas variables a
`.env.local` y ejecutá `npm run dev`:

```env
VITE_USE_FIREBASE_EMULATORS=true
VITE_FIREBASE_PROJECT_ID=demo-finito
```

La opción solo se activa en desarrollo; los builds de producción no se conectan
a los emuladores.

Para revisarlas y desplegarlas:

```bash
firebase deploy --only firestore:rules,storage --project <project-id>
firebase deploy --only firestore:indexes --project <project-id>
```

Para que el navegador pueda preparar fotos de Storage para compartirlas:

```bash
gcloud storage buckets update gs://finito-app-f3a4c.firebasestorage.app --cors-file=storage.cors.json
```

## Arquitectura

- `src/views`: vistas principales.
- `src/components`: componentes compartidos y modales.
- `src/hooks`: autenticacion, moderacion y ciclo de intercambios.
- `src/utils`: funciones reutilizables y operaciones de cuenta.
- `src/data`: catalogo estatico de medallas.
- `src/firebase`: inicializacion de Firebase.
