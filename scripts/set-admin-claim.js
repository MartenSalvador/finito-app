import process from 'node:process';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const [uid, action = 'grant'] = process.argv.slice(2);
const projectId =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.GCLOUD_PROJECT ||
  'finito-app-f3a4c';

if (!uid || !['grant', 'revoke'].includes(action)) {
  throw new Error(
    'Usage: node scripts/set-admin-claim.js <firebase-auth-uid> [grant|revoke]'
  );
}

initializeApp({
  credential: applicationDefault(),
  projectId,
});

const auth = getAuth();
const user = await auth.getUser(uid);
const customClaims = { ...user.customClaims };

if (action === 'grant') {
  customClaims.admin = true;
} else {
  delete customClaims.admin;
}

await auth.setCustomUserClaims(uid, customClaims);
console.log(`Admin claim ${action === 'grant' ? 'granted to' : 'revoked for'} ${uid} in ${projectId}.`);
console.log('The user must sign out and back in for the updated claim to appear.');
