'use client';
// One class: learners with PINs and consent, and the tests assigned to the class.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import StaffGate from '../../../../components/teacher/StaffGate';
import {
  addLearners, createAssignment, getClass, listAssignments, listConsents, listLearners, listTests,
  resetPin, saveConsent, withdrawConsent, type ClassDoc, type Consent, type Learner,
} from '../../../../lib/teacherData';
import type { Assignment, Test } from '../../../../lib/types';
import s from '../../../../components/teacher/teacher.module.css';

export default function ClassPage() {
  return <StaffGate>{() => <ClassView />}</StaffGate>;
}

type NewPin = { id: string; displayName: string; pin: string };

function ClassView() {
  const { classId } = useParams<{ classId: string }>();
  const [cls, setCls] = useState<ClassDoc | null>(null);
  const [learners, setLearners] = useState<Learner[]>([]);
  const [consents, setConsents] = useState<Record<string, Consent>>({});
  const [assignments, setAssignments] = useState<(Assignment & { id: string })[]>([]);
  const [tests, setTests] = useState<Test[]>([]);
  const [pins, setPins] = useState<NewPin[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [c, l, k, a, t] = await Promise.all([
        getClass(classId), listLearners(classId), listConsents(classId), listAssignments(classId), listTests(),
      ]);
      setCls(c); setLearners(l); setConsents(k); setAssignments(a); setTests(t);
    } catch { setError('Could not load this class.'); }
  }, [classId]);
  useEffect(() => { void load(); }, [load]);

  if (!cls) return <main className={s.main}>{error ? <p className={s.error}>{error}</p> : <p className={s.muted}>Loading…</p>}</main>;

  const consented = learners.filter(l => consents[l.id] && !consents[l.id].withdrawnAt).length;

  return (
    <main className={s.main}>
      <p className={`${s.crumbs} ${s.noPrint}`}><Link href="/teacher">My classes</Link> / {cls.name}</p>

      <section className={`${s.panel} ${s.noPrint}`}>
        <h1>{cls.name}</h1>
        <p>Learners join at <b>/join</b> with the class code <span className={s.code}>{cls.joinCode}</span> and their own PIN.</p>
        <p className={s.muted}>{learners.length} learners · {consented} with parental consent. Only learners with consent can join.</p>
      </section>

      {pins.length > 0 && <PinCards cls={cls} pins={pins} onDone={() => setPins([])} />}

      <AddLearners classId={classId} existing={learners} onAdded={async p => { setPins(p); await load(); }} />

      <section className={`${s.panel} ${s.noPrint}`}>
        <h2>Learners</h2>
        {learners.length === 0 ? <p className={s.muted}>No learners yet.</p> : (
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr><th>Name</th><th>Consent</th><th></th></tr></thead>
              <tbody>
                {learners.map(l => (
                  <LearnerRow key={l.id} classId={classId} learner={l} all={learners} consent={consents[l.id]}
                              onPin={pin => setPins([{ id: l.id, displayName: l.displayName, pin }])} onChange={load} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Assignments classId={classId} tests={tests} assignments={assignments} onChange={load} />
    </main>
  );
}

function AddLearners({ classId, existing, onAdded }: { classId: string; existing: Learner[]; onAdded: (p: NewPin[]) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const names = text.split('\n').map(x => x.trim()).filter(Boolean);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try { onAdded(await addLearners(classId, names, existing)); setText(''); }
    catch { setError('Could not add learners.'); }
    finally { setBusy(false); }
  }

  return (
    <form className={`${s.panel} ${s.form} ${s.noPrint}`} onSubmit={add}>
      <h2>Add learners</h2>
      <label className={s.field}>One learner per line (first name and the first letter of the surname is enough)
        <textarea rows={4} value={text} onChange={e => setText(e.target.value)} placeholder={'Amina K.\nBrian O.'} />
      </label>
      {error && <p className={s.error}>{error}</p>}
      <div className={s.actions}>
        <button className={s.btnPrimary} disabled={busy || names.length === 0}>
          {busy ? 'Adding…' : `Add ${names.length || ''} learner${names.length === 1 ? '' : 's'}`}
        </button>
      </div>
    </form>
  );
}

function PinCards({ cls, pins, onDone }: { cls: ClassDoc; pins: NewPin[]; onDone: () => void }) {
  return (
    <section className={s.panel}>
      <h2>New PINs</h2>
      <p className={`${s.note} ${s.noPrint}`}>Print or copy these now. PINs are stored only in coded form and cannot be shown again; you can make a new PIN at any time.</p>
      <div className={s.pins}>
        {pins.map(p => (
          <div key={p.id} className={s.pinCard}>
            <b>{p.displayName}</b>
            <div>Class code <span className={s.code}>{cls.joinCode}</span></div>
            <div>PIN <span className={s.code}>{p.pin}</span></div>
          </div>
        ))}
      </div>
      <div className={`${s.actions} ${s.noPrint}`} style={{ marginTop: 12 }}>
        <button className={s.btnPrimary} onClick={() => window.print()}>Print PIN cards</button>
        <button className={s.btn} onClick={onDone}>Done</button>
      </div>
    </section>
  );
}

function LearnerRow({ classId, learner, all, consent, onPin, onChange }: {
  classId: string; learner: Learner; all: Learner[]; consent?: Consent; onPin: (pin: string) => void; onChange: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ guardianName: '', method: 'Signed paper form', date: new Date().toISOString().slice(0, 10), teachingUse: true, researchUse: false });
  const active = consent && !consent.withdrawnAt;

  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try { await saveConsent(classId, learner.id, { ...form, withdrawnAt: null }); setOpen(false); onChange(); }
    finally { setBusy(false); }
  }

  return (
    <>
      <tr>
        <td>{learner.displayName}</td>
        <td>
          {active
            ? <span className={`${s.badge} ${s.ok}`}>{consent!.researchUse ? 'Teaching + research' : 'Teaching only'}</span>
            : consent?.withdrawnAt ? <span className={`${s.badge} ${s.badBadge}`}>Withdrawn</span>
            : <span className={`${s.badge} ${s.warnBadge}`}>Missing</span>}
        </td>
        <td className={s.actions}>
          <button className={s.btnSmall} onClick={() => setOpen(!open)}>{active ? 'Edit consent' : 'Record consent'}</button>
          {active && <button className={s.btnSmall} disabled={busy}
                             onClick={async () => { if (confirmText(learner)) { setBusy(true); await withdrawConsent(classId, learner.id); setBusy(false); onChange(); } }}>Withdraw</button>}
          <button className={s.btnSmall} disabled={busy}
                  onClick={async () => { setBusy(true); try { onPin(await resetPin(classId, learner, all)); onChange(); } finally { setBusy(false); } }}>New PIN</button>
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={3}>
            <form className={s.form} onSubmit={save}>
              <div className={s.row}>
                <label className={s.field}>Parent or guardian name
                  <input value={form.guardianName} onChange={e => setForm({ ...form, guardianName: e.target.value })} required />
                </label>
                <label className={s.field}>How consent was given
                  <select value={form.method} onChange={e => setForm({ ...form, method: e.target.value })}>
                    <option>Signed paper form</option><option>SMS</option><option>Phone call</option><option>In person</option>
                  </select>
                </label>
                <label className={s.field}>Date
                  <input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} required />
                </label>
              </div>
              <label className={s.check}><input type="checkbox" checked={form.teachingUse} onChange={e => setForm({ ...form, teachingUse: e.target.checked })} /> Use of results for teaching</label>
              <label className={s.check}><input type="checkbox" checked={form.researchUse} onChange={e => setForm({ ...form, researchUse: e.target.checked })} /> Use of anonymised data for research</label>
              <div className={s.actions}><button className={s.btnPrimary} disabled={busy || !form.teachingUse}>Save consent</button>
                <button type="button" className={s.btn} onClick={() => setOpen(false)}>Cancel</button></div>
            </form>
          </td>
        </tr>
      )}
    </>
  );
}

