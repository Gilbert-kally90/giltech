// Give an account a role. Run once for yourself as admin, then for each teacher.
//
// Usage:
//   node scripts/set-role.mjs you@example.com admin
//   node scripts/set-role.mjs teacher@school.ac.ke teacher
//
// The person must already have signed in once (email and password) so the account exists.
import { db, auth } from './lib/admin.mjs';

const [email, role] = process.argv.slice(2);
if (!email || !['admin', 'teacher'].includes(role)) {
  console.error('Usage: node scripts/set-role.mjs <email> <admin|teacher>');
  process.exit(1);
}
const user = await auth.getUserByEmail(email);
await db.doc(`users/${user.uid}`).set({ email, role, updatedAt: new Date().toISOString() }, { merge: true });
console.log(`${email} is now ${role} (uid ${user.uid}).`);
