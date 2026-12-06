import { initializeApp } from 'firebase/app';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
} from 'firebase/app-check';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

const app = initializeApp(firebaseConfig);
const useFirebaseEmulators =
  import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true';

let appCheckInstance = null;
const appCheckSiteKey = import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY;

if (!useFirebaseEmulators && appCheckSiteKey) {
  try {
    appCheckInstance = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (error) {
    console.error('Error inicializando Firebase App Check:', error);
  }
} else if (import.meta.env.PROD && !useFirebaseEmulators) {
  console.error(
    'Firebase App Check no está inicializado: falta VITE_FIREBASE_APPCHECK_SITE_KEY.'
  );
}

export const auth = getAuth(app);
export const db = getFirestore(app);
export const appCheck = appCheckInstance;

if (useFirebaseEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', {
    disableWarnings: true,
  });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

let storagePromise;

export function getStorageInstance() {
  if (!storagePromise) {
    storagePromise = import('firebase/storage')
      .then((storageSdk) => {
        const storage = storageSdk.getStorage(app);
        if (useFirebaseEmulators) {
          storageSdk.connectStorageEmulator(storage, '127.0.0.1', 9199);
        }
        return storage;
      })
      .catch((error) => {
        storagePromise = null;
        throw error;
      });
  }
  return storagePromise;
}

let analyticsInstance = null;

export async function setAnalyticsConsent(granted) {
  if (useFirebaseEmulators || typeof window === 'undefined') return;

  if (!granted) {
    if (!analyticsInstance) return;
    const { setAnalyticsCollectionEnabled } = await import('firebase/analytics');
    setAnalyticsCollectionEnabled(analyticsInstance, false);
    return;
  }

  const { getAnalytics, isSupported, setAnalyticsCollectionEnabled } =
    await import('firebase/analytics');
  if (!(await isSupported())) return;
  analyticsInstance = getAnalytics(app);
  setAnalyticsCollectionEnabled(analyticsInstance, true);
}

export default app;