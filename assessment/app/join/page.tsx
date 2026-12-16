'use client';
// Learner entry: class join code + personal PIN, then a list of open tests.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, joinClass } from '../../lib/firebaseClient';
import { getSession, listAssignments, type LearnerSession } from '../../lib/playerData';
import type { Assignment } from '../../lib/types';
import s from '../../components/player/player.module.css';

type Open = Assignment & { id: string };

export default function JoinPage() {
  const [session, setSession] = useState<LearnerSession | null>(null);
  const [checking, setChecking] = useState(true);
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tests, setTests] = useState<Open[] | null>(null);

  useEffect(() => onAuthStateChanged(auth, async user => {
    if (user) setSession(await getSession());
    setChecking(false);
  }), []);

  useEffect(() => {
    if (!session) return;
    listAssignments(session.classId).then(setTests).catch(() => setTests([]));
  }, [session]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const r = await joinClass(code, pin);
      setSession({ classId: r.classId, learnerPid: r.learnerPid });
    } catch (err) {
      const code = (err as { code?: string }).code;
      setError(code ? `Could not join. Error code: ${code}` : err instanceof Error ? err.message : 'Could not join. Check the code and PIN.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={s.shell}>
      <main className={s.main}>
        {checking ? <p className={s.muted}>Loading…</p> : !session ? (
          <form className={s.card} onSubmit={submit}>
            <h1>Join your class</h1>
            <p className={s.muted}>Your teacher will give you the class code and your PIN.</p>
            <label className={s.field}>Class code
              <input value={code} onChange={e => setCode(e.target.value.toUpperCase())} autoCapitalize="characters"
                     autoComplete="off" required maxLength={10} />
            </label>
            <label className={s.field}>Your PIN
              <input value={pin} onChange={e => setPin(e.target.value)} inputMode="numeric" autoComplete="off"
                     required maxLength={8} type="password" />
            </label>
            {error && <p className={s.error} role="alert">{error}</p>}
            <button className={s.btnPrimary} disabled={busy || !code || !pin}>{busy ? 'Joining…' : 'Join'}</button>
          </form>
        ) : (
          <section className={s.card}>
            <h1>Your tests</h1>
            {tests === null && <p className={s.muted}>Loading…</p>}
            {tests?.length === 0 && <p className={s.muted}>No test is open right now. Ask your teacher.</p>}
            {tests && tests.length > 0 && (
              <ul className={s.list}>
                {tests.map(t => (
                  <li key={t.id}><Link href={`/test/${t.id}`}>{t.title ?? t.testCode}</Link></li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
