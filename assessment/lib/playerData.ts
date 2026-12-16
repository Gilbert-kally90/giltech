// Loads everything the test player needs. Firestore's offline cache keeps these
// documents, so a test opened once while online can be taken again offline.
import {
  collection, doc, getDoc, getDocs, query, where,
} from 'firebase/firestore';
import { db, auth } from './firebaseClient';
import type { Assignment, Item, Questionnaire, SavedLog, Test } from './types';

export interface LearnerSession { classId: string; learnerPid: string }

export async function getSession(): Promise<LearnerSession | null> {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  const snap = await getDoc(doc(db, 'learnerSessions', uid)).catch(() => null);
  return snap?.exists() ? (snap.data() as LearnerSession) : null;
}

export async function listAssignments(classId: string) {
  const snap = await getDocs(query(collection(db, 'assignments'), where('classId', '==', classId)));
  const now = new Date().toISOString();
  return snap.docs
    .map(d => ({ id: d.id, ...(d.data() as Assignment) }))
    .filter(a => (!a.opensAt || a.opensAt <= now) && (!a.closesAt || a.closesAt >= now));
}

export async function loadTestForAssignment(assignmentId: string) {
  const aSnap = await getDoc(doc(db, 'assignments', assignmentId));
  if (!aSnap.exists()) throw new Error('This test is not available.');
  const assignment = aSnap.data() as Assignment;

  const tSnap = await getDoc(doc(db, 'tests', assignment.testCode));
  if (!tSnap.exists()) throw new Error('Test not found.');
  const test = tSnap.data() as Test;

  // One query for all items of the test, then put them in the blueprint's order.
  const iSnap = await getDocs(query(collection(db, 'items'), where('test', '==', assignment.testCode)));
  const byCode = new Map(iSnap.docs.map(d => [d.id, d.data() as Item]));
  const items = test.itemCodes.map(c => byCode.get(c)).filter((x): x is Item => Boolean(x));

  let questionnaire: Questionnaire | null = null;
  if (test.questionnaireId) {
    const q = await getDoc(doc(db, 'questionnaires', test.questionnaireId));
    if (q.exists()) questionnaire = q.data() as Questionnaire;
  }
  return { assignment, test, items, questionnaire };
}

// Earlier answers, for resuming after a closed browser or a lost connection.
export async function loadPreviousLogs(attemptId: string) {
  const snap = await getDocs(collection(db, 'attempts', attemptId, 'itemLogs')).catch(() => null);
  const out: Record<string, SavedLog> = {};
  snap?.forEach(d => { out[d.id] = d.data() as SavedLog; });
  return out;
}
