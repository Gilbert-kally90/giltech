// Browser-side Firebase setup with offline support.
// Firestore keeps a local copy in the browser (IndexedDB) and queues writes while
// offline, then sends them when the connection returns. This is the offline mode
// for assessment: download the test while online, answer offline, sync later.
//
// Put the web config from Firebase console > Project settings > Your apps in
// NEXT_PUBLIC_FIREBASE_* environment variables. These values are not secret.
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, signInAnonymously, type Auth } from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, getFirestore,
} from 'firebase/firestore';

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const isNew = !getApps().length;
export const app = isNew ? initializeApp(config) : getApps()[0];
// The offline cache exists only in the browser; during server rendering use the plain client.
export const db = isNew && typeof window !== 'undefined'
  ? initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
  : getFirestore(app);
// getAuth validates the API key immediately, so only create it in the browser.
// Auth is used only inside effects and event handlers, which never run during server rendering.
export const auth = (typeof window !== 'undefined' ? getAuth(app) : null) as unknown as Auth;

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
