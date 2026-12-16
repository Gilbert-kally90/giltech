// POST /api/join
// A learner signs in anonymously in the browser, then sends the class join code and
// their personal PIN (set by the teacher on the roster). If both match, the server
// links the anonymous account to that learner by writing learnerSessions/{uid}.
//
// Body: { "joinCode": "ABC123", "pin": "4821" }
// Header: Authorization: Bearer <ID token of the anonymous user>
import { adminDb, uidFromRequest } from '../../../lib/firebaseAdmin';
import { pinHash } from '../../../lib/pin';

export async function POST(req: Request) {
  const uid = await uidFromRequest(req);
  if (!uid) return Response.json({ error: 'Not signed in' }, { status: 401 });
  const db = adminDb();

  const body = await req.json().catch(() => ({}));
  const joinCode = String(body.joinCode || '').trim().toUpperCase();
  const pin = String(body.pin || '').trim();
  if (!joinCode || !pin) return Response.json({ error: 'Join code and PIN are required' }, { status: 400 });

  const classes = await db.collection('classes').where('joinCode', '==', joinCode).limit(1).get();
  if (classes.empty) return Response.json({ error: 'Class not found' }, { status: 404 });
  const classDoc = classes.docs[0];

  const learners = await classDoc.ref.collection('learners')
    .where('pinHash', '==', pinHash(classDoc.id, pin)).limit(1).get();
  if (learners.empty) return Response.json({ error: 'PIN not recognised' }, { status: 403 });
  const learner = learners.docs[0];

  // Refuse if there is no consent on file for this learner.
  const consent = await classDoc.ref.collection('consents').doc(learner.id).get();
  if (!consent.exists || consent.get('withdrawnAt')) {
    return Response.json({ error: 'No parental consent on file' }, { status: 403 });
  }

  await db.doc(`learnerSessions/${uid}`).set({
    classId: classDoc.id,
    learnerPid: learner.id,
    createdAt: new Date().toISOString(),
  });

  return Response.json({ classId: classDoc.id, learnerPid: learner.id, firstName: learner.get('displayName') ?? null });
}
