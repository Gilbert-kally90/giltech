// Load the item-bank seed into Firestore.
//
// Usage:
//   node scripts/import-items.mjs data/gillytech_item_bank_seed.json            (writes)
//   node scripts/import-items.mjs data/gillytech_item_bank_seed.json --dry-run  (only prints what it would write)
//
// Writes (about 105 documents, well inside the Spark plan's 20,000 writes a day):
//   tests/{SR|DR}                    test blueprint
//   items/{itemCode}                 content learners see (NO answer keys)
//   items/{itemCode}/versions/1      frozen copy of version 1
//   itemKeys/{itemCode}              answer keys and review notes (staff only)
//   questionnaires/background        background questionnaire
import { readFileSync } from 'node:fs';
import { buildDocs } from './lib/transform.mjs';

const [file, flag] = process.argv.slice(2);
if (!file) {
  console.error('Usage: node scripts/import-items.mjs <seed.json> [--dry-run]');
  process.exit(1);
}
const seed = JSON.parse(readFileSync(file, 'utf8'));
const docs = buildDocs(seed);

console.log(`Tests: ${docs.tests.length}, items: ${docs.items.length}, keys: ${docs.keys.length}, questionnaires: ${docs.questionnaires.length}`);

if (flag === '--dry-run') {
  const it = docs.items[0];
  console.log('\nExample item document (what learners can read):');
  console.log(JSON.stringify(it.data, null, 2).slice(0, 1200));
  console.log('\nExample key document (staff only):');
  console.log(JSON.stringify(docs.keys[0].data, null, 2));
  process.exit(0);
}

const { db, commitInChunks } = await import('./lib/admin.mjs');
const writes = [
  ...docs.tests.map(d => ({ ref: db.doc(`tests/${d.id}`), data: d.data })),
  ...docs.items.map(d => ({ ref: db.doc(`items/${d.id}`), data: d.data })),
  ...docs.items.map(d => ({ ref: db.doc(`items/${d.id}/versions/${d.data.version}`), data: d.data })),
  ...docs.keys.map(d => ({ ref: db.doc(`itemKeys/${d.id}`), data: d.data })),
  ...docs.questionnaires.map(d => ({ ref: db.doc(`questionnaires/${d.id}`), data: d.data })),
];
const n = await commitInChunks(writes);
console.log(`Done: ${n} documents written.`);
