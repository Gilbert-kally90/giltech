// Security-rules tests. Run on your own computer (needs Java):
//   npm install --save-dev firebase-tools @firebase/rules-unit-testing
//   npx firebase emulators:exec --only firestore "node tests/rules.test.mjs"
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment, assertFails, assertSucceeds,
} from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'gillytech-rules-test',
  firestore: { rules: readFileSync('firestore.rules', 'utf8') },
});

// Seed data with rules switched off.
await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  await setDoc(doc(db, 'users/teacher1'), { role: 'teacher' });
  await setDoc(doc(db, 'users/admin1'), { role: 'admin' });
  await setDoc(doc(db, 'classes/c1'), { teacherUid: 'teacher1', joinCode: 'ABC123' });
  await setDoc(doc(db, 'classes/c1/learners/p1'), { firstName: 'Amina', pinHash: 'x' });
  await setDoc(doc(db, 'learnerSessions/learnerA'), { classId: 'c1', learnerPid: 'p1' });
  await setDoc(doc(db, 'assignments/a1'), { classId: 'c1', teacherUid: 'teacher1', testCode: 'SR' });
  await setDoc(doc(db, 'assignments/a2'), { classId: 'c1', teacherUid: 'teacher1', testCode: 'DR' });
  await setDoc(doc(db, 'classes/c2'), { teacherUid: 'teacher2', joinCode: 'XYZ999' });
  await setDoc(doc(db, 'items/SR01'), { stem: 'x', parts: [] });
  await setDoc(doc(db, 'itemKeys/SR01'), { parts: [{ key: 'c' }] });
});

const learner = env.authenticatedContext('learnerA').firestore();
const stranger = env.authenticatedContext('learnerB').firestore();
const teacher = env.authenticatedContext('teacher1').firestore();
const anon = env.unauthenticatedContext().firestore();
const newTeacher = env.authenticatedContext('newT', { email: 'new@school.ac.ke' }).firestore();
const admin = env.authenticatedContext('admin1', { email: 'admin@x.org' }).firestore();

let passed = 0;
async function check(name, p) {
  try { await p; passed++; console.log('ok   ', name); }
  catch (e) { console.error('FAIL ', name, '-', e.message); process.exitCode = 1; }
}

await check('signed-out user cannot read items', assertFails(getDoc(doc(anon, 'items/SR01'))));
await check('signed-in user without a class cannot read items', assertFails(getDoc(doc(stranger, 'items/SR01'))));
await check('learner can read item content', assertSucceeds(getDoc(doc(learner, 'items/SR01'))));
await check('learner cannot read answer keys', assertFails(getDoc(doc(learner, 'itemKeys/SR01'))));
await check('teacher can read answer keys', assertSucceeds(getDoc(doc(teacher, 'itemKeys/SR01'))));
await check('learner cannot read the roster', assertFails(getDoc(doc(learner, 'classes/c1/learners/p1'))));
await check('learner cannot write own session', assertFails(setDoc(doc(learner, 'learnerSessions/learnerA'), { classId: 'c1', learnerPid: 'p9' })));

const attempt = { assignmentId: 'a1', classId: 'c1', learnerPid: 'p1', uid: 'learnerA', teacherUid: 'teacher1' };
await check('learner can start own attempt', assertSucceeds(setDoc(doc(learner, 'attempts/a1_learnerA'), attempt)));
await check('learner cannot start attempt as another learner', assertFails(setDoc(doc(learner, 'attempts/a1_learnerA2'), { ...attempt, learnerPid: 'p2' })));
await check('user without a session cannot start an attempt', assertFails(setDoc(doc(stranger, 'attempts/a1_learnerB'), { ...attempt, uid: 'learnerB' })));

const log = { answers: ['c'], reasoningText: null, events: [{ t: 1, type: 'item_enter' }], answeredAt: 1, itemVersion: 1 };
await check('learner can save an item log', assertSucceeds(setDoc(doc(learner, 'attempts/a1_learnerA/itemLogs/SR01'), log)));
await check('learner cannot add a score field to a log', assertFails(setDoc(doc(learner, 'attempts/a1_learnerA/itemLogs/SR02'), { ...log, score: 1 })));
await check('teacher can read the item log', assertSucceeds(getDoc(doc(teacher, 'attempts/a1_learnerA/itemLogs/SR01'))));
await check('stranger cannot read the attempt', assertFails(getDoc(doc(stranger, 'attempts/a1_learnerA'))));

await check('learner can submit', assertSucceeds(updateDoc(doc(learner, 'attempts/a1_learnerA'), { submittedAt: 123, itemsDone: 1 })));
await check('learner cannot change answers after submitting', assertFails(setDoc(doc(learner, 'attempts/a1_learnerA/itemLogs/SR01'), log)));
await check('learner cannot start attempt with a wrong teacherUid', assertFails(setDoc(doc(learner, 'attempts/a2_learnerA'), { ...attempt, assignmentId: 'a2', teacherUid: 'teacher2' })));
await check('teacher can list own classes', assertSucceeds(getDocs(query(collection(teacher, 'classes'), where('teacherUid', '==', 'teacher1')))));
await check('teacher cannot list all classes', assertFails(getDocs(collection(teacher, 'classes'))));
await check('teacher can list attempts of own assignment', assertSucceeds(getDocs(query(collection(teacher, 'attempts'), where('teacherUid', '==', 'teacher1'), where('assignmentId', '==', 'a1')))));
await check('learner can list assignments of own class', assertSucceeds(getDocs(query(collection(learner, 'assignments'), where('classId', '==', 'c1')))));
await check('learner cannot list assignments of another class', assertFails(getDocs(query(collection(learner, 'assignments'), where('classId', '==', 'c2')))));
await check('learner cannot write a score', assertFails(setDoc(doc(learner, 'scores/a1_learnerA'), { total: 99 })));

const req = { email: 'new@school.ac.ke', name: 'New Teacher', school: 'X', requestedAt: '2026-12-15' };
await check('new account can request access', assertSucceeds(setDoc(doc(newTeacher, 'accessRequests/newT'), req)));
await check('cannot request access with someone else\'s email', assertFails(setDoc(doc(newTeacher, 'accessRequests/newT'), { ...req, email: 'other@x.org' })));
await check('cannot request access for another uid', assertFails(setDoc(doc(newTeacher, 'accessRequests/someoneElse'), req)));
await check('new account cannot make itself a teacher', assertFails(setDoc(doc(newTeacher, 'users/newT'), { role: 'teacher' })));
await check('admin can list access requests', assertSucceeds(getDocs(collection(admin, 'accessRequests'))));
await check('teacher cannot list access requests', assertFails(getDocs(collection(teacher, 'accessRequests'))));
await check('admin can make a teacher', assertSucceeds(setDoc(doc(admin, 'users/newT'), { role: 'teacher', email: 'new@school.ac.ke' })));
await check('admin can write items', assertSucceeds(setDoc(doc(admin, 'items/SR99'), { stem: 'x', parts: [] })));
await check('teacher cannot write items', assertFails(setDoc(doc(teacher, 'items/SR98'), { stem: 'x', parts: [] })));

await env.cleanup();
console.log(`\n${passed} checks passed`);
