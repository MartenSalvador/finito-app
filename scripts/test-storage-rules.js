import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { deleteApp, initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getIdTokenResult,
  initializeAuth,
  inMemoryPersistence,
  reload,
  sendEmailVerification,
  signInAnonymously,
  signOut,
} from 'firebase/auth';
import {
  connectStorageEmulator,
  deleteObject,
  getStorage,
  ref,
  uploadBytes,
} from 'firebase/storage';

const app = initializeApp(
  {
    apiKey: 'demo-api-key',
    authDomain: 'demo-finito.firebaseapp.com',
    projectId: 'demo-finito',
    storageBucket: 'demo-finito.appspot.com',
    appId: 'demo-app-id',
  },
  'storage-rules-test'
);
const auth = initializeAuth(app, { persistence: inMemoryPersistence });
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
const storage = getStorage(app);
connectStorageEmulator(storage, '127.0.0.1', 9199);

async function expectDenied(operation, description) {
  await assert.rejects(operation, (error) => {
    assert.equal(error.code, 'storage/unauthorized', description);
    return true;
  });
}

const firstUser = (
  await createUserWithEmailAndPassword(
    auth,
    'verified-user@example.test',
    'TestPassword123!'
  )
).user;
await sendEmailVerification(firstUser);
const oobResponse = await fetch(
  'http://127.0.0.1:9099/emulator/v1/projects/demo-finito/oobCodes'
);
assert.equal(oobResponse.ok, true, 'could not read Auth emulator verification code');
const { oobCodes = [] } = await oobResponse.json();
const verificationCode = oobCodes.find(
  (item) => item.email === firstUser.email && item.requestType === 'VERIFY_EMAIL'
);
assert.ok(verificationCode?.oobCode, 'Auth emulator did not issue a verification code');
const updateVerification = await fetch(
  'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:update?key=demo-api-key',
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      oobCode: verificationCode.oobCode,
      returnSecureToken: true,
    }),
  }
);
assert.equal(
  updateVerification.ok,
  true,
  `could not verify Storage test user: ${await updateVerification.text()}`
);
await reload(firstUser);
await firstUser.getIdToken(true);
assert.equal(firstUser.emailVerified, true, 'test account email verification');
assert.equal(
  (await getIdTokenResult(firstUser)).claims.email_verified,
  true,
  'test token email_verified claim'
);
const ownPath = `puzzles/${firstUser.uid}/owned.png`;
await uploadBytes(ref(storage, ownPath), Buffer.from('image'), {
  contentType: 'image/png',
});
const protectedPath = `puzzles/${firstUser.uid}/protected.png`;
await uploadBytes(ref(storage, protectedPath), Buffer.from('image'), {
  contentType: 'image/png',
});
await deleteObject(ref(storage, ownPath));
console.log('PASS owner-scoped image upload');

await expectDenied(
  () =>
    uploadBytes(
      ref(storage, `puzzles/${firstUser.uid}/not-image.bin`),
      Buffer.from('not image'),
      { contentType: 'application/octet-stream' }
    ),
  'non-image content type is rejected'
);
await expectDenied(
  () =>
    uploadBytes(
      ref(storage, `puzzles/${firstUser.uid}/too-large.png`),
      Buffer.alloc(5 * 1024 * 1024 + 1),
      { contentType: 'image/png' }
    ),
  'oversized upload is rejected'
);
console.log('PASS upload type and size checks');

await signOut(auth);
await signInAnonymously(auth);
await expectDenied(
  () =>
    uploadBytes(
      ref(storage, `puzzles/${auth.currentUser.uid}/unverified.png`),
      Buffer.from('image'),
      { contentType: 'image/png' }
    ),
  'unverified user cannot upload'
);
await signOut(auth);
await expectDenied(
  () =>
    uploadBytes(
      ref(storage, `puzzles/${firstUser.uid}/anonymous.png`),
      Buffer.from('image'),
      { contentType: 'image/png' }
    ),
  'anonymous user cannot upload'
);

await signInAnonymously(auth);
await expectDenied(
  () => deleteObject(ref(storage, protectedPath)),
  'another user cannot delete owner image'
);
await signOut(auth);

await expectDenied(
  () => deleteObject(ref(storage, protectedPath)),
  'anonymous user cannot delete owner image'
);
await signOut(auth);
await deleteApp(app);
console.log('PASS authentication and owner-scoped image deletion');
