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
Inicia sesion en Firebase CLI y publica el frontend junto con las reglas de
Firestore:

```bash
firebase login
npm run build
firebase deploy --only hosting,firestore:rules --project finito-app-f3a4c
```

El archivo `.env.local` debe estar presente al ejecutar el build para que Vite
incluya la configuracion publica de Firebase. No subas ese archivo al repositorio.

## Firebase

Las reglas de Firestore y Storage estan en `firestore.rules` y `storage.rules`.
La coleccion `users` guarda datos privados; `publicProfiles` solo contiene los
campos publicos necesarios para mostrar perfiles. Las cuentas existentes se
sincronizan a `publicProfiles` cuando su titular vuelve a iniciar sesion.
Los mensajes del formulario de sugerencias se guardan en la coleccion privada
`feedback`; revisalos en Firebase Console > Firestore Database > Data. Cada
mensaje queda vinculado a su cuenta y se borra al eliminarla.

Para ejecutar las pruebas de reglas en los emuladores (no toca el proyecto remoto):

```bash
npm run test:rules
```

Para iniciar los emuladores y probar manualmente:

```bash
firebase --config firebase.json emulators:start --only auth,firestore,storage --project demo-finito
```

Para revisarlas y desplegarlas:

```bash
firebase deploy --only firestore:rules,storage --project <project-id>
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
