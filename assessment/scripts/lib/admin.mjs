// Shared Firebase Admin setup for the command-line scripts.
// Needs a service-account key file. Point to it with:
//   export GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
// Never commit that file to Git.
import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

if (!getApps().length) {
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    console.error('Set GOOGLE_APPLICATION_CREDENTIALS to your service-account JSON file first.');
    process.exit(1);
  }
  initializeApp({ credential: applicationDefault() });
}

export const db = getFirestore();
export const auth = getAuth();

// Firestore allows at most 500 writes per batch.
export async function commitInChunks(writes, size = 400) {
  let done = 0;
  for (let i = 0; i < writes.length; i += size) {
    const batch = db.batch();
    for (const w of writes.slice(i, i + size)) batch.set(w.ref, w.data, w.options || {});
    await batch.commit();
    done += Math.min(size, writes.length - i);
  }
  return done;
}
