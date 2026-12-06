import { initializeApp } from 'firebase/app';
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

export const auth = getAuth(app);
export const db = getFirestore(app);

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

async function initializeAnalytics() {
  try {
    const { getAnalytics, isSupported } = await import('firebase/analytics');
    return (await isSupported()) ? getAnalytics(app) : null;
  } catch (error) {
    console.error('Error inicializando Firebase Analytics:', error);
    return null;
  }
}

export const analyticsPromise =
  typeof window !== 'undefined' && !useFirebaseEmulators
    ? new Promise((resolve) => {
        const loadAnalytics = () => {
          initializeAnalytics().then(resolve);
        };
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(loadAnalytics, { timeout: 3000 });
        } else {
          window.setTimeout(loadAnalytics, 1000);
        }
      })
    : Promise.resolve(null);

export default app;