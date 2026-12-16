// Back up the whole database to one JSON file.
// The free Spark plan has no automatic backups, so run this weekly during the pilot
// and store the file somewhere safe and private (it contains learner data).
//
// Usage:
//   node scripts/backup-firestore.mjs            -> backups/firestore-YYYY-MM-DD.json
//
// Cost: one read per document. Stay under 50,000 reads a day (Spark plan).
import { mkdirSync, writeFileSync } from 'node:fs';
import { db } from './lib/admin.mjs';

let reads = 0;

async function dumpCollection(col) {
  const out = {};
  const snap = await col.get();
  reads += snap.size;
  for (const doc of snap.docs) {
    const sub = {};
    for (const c of await doc.ref.listCollections()) sub[c.id] = await dumpCollection(c);
    out[doc.id] = { data: doc.data(), ...(Object.keys(sub).length ? { subcollections: sub } : {}) };
  }
  return out;
}

const result = {};
for (const col of await db.listCollections()) result[col.id] = await dumpCollection(col);

mkdirSync('backups', { recursive: true });
const file = `backups/firestore-${new Date().toISOString().slice(0, 10)}.json`;
writeFileSync(file, JSON.stringify(result, null, 1));
console.log(`Saved ${file} (${reads} documents read).`);
