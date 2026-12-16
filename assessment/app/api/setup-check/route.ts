// GET /api/setup-check
// Reports whether the three server settings in Vercel look right and whether the server
// can reach Firestore. Never returns the private key or any part of it.
import { adminDb } from '../../../lib/firebaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET() {
  const pid = (process.env.FIREBASE_PROJECT_ID ?? '').trim();
  const email = (process.env.FIREBASE_CLIENT_EMAIL ?? '').trim();
  const key = process.env.FIREBASE_PRIVATE_KEY ?? '';
  const checks = {
    FIREBASE_PROJECT_ID: !pid ? 'missing' : /^[a-z0-9-]{4,40}$/.test(pid) ? `looks right (${pid})` : `not valid: "${pid.slice(0, 40)}"`,
    FIREBASE_CLIENT_EMAIL: !email ? 'missing'
      : /^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/.test(email) ? `looks right (${email})`
      : `not valid: "${email.slice(0, 60)}" (should end with .iam.gserviceaccount.com)`,
    FIREBASE_PRIVATE_KEY: !key ? 'missing'
      : key.includes('BEGIN PRIVATE KEY') && key.includes('END PRIVATE KEY') ? `looks right (${key.length} characters)`
      : `not valid (${key.length} characters; it must include the BEGIN PRIVATE KEY and END PRIVATE KEY lines)`,
  };
  let firestore = 'not tried';
  try {
    const snap = await adminDb().collection('tests').limit(1).get();
    firestore = `connected (${snap.size ? 'item bank found' : 'no tests imported yet'})`;
  } catch (e) {
    firestore = `failed: ${e instanceof Error ? e.message.slice(0, 200) : 'unknown error'}`;
  }
  return Response.json({ checks, firestore });
}