// Uses the browser's own confirm box only for this irreversible step.
function confirmText(l: Learner) {
  return window.confirm(`Withdraw consent for ${l.displayName}? They will no longer be able to join, and their data will be left out of research exports.`);
}

function Assignments({ classId, tests, assignments, onChange }: {
  classId: string; tests: Test[]; assignments: (Assignment & { id: string })[]; onChange: () => void;
}) {
  const today = new Date();
  const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const [testCode, setTestCode] = useState('');
  const [title, setTitle] = useState('');
  const [opens, setOpens] = useState(local(today));
  const [closes, setCloses] = useState(local(new Date(today.getTime() + 7 * 864e5)));
  const [limit, setLimit] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      if (new Date(closes) <= new Date(opens)) throw new Error('The closing time must be after the opening time.');
      const test = tests.find(t => t.code === testCode);
      await createAssignment({
        classId, testCode, title: title.trim() || test?.name || testCode,
        opensAt: new Date(opens).toISOString(), closesAt: new Date(closes).toISOString(),
        timeLimitMin: limit ? Number(limit) : null,
      });
      setTitle(''); onChange();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not assign the test.'); }
    finally { setBusy(false); }
  }

  const now = new Date().toISOString();
  return (
    <section className={`${s.panel} ${s.noPrint}`}>
      <h2>Tests for this class</h2>
      {assignments.length > 0 && (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead><tr><th>Test</th><th>Opens</th><th>Closes</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {assignments.map(a => (
                <tr key={a.id}>
                  <td>{a.title ?? a.testCode}</td>
                  <td>{fmt(a.opensAt)}</td>
                  <td>{fmt(a.closesAt)}</td>
                  <td>{a.opensAt && a.opensAt > now ? <span className={s.badge}>Not open yet</span>
                    : a.closesAt && a.closesAt < now ? <span className={s.badge}>Closed</span>
                    : <span className={`${s.badge} ${s.ok}`}>Open</span>}</td>
                  <td><Link href={`/teacher/assignment/${a.id}`}>Results</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <form className={s.form} onSubmit={add} style={{ marginTop: 14 }}>
        <div className={s.row}>
          <label className={s.field}>Test
            <select value={testCode} onChange={e => setTestCode(e.target.value)} required>
              <option value="">Choose…</option>
              {tests.map(t => <option key={t.code} value={t.code}>{t.name} ({t.itemCodes.length} items)</option>)}
            </select>
          </label>
          <label className={s.field}>Title shown to learners<input value={title} onChange={e => setTitle(e.target.value)} placeholder="Optional" /></label>
          <label className={s.field}>Opens<input type="datetime-local" value={opens} onChange={e => setOpens(e.target.value)} required /></label>
          <label className={s.field}>Closes<input type="datetime-local" value={closes} onChange={e => setCloses(e.target.value)} required /></label>
          <label className={s.field}>Time limit (minutes)<input type="number" min={5} max={180} value={limit} onChange={e => setLimit(e.target.value)} placeholder="None" /></label>
        </div>
        {error && <p className={s.error}>{error}</p>}
        <div className={s.actions}><button className={s.btnPrimary} disabled={busy || !testCode}>{busy ? 'Assigning…' : 'Assign test'}</button></div>
      </form>
    </section>
  );
}

function fmt(iso?: string) {
  if (!iso) return '';
  return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
