'use client';
// Shows a sign-in form until a teacher or admin is signed in, then renders the page.
import { useEffect, useState, type ReactNode } from 'react';
import {
  createUserWithEmailAndPassword, onAuthStateChanged, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut, type User,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, firebaseConfigured } from '../../lib/firebaseClient';
import s from './teacher.module.css';

type State = { kind: 'loading' } | { kind: 'out' } | { kind: 'noRole'; user: User } | { kind: 'ok'; user: User; role: string };

export default function StaffGate({ children, adminOnly = false }: { children: (role: string) => ReactNode; adminOnly?: boolean }) {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => onAuthStateChanged(auth, async user => {
    if (!user || user.isAnonymous) { setState({ kind: 'out' }); return; }
    const snap = await getDoc(doc(db, 'users', user.uid)).catch(() => null);
    const role = snap?.exists() ? String(snap.get('role')) : null;
    setState(role === 'teacher' || role === 'admin' ? { kind: 'ok', user, role } : { kind: 'noRole', user });
  }), []);

  if (state.kind === 'loading') return <div className={s.page}><p className={s.muted}>Loading…</p></div>;
  if (state.kind === 'out') return <SignIn />;
  if (state.kind === 'noRole') return <RequestAccess user={state.user} />;
  if (adminOnly && state.role !== 'admin') return (
    <div className={s.page}><section className={`${s.panel} ${s.narrow}`}><h1>Admins only</h1>
      <p>This page is for the platform administrator.</p><a href="/teacher">Back to my classes</a></section></div>
  );
  return (
    <div className={s.page}>
      <header className={s.header}>
        <a href="/teacher" className={s.brand}>Gilly Tech · Teacher</a>
        <span className={s.muted}>
          {state.role === 'admin' && <><a href="/admin" className={s.brand}>Admin</a> · </>}
          {state.user.email} <button className={s.linkBtn} onClick={() => signOut(auth)}>Sign out</button>
        </span>
      </header>
      {children(state.role)}
    </div>
  );
}

// A new account asks the administrator for teacher access; the admin approves it at /admin.
function RequestAccess({ user }: { user: User }) {
  const [sent, setSent] = useState<boolean | null>(null);
  const [name, setName] = useState('');
  const [school, setSchool] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getDoc(doc(db, 'accessRequests', user.uid)).then(d => setSent(d.exists())).catch(() => setSent(false));
  }, [user.uid]);

  async function send(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      await setDoc(doc(db, 'accessRequests', user.uid), {
        email: user.email, name: name.trim(), school: school.trim(), requestedAt: new Date().toISOString(),
      });
      setSent(true);
    } finally { setBusy(false); }
  }

  return (
    <div className={s.page}>
      <section className={`${s.panel} ${s.narrow}`}>
        <h1>Teacher access</h1>
        <p>You are signed in as {user.email}.</p>
        {sent === null ? <p className={s.muted}>Checking…</p> : sent ? (
          <p className={s.note}>Your request has been sent. You can use this page as soon as the administrator approves it; reload the page to check.</p>
        ) : (
          <form className={s.form} onSubmit={send}>
            <label className={s.field}>Your name<input value={name} onChange={e => setName(e.target.value)} required /></label>
            <label className={s.field}>School<input value={school} onChange={e => setSchool(e.target.value)} required /></label>
            <button className={s.btnPrimary} disabled={busy}>{busy ? 'Sending…' : 'Request teacher access'}</button>
          </form>
        )}
        <p className={s.small}><button className={s.linkBtn} onClick={() => signOut(auth)}>Sign out</button></p>
      </section>
    </div>
  );
}

// Plain-language messages for Firebase sign-in errors. Unknown errors show their code,
// so a setup problem can be diagnosed from a screenshot.
function authMessage(err: unknown): string {
  const code = (err as { code?: string }).code ?? '';
  const msg = (err as { message?: string }).message ?? '';
  if (!firebaseConfigured) return 'This site is missing its Firebase settings. In Vercel, add the NEXT_PUBLIC_FIREBASE_ variables, then redeploy. (setup/missing-config)';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) return 'Email or password is not correct.';
  if (code.includes('email-already-in-use')) return 'An account with this email already exists. Sign in instead.';
  if (code.includes('weak-password')) return 'Use a password of at least 8 characters.';
  if (code.includes('invalid-email')) return 'That email address does not look right.';
  if (code.includes('operation-not-allowed')) return 'Email/Password sign-in is not switched on in Firebase (Authentication > Sign-in method). (' + code + ')';
  if (code.includes('api-key') || msg.includes('api-key')) return 'The Firebase API key in Vercel is wrong or missing. Check NEXT_PUBLIC_FIREBASE_API_KEY, then redeploy. (' + (code || 'api-key') + ')';
  if (code.includes('unauthorized-domain')) return 'This web address is not authorised in Firebase (Authentication > Settings > Authorized domains). (' + code + ')';
  if (code.includes('network-request-failed')) return 'No connection to Firebase. Check the internet connection and try again. (' + code + ')';
  if (code.includes('too-many-requests')) return 'Too many attempts. Wait a few minutes and try again.';
  return 'Could not sign in. Error code: ' + (code || msg || 'unknown');
}

function SignIn() {
  const [mode, setMode] = useState<'in' | 'new'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      if (mode === 'in') await signInWithEmailAndPassword(auth, email, password);
      else await createUserWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setMsg(authMessage(err));
    } finally { setBusy(false); }
  }

  async function reset() {
    if (!email) { setMsg('Type your email first.'); return; }
    await sendPasswordResetEmail(auth, email).catch(() => null);
    setMsg('If the account exists, a reset link has been sent to that email.');
  }

  return (
    <div className={s.page}>
      <form className={`${s.panel} ${s.narrow}`} onSubmit={submit}>
        <h1>{mode === 'in' ? 'Teacher sign in' : 'Create teacher account'}</h1>
        <label className={s.field}>Email
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label className={s.field}>Password
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8}
                 autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
        </label>
        {msg && <p className={s.note} role="alert">{msg}</p>}
        <button className={s.btnPrimary} disabled={busy}>{mode === 'in' ? 'Sign in' : 'Create account'}</button>
        <p className={s.small}>
          {mode === 'in'
            ? <>No account? <button type="button" className={s.linkBtn} onClick={() => setMode('new')}>Create one</button> · <button type="button" className={s.linkBtn} onClick={reset}>Forgot password</button></>
            : <>Have an account? <button type="button" className={s.linkBtn} onClick={() => setMode('in')}>Sign in</button></>}
        </p>
      </form>
    </div>
  );
}
