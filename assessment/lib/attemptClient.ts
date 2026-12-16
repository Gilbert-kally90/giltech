// Assessment-mode helpers for the learner's browser.
//
// Write budget (Spark plan: 20,000 writes a day):
//   start attempt 1 + one itemLog per item visit (about 50) + submit 1 = about 52 writes per learner
//   a class of 40 learners                                              = about 2,100 writes
// So roughly 9 classes of 40 can take a 50-item test on the same day.
// Events are collected in memory and saved once when the learner leaves the item.
import { doc, setDoc, updateDoc, serverTimestamp, getDoc } from 'firebase/firestore';
import { db, auth } from './firebaseClient';
import type { SavedLog } from './types';

export type EventType =
  | 'item_enter' | 'item_leave' | 'answer_change' | 'reasoning_edit' | 'stimulus_open' | 'focus_lost';

export interface ProcessEvent { t: number; type: EventType | string; part?: number; value?: string | null; prev?: string | null; extra?: string }

const MAX_EVENTS = 500;   // the security rules refuse more than 500 events per item

export function attemptIdFor(assignmentId: string) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  return `${assignmentId}_${uid}`;
}

export async function startAttempt(assignmentId: string, classId: string, learnerPid: string, teacherUid: string) {
  const id = attemptIdFor(assignmentId);
  const ref = doc(db, 'attempts', id);
  const existing = await getDoc(ref).catch(() => null);
  if (existing?.exists()) return { id, submitted: Boolean(existing.get('submittedAt')) };
  await setDoc(ref, {
    assignmentId, classId, learnerPid, teacherUid,
    uid: auth.currentUser!.uid,
    startedAt: serverTimestamp(),
    clientStartedAt: Date.now(),
    wasOffline: typeof navigator !== 'undefined' ? !navigator.onLine : false,
  });
  return { id, submitted: false };
}

// Holds one item's answers and events. Created on each visit; carries earlier visits
// forward so a revisit adds to the event history instead of replacing it.
export class ItemRecorder {
  private events: ProcessEvent[];
  answers: (string | null)[];
  reasoning: string | null;

  constructor(
    private attemptId: string,
    private itemCode: string,
    private itemVersion: number,
    partCount: number,
    previous?: Partial<SavedLog> | null,
  ) {
    this.answers = previous?.answers?.length ? [...previous.answers] : Array(partCount).fill(null);
    this.reasoning = previous?.reasoningText ?? null;
    this.events = previous?.events ? [...previous.events] : [];
    this.log('item_enter');
  }

  log(type: EventType | string, data: Omit<ProcessEvent, 't' | 'type'> = {}) {
    if (this.events.length < MAX_EVENTS - 1) this.events.push({ t: Date.now(), type, ...data });
  }

  setAnswer(part: number, value: string | null) {
    this.log('answer_change', { part: part + 1, value, prev: this.answers[part] ?? null });
    this.answers[part] = value;
  }

  setReasoning(text: string) {
    this.reasoning = text;
  }

  // One write. Offline, Firestore keeps it in the local queue and syncs later.
  async save(direction: 'next' | 'back' | 'jump' | 'submit'): Promise<SavedLog> {
    if (this.reasoning !== null) this.log('reasoning_edit', { extra: String(this.reasoning.length) });
    this.events.push({ t: Date.now(), type: 'item_leave', extra: direction });
    const data: SavedLog = {
      answers: this.answers,
      reasoningText: this.reasoning,
      events: this.events.slice(-MAX_EVENTS) as SavedLog['events'],
      answeredAt: Date.now(),
      itemVersion: this.itemVersion,
    };
    const p = setDoc(doc(db, 'attempts', this.attemptId, 'itemLogs', this.itemCode), data);
    if (typeof navigator === 'undefined' || navigator.onLine) await p;
    return data;
  }
}

export async function submitAttempt(attemptId: string, itemsDone: number) {
  const p = updateDoc(doc(db, 'attempts', attemptId), { submittedAt: serverTimestamp(), itemsDone });
  if (typeof navigator !== 'undefined' && !navigator.onLine) return { queued: true as const };
  await p;
  const token = await auth.currentUser!.getIdToken();
  const res = await fetch('/api/score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ attemptId }),
  }).catch(() => null);
  return res?.ok ? (await res.json() as { total: number; max: number }) : { queued: true as const };
}
