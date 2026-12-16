// POST /api/score
// Called by the learner's app right after submitting, or by a teacher to re-score.
// Answer keys are read here on the server, so learners never download them.
//
// Body: { "attemptId": "<assignmentId>_<uid>" }
// Header: Authorization: Bearer <ID token>
import { adminDb, uidFromRequest } from '../../../lib/firebaseAdmin';
import { scoreAttempt, type ItemKey, type ItemLog } from '../../../lib/scoring';

export async function POST(req: Request) {
  const uid = await uidFromRequest(req);
  if (!uid) return Response.json({ error: 'Not signed in' }, { status: 401 });
  const db = adminDb();

  const { attemptId } = await req.json().catch(() => ({}));
  if (!attemptId) return Response.json({ error: 'attemptId is required' }, { status: 400 });

  const attemptSnap = await db.doc(`attempts/${attemptId}`).get();
  if (!attemptSnap.exists) return Response.json({ error: 'Attempt not found' }, { status: 404 });
  const attempt = attemptSnap.data()!;

  // Allowed: the learner who owns the attempt, the class teacher, or an admin.
  let allowed = attempt.uid === uid;
  if (!allowed) {
    const user = await db.doc(`users/${uid}`).get();
    const role = user.get('role');
    if (role === 'admin') allowed = true;
    if (role === 'teacher') {
      const cls = await db.doc(`classes/${attempt.classId}`).get();
      allowed = cls.get('teacherUid') === uid;
    }
  }
  if (!allowed) return Response.json({ error: 'Not allowed' }, { status: 403 });
  if (!attempt.submittedAt) return Response.json({ error: 'Attempt not submitted yet' }, { status: 409 });

  const assignment = (await db.doc(`assignments/${attempt.assignmentId}`).get()).data();
  if (!assignment) return Response.json({ error: 'Assignment not found' }, { status: 404 });
  const test = (await db.doc(`tests/${assignment.testCode}`).get()).data();
  if (!test) return Response.json({ error: 'Test not found' }, { status: 404 });

  const itemCodes: string[] = test.itemCodes;
  const keyRefs = itemCodes.map(c => db.doc(`itemKeys/${c}`));
  const keySnaps = await db.getAll(...keyRefs);
  const keysByItem: Record<string, ItemKey> = {};
  keySnaps.forEach(s => { if (s.exists) keysByItem[s.id] = s.data() as ItemKey; });

  const logs = await attemptSnap.ref.collection('itemLogs').get();
  const answersByItem: Record<string, ItemLog> = {};
  logs.forEach(d => { answersByItem[d.id] = d.data() as ItemLog; });

  const result = scoreAttempt(itemCodes, keysByItem, answersByItem);
  await db.doc(`scores/${attemptId}`).set({
    attemptId,
    uid: attempt.uid,
    learnerPid: attempt.learnerPid,
    classId: attempt.classId,
    teacherUid: assignment.teacherUid,
    assignmentId: attempt.assignmentId,
    testCode: assignment.testCode,
    total: result.total,
    max: result.max,
    byItem: result.byItem,
    scoredAt: new Date().toISOString(),
  });

  // The learner sees only the total; teachers read the full scores document.
  return Response.json({ total: result.total, max: result.max });
}
