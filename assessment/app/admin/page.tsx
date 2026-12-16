'use client';
// Admin: approve teacher access requests and import the item bank, all in the browser.
import { useCallback, useEffect, useState } from 'react';
import {
  collection, deleteDoc, doc, getCountFromServer, getDocs, query, where, writeBatch,
} from 'firebase/firestore';
import { db } from '../../lib/firebaseClient';
import { bankDocs, checkSeed, type BankDoc } from '../../lib/bankTransform';
import StaffGate from '../../components/teacher/StaffGate';
import s from '../../components/teacher/teacher.module.css';

export default function AdminPage() {
  return <StaffGate adminOnly>{() => <main className={s.main}><Requests /><Teachers /><ImportBank /></main>}</StaffGate>;
}

interface Req { id: string; email: string; name: string; school: string; requestedAt: string }

function Requests() {
  const [reqs, setReqs] = useState<Req[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => getDocs(collection(db, 'accessRequests'))
    .then(snap => setReqs(snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Req, 'id'>) }))))
    .catch(() => setReqs([])), []);
  useEffect(() => { void load(); }, [load]);

  async function approve(r: Req) {
    setBusy(r.id);
    const b = writeBatch(db);
    b.set(doc(db, 'users', r.id), { email: r.email, name: r.name, school: r.school, role: 'teacher', approvedAt: new Date().toISOString() });
    b.delete(doc(db, 'accessRequests', r.id));
    await b.commit();
    setBusy(null); await load();
  }
  async function decline(r: Req) {
    setBusy(r.id);
    await deleteDoc(doc(db, 'accessRequests', r.id));
    setBusy(null); await load();
  }

  return (
    <section className={s.panel}>
      <h1>Admin</h1>
      <h2>Teacher access requests</h2>
      {reqs === null ? <p className={s.muted}>Loading…</p> : reqs.length === 0 ? <p className={s.muted}>No requests waiting.</p> : (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead><tr><th>Name</th><th>Email</th><th>School</th><th>Requested</th><th></th></tr></thead>
            <tbody>
              {reqs.map(r => (
                <tr key={r.id}>
                  <td>{r.name}</td><td>{r.email}</td><td>{r.school}</td><td>{r.requestedAt?.slice(0, 10)}</td>
                  <td className={s.actions}>
                    <button className={s.btnSmall} disabled={busy === r.id} onClick={() => approve(r)}>Approve</button>
                    <button className={s.btnSmall} disabled={busy === r.id} onClick={() => decline(r)}>Decline</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={s.small}>Only approve people you know. A teacher can see the answer keys and the results of their own classes.</p>
    </section>
  );
}

function Teachers() {
  const [list, setList] = useState<{ id: string; email: string; name?: string; school?: string; role: string }[] | null>(null);
  useEffect(() => {
    getDocs(query(collection(db, 'users'), where('role', 'in', ['teacher', 'admin'])))
      .then(snap => setList(snap.docs.map(d => ({ id: d.id, ...(d.data() as { email: string; role: string }) }))))
      .catch(() => setList([]));
  }, []);
  return (
    <section className={s.panel}>
      <h2>Staff accounts</h2>
      {list === null ? <p className={s.muted}>Loading…</p> : (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead><tr><th>Email</th><th>Name</th><th>School</th><th>Role</th></tr></thead>
            <tbody>{list.map(u => <tr key={u.id}><td>{u.email}</td><td>{u.name ?? ''}</td><td>{u.school ?? ''}</td><td>{u.role}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ImportBank() {
  const [docs, setDocs] = useState<BankDoc[] | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [inBank, setInBank] = useState<number | null>(null);

  const count = useCallback(() => getCountFromServer(collection(db, 'items'))
    .then(c => setInBank(c.data().count)).catch(() => setInBank(null)), []);
  useEffect(() => { void count(); }, [count]);

  async function pick(file: File | undefined) {
    setDocs(null); setSummary(null); setError(null); setProgress(null);
    if (!file) return;
    try {
      const seed = checkSeed(JSON.parse(await file.text()));
      const d = bankDocs(seed);
      setDocs(d);
      setSummary(`${seed.tests.length} tests (${seed.tests.map(t => `${t.name}: ${t.item_codes.length} items, ${t.max_score} points`).join('; ')}), `
        + `${seed.items.length} items, ${seed.background_questionnaire ? 'a background questionnaire' : 'no questionnaire'}. `
        + `${d.length} documents will be written.`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not read the file.'); }
  }

  async function run() {
    if (!docs) return;
    setError(null);
    try {
      for (let i = 0; i < docs.length; i += 400) {
        const b = writeBatch(db);
        for (const d of docs.slice(i, i + 400)) b.set(doc(db, d.path), d.data);
        await b.commit();
        setProgress(`Written ${Math.min(i + 400, docs.length)} of ${docs.length}`);
      }
      setProgress(`Done: ${docs.length} documents written.`);
      setDocs(null);
      await count();
    } catch { setError('The import stopped. Check that your account is admin and the rules are published, then try again.'); }
  }

  return (
    <section className={s.panel}>
      <h2>Item bank</h2>
      <p>{inBank === null ? '' : inBank === 0 ? 'The item bank is empty.' : `${inBank} items are in the bank.`}</p>
      <label className={s.field}>Import a seed file (gillytech_item_bank_seed.json)
        <input type="file" accept="application/json,.json" onChange={e => pick(e.target.files?.[0])} />
      </label>
      {summary && <p className={s.note}>{summary} Items with the same code are replaced.</p>}
      {error && <p className={s.error}>{error}</p>}
      <div className={s.actions} style={{ marginTop: 10 }}>
        <button className={s.btnPrimary} onClick={run} disabled={!docs}>Import</button>
      </div>
      {progress && <p className={s.small}>{progress}</p>}
    </section>
  );
}
