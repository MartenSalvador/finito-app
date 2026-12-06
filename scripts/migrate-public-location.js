import process from 'node:process';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { FieldPath, FieldValue, getFirestore } from 'firebase-admin/firestore';

const projectId =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.GCLOUD_PROJECT ||
  'finito-app-f3a4c';
const applyChanges = process.argv.includes('--apply');
const pageSize = 400;

initializeApp({
  credential: applicationDefault(),
  projectId,
});

const db = getFirestore();

async function migrateCollection(collectionName, coordinateFields = false) {
  let cursor = null;
  let scanned = 0;
  let changed = 0;

  while (true) {
    let pageQuery = db
      .collection(collectionName)
      .orderBy(FieldPath.documentId())
      .limit(pageSize);
    if (cursor) pageQuery = pageQuery.startAfter(cursor);
    const snapshot = await pageQuery.get();
    if (snapshot.empty) break;

    const batch = db.batch();
    let batchChanges = 0;
    for (const document of snapshot.docs) {
      const data = document.data();
      const updates = {};

      for (const field of [
        'cp',
        ...(coordinateFields ? [] : ['lat', 'lon', 'latBucket', 'lonBucket']),
      ]) {
        if (Object.prototype.hasOwnProperty.call(data, field)) {
          updates[field] = FieldValue.delete();
        }
      }

      if (coordinateFields) {
        const hasValidPair =
          typeof data.lat === 'number' &&
          Number.isFinite(data.lat) &&
          data.lat >= -90 &&
          data.lat <= 90 &&
          typeof data.lon === 'number' &&
          Number.isFinite(data.lon) &&
          data.lon >= -180 &&
          data.lon <= 180;

        if (hasValidPair) {
          updates.latBucket = Math.round(Number(data.lat.toFixed(2)) * 100);
          updates.lonBucket = Math.round(Number(data.lon.toFixed(2)) * 100);
        } else {
          updates.latBucket = FieldValue.delete();
          updates.lonBucket = FieldValue.delete();
        }

        for (const field of ['lat', 'lon']) {
          if (Object.prototype.hasOwnProperty.call(data, field)) {
            updates[field] = FieldValue.delete();
          }
        }
      }

      if (Object.keys(updates).length > 0) {
        changed += 1;
        batchChanges += 1;
        if (applyChanges) batch.update(document.ref, updates);
      }
    }

    if (applyChanges && batchChanges > 0) await batch.commit();
    scanned += snapshot.size;
    cursor = snapshot.docs[snapshot.docs.length - 1];
  }

  console.log(
    `${collectionName}: scanned ${scanned}, ${applyChanges ? 'updated' : 'would update'} ${changed}.`
  );
}

console.log(`Project: ${projectId}. Mode: ${applyChanges ? 'APPLY' : 'DRY RUN'}.`);
await migrateCollection('publicProfiles');
await migrateCollection('puzzles', true);
if (!applyChanges) {
  console.log('Re-run with --apply to write these changes.');
}
