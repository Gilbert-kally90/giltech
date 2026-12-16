// Firestore reads and writes for the teacher pages. Every list query filters on
// teacherUid, which the security rules require.
import {
  addDoc, collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where,
} from 'firebase/firestore';
import { db, auth } from './firebaseClient';
import type { Assignment, SavedLog, Test } from './types';

export interface ClassDoc { id: string; name: string; school?: string; grade?: string; joinCode: string; teacherUid: string }
export interface Learner { id: string; displayName: string; pinHash: string }
export interface Consent {
  guardianName: string; teachingUse: boolean; researchUse: boolean;
  method: string; date: string; recordedBy?: string; withdrawnAt?: string | null;
}
export interface AttemptDoc {
  id: string; learnerPid: string; uid: string; assignmentId: string;
  startedAt?: { toDate(): Date }; submittedAt?: { toDate(): Date }; itemsDone?: number;
}
export interface ScoreDoc {
  id: string; learnerPid: string; total: number; max: number;
  byItem: Record<string, { score: number; max: number; parts: { partNo: number; answer: string | null; correct: boolean; points: number }[] }>;
}

const uid = () => {
  const u = auth.currentUser?.uid;
  if (!u) throw new Error('Not signed in');
  return u;
};

// ---------- PINs ----------
// Same result as web/lib/pin.ts on the server: sha256("<classId>:<pin>") as hex.
export async function pinHash(classId: string, pin: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${classId}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function randomInt(max: number) {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] % max;
}

// 4-digit PIN not already used in this class.
async function newPin(classId: string, usedHashes: Set<string>) {
  for (let tries = 0; tries < 200; tries++) {
    const pin = String(1000 + randomInt(9000));
    const h = await pinHash(classId, pin);
    if (!usedHashes.has(h)) { usedHashes.add(h); return { pin, hash: h }; }
  }
  throw new Error('Could not make a unique PIN');
}

// No 0/O, 1/I/L, so codes are easy to read off a board.
function newJoinCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 6 }, () => chars[randomInt(chars.length)]).join('');
}

// ---------- Classes ----------
export async function listMyClasses(): Promise<ClassDoc[]> {
  const snap = await getDocs(query(collection(db, 'classes'), where('teacherUid', '==', uid())));
  return snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<ClassDoc, 'id'>) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function createClass(name: string, school: string, grade: string) {
  const ref = await addDoc(collection(db, 'classes'), {
    name, school, grade, joinCode: newJoinCode(), teacherUid: uid(), createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function getClass(classId: string): Promise<ClassDoc> {
  const snap = await getDoc(doc(db, 'classes', classId));
  if (!snap.exists()) throw new Error('Class not found');
  return { id: snap.id, ...(snap.data() as Omit<ClassDoc, 'id'>) };
}

// ---------- Roster ----------
export async function listLearners(classId: string): Promise<Learner[]> {
  const snap = await getDocs(collection(db, 'classes', classId, 'learners'));
  return snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Learner, 'id'>) }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

// Adds learners and returns their PINs. PINs are shown once; only hashes are stored.
export async function addLearners(classId: string, names: string[], existing: Learner[]) {
  const used = new Set(existing.map(l => l.pinHash));
  const out: { id: string; displayName: string; pin: string }[] = [];
  for (const raw of names) {
    const displayName = raw.trim();
    if (!displayName) continue;
    const { pin, hash } = await newPin(classId, used);
    const ref = await addDoc(collection(db, 'classes', classId, 'learners'), {
      displayName, pinHash: hash, createdAt: serverTimestamp(),
    });
    out.push({ id: ref.id, displayName, pin });
  }
  return out;
}

export async function resetPin(classId: string, learner: Learner, all: Learner[]) {
  const used = new Set(all.filter(l => l.id !== learner.id).map(l => l.pinHash));
  const { pin, hash } = await newPin(classId, used);
  await updateDoc(doc(db, 'classes', classId, 'learners', learner.id), { pinHash: hash });
  return pin;
}

// ---------- Consent ----------
export async function listConsents(classId: string): Promise<Record<string, Consent>> {
  const snap = await getDocs(collection(db, 'classes', classId, 'consents'));
  return Object.fromEntries(snap.docs.map(d => [d.id, d.data() as Consent]));
}

export async function saveConsent(classId: string, learnerPid: string, c: Omit<Consent, 'recordedBy'>) {
  await setDoc(doc(db, 'classes', classId, 'consents', learnerPid), {
    ...c, recordedBy: uid(), withdrawnAt: c.withdrawnAt ?? null, updatedAt: serverTimestamp(),
  });
}

export async function withdrawConsent(classId: string, learnerPid: string) {
  await updateDoc(doc(db, 'classes', classId, 'consents', learnerPid), { withdrawnAt: new Date().toISOString() });
}

// ---------- Tests and assignments ----------
export async function getTest(code: string): Promise<Test> {
  const snap = await getDoc(doc(db, 'tests', code));
  if (!snap.exists()) throw new Error('Test not found');
  return snap.data() as Test;
}

export async function listTests(): Promise<Test[]> {
  const snap = await getDocs(collection(db, 'tests'));
  return snap.docs.map(d => d.data() as Test);
}

export async function listAssignments(classId: string) {
  const snap = await getDocs(query(collection(db, 'assignments'),
    where('teacherUid', '==', uid()), where('classId', '==', classId)));
  return snap.docs.map(d => ({ id: d.id, ...(d.data() as Assignment) }))
    .sort((a, b) => (b.opensAt ?? '').localeCompare(a.opensAt ?? ''));
}

export async function createAssignment(a: Omit<Assignment, 'teacherUid'>) {
  const ref = await addDoc(collection(db, 'assignments'), { ...a, teacherUid: uid(), createdAt: serverTimestamp() });
  return ref.id;
}

export async function getAssignment(id: string) {
  const snap = await getDoc(doc(db, 'assignments', id));
  if (!snap.exists()) throw new Error('Assignment not found');
  return { id: snap.id, ...(snap.data() as Assignment) };
}

// ---------- Results ----------
export async function listAttempts(assignmentId: string): Promise<AttemptDoc[]> {
  const snap = await getDocs(query(collection(db, 'attempts'),
    where('teacherUid', '==', uid()), where('assignmentId', '==', assignmentId)));
  return snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<AttemptDoc, 'id'>) }));
}

export async function listScores(assignmentId: string): Promise<ScoreDoc[]> {
  const snap = await getDocs(query(collection(db, 'scores'),
    where('teacherUid', '==', uid()), where('assignmentId', '==', assignmentId)));
  return snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<ScoreDoc, 'id'>) }));
}

export async function scoreOnServer(attemptId: string) {
  const token = await auth.currentUser!.getIdToken();
  const res = await fetch('/api/score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ attemptId }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Scoring failed');
}

// About one read per item per learner. A class of 40 on a 50-item test is about 2,000 reads.
export async function loadItemLogs(attemptId: string): Promise<Record<string, SavedLog>> {
  const snap = await getDocs(collection(db, 'attempts', attemptId, 'itemLogs'));
  return Object.fromEntries(snap.docs.map(d => [d.id, d.data() as SavedLog]));
}

// ---------- CSV ----------
export function toCsv(rows: (string | number | boolean | null | undefined)[][]) {
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n');
}

export function download(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
