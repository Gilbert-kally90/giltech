// Browser-side Firebase setup with offline support.
// Firestore keeps a local copy in the browser (IndexedDB) and queues writes while
// offline, then sends them when the connection returns. This is the offline mode
// for assessment: download the test while online, answer offline, sync later.
//
// Put the web config from Firebase console > Project settings > Your apps in
// NEXT_PUBLIC_FIREBASE_* environment variables. These values are not secret.
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, getFirestore,
} from 'firebase/firestore';

// Trimmed and stripped of stray quotes, so a value pasted with a space, line break
// or quote marks in Vercel still works.
const clean = (v?: string) => v?.trim().replace(/^["']|["',]$/g, '').trim() || undefined;
const config = {
  apiKey: clean(process.env.NEXT_PUBLIC_FIREBASE_API_KEY),
  authDomain: clean(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN),
  projectId: clean(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID),
  appId: clean(process.env.NEXT_PUBLIC_FIREBASE_APP_ID),
};

// False when the NEXT_PUBLIC_FIREBASE_ variables were missing at build time
// (they are built into the page, so adding them in Vercel needs a redeploy).
export const firebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);

const isNew = !getApps().length;
export const app = isNew ? initializeApp(config) : getApps()[0];
// The offline cache exists only in the browser; during server rendering use the plain client.
export const db = isNew && typeof window !== 'undefined'
  ? initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
  : getFirestore(app);
export const auth = getAuth(app);

// Learners: sign in anonymously, then call /api/join with class code + PIN.
export async function joinClass(joinCode: string, pin: string) {
  const cred = auth.currentUser ? { user: auth.currentUser } : await signInAnonymously(auth);
  const token = await cred.user.getIdToken();
  const res = await fetch('/api/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ joinCode, pin }),
  });
  if (!res.ok) throw new Error((await res.json()).error || 'Could not join');
  return res.json() as Promise<{ classId: string; learnerPid: string; firstName: string | null }>;
}
