'use client';
// Results of one assigned test: who has finished, scores, hardest items, downloads.
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import StaffGate from '../../../../components/teacher/StaffGate';
import {
  download, getAssignment, getClass, getTest, listAttempts, listConsents, listLearners, listScores, loadItemLogs,
  scoreOnServer, toCsv, type AttemptDoc, type ClassDoc, type Consent, type Learner, type ScoreDoc,
} from '../../../../lib/teacherData';
import type { Assignment, Test } from '../../../../lib/types';
import s from '../../../../components/teacher/teacher.module.css';

export default function ResultsPage() {
  return <StaffGate>{() => <Results />}</StaffGate>;
}

interface Data {
  assignment: Assignment & { id: string }; cls: ClassDoc; test: Test;
  learners: Learner[]; consents: Record<string, Consent>; attempts: AttemptDoc[]; scores: ScoreDoc[];
}

function Results() {
  const { assignmentId } = useParams<{ assignmentId: string }>();
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const assignment = await getAssignment(assignmentId);
      const [cls, learners, consents, attempts, scores, test] = await Promise.all([
        getClass(assignment.classId), listLearners(assignment.classId), listConsents(assignment.classId),
        listAttempts(assignmentId), listScores(assignmentId), getTest(assignment.testCode),
      ]);
      setD({ assignment, cls, learners, consents, attempts, scores, test });
    } catch { setError('Could not load the results.'); }
  }, [assignmentId]);
  useEffect(() => { void load(); }, [load]);

  const view = useMemo(() => {
    if (!d) return null;
    const attemptBy = new Map(d.attempts.map(a => [a.learnerPid, a]));
    const scoreBy = new Map(d.scores.map(x => [x.learnerPid, x]));
    const rows = d.learners.map(l => {
      const a = attemptBy.get(l.id);
      const sc = scoreBy.get(l.id);
      const status = sc ? 'Scored' : a?.submittedAt ? 'Submitted' : a ? 'In progress' : 'Not started';
      return { learner: l, attempt: a, score: sc, status };
    });
    const unscored = d.attempts.filter(a => a.submittedAt && !scoreBy.has(a.learnerPid));
    const items = d.test.itemCodes.map(code => {
      let got = 0, max = 0;
      for (const sc of d.scores) { const it = sc.byItem[code]; if (it) { got += it.score; max += it.max; } }
      return { code, pct: max ? got / max : null };
    });
    const mean = d.scores.length ? d.scores.reduce((t, x) => t + x.total / x.max, 0) / d.scores.length : null;
    return { rows, unscored, items, mean };
  }, [d]);

  async function scoreAll() {
    if (!view) return;
    setBusy('Scoring…'); setError(null);
    let failed = 0;
    for (const a of view.unscored) { try { await scoreOnServer(a.id); } catch { failed++; } }
    await load();
    setBusy(null);
    if (failed) setError(`${failed} test${failed === 1 ? '' : 's'} could not be scored. Try again later.`);
  }

  function exportClass() {
    if (!d || !view) return;
    const header = ['name', 'status', 'submitted', 'total', 'max', ...d.test.itemCodes];
    const rows = view.rows.map(r => [
      r.learner.displayName, r.status, r.attempt?.submittedAt?.toDate().toISOString() ?? '',
      r.score?.total ?? '', r.score?.max ?? '',
      ...d.test.itemCodes.map(c => r.score?.byItem[c]?.score ?? ''),
    ]);
    download(`${d.cls.name}-${d.assignment.testCode}-results.csv`, toCsv([header, ...rows]));
  }

  // Research export: no names, only learners whose parents agreed to research use.
  async function exportResearch() {
    if (!d) return;
    setBusy('Preparing research files…');
    try {
      const ok = new Set(Object.entries(d.consents).filter(([, c]) => c.researchUse && !c.withdrawnAt).map(([pid]) => pid));
      const scoreBy = new Map(d.scores.map(x => [x.learnerPid, x]));
      const responses: (string | number | boolean | null)[][] = [['learner_pid', 'item_code', 'part', 'answer', 'correct', 'points', 'reasoning_text']];
      const events: (string | number | null)[][] = [['learner_pid', 'item_code', 'item_version', 'event_no', 'time_ms', 'ms_since_item_first_seen', 'type', 'part', 'value', 'previous', 'extra']];
      for (const a of d.attempts.filter(x => x.submittedAt && ok.has(x.learnerPid))) {
        const logs = await loadItemLogs(a.id);
        const sc = scoreBy.get(a.learnerPid);
        for (const [code, log] of Object.entries(logs)) {
          log.answers.forEach((ans, i) => {
            const part = sc?.byItem[code]?.parts[i];
            responses.push([a.learnerPid, code, i + 1, ans, part ? part.correct : null, part ? part.points : null, i === 0 ? log.reasoningText : null]);
          });
          const t0 = log.events[0]?.t ?? 0;
          log.events.forEach((e, i) => events.push([a.learnerPid, code, log.itemVersion, i + 1, e.t, e.t - t0, e.type, e.part ?? null, e.value ?? null, e.prev ?? null, e.extra ?? null]));
        }
      }
      const base = `${d.assignment.testCode}-${d.assignment.id}`;
      download(`${base}-responses.csv`, toCsv(responses));
      download(`${base}-events.csv`, toCsv(events));
    } catch { setError('Could not prepare the research files.'); }
    finally { setBusy(null); }
  }

  if (!d || !view) return <main className={s.main}>{error ? <p className={s.error}>{error}</p> : <p className={s.muted}>Loading…</p>}</main>;

  const counts = view.rows.reduce<Record<string, number>>((m, r) => ({ ...m, [r.status]: (m[r.status] ?? 0) + 1 }), {});
  return (
    <main className={s.main}>
      <p className={s.crumbs}><Link href="/teacher">My classes</Link> / <Link href={`/teacher/class/${d.cls.id}`}>{d.cls.name}</Link> / {d.assignment.title}</p>

      <section className={s.panel}>
        <h1>{d.assignment.title ?? d.test.name}</h1>
        <p>{d.learners.length} learners · {counts['Not started'] ?? 0} not started · {counts['In progress'] ?? 0} in progress · {(counts['Submitted'] ?? 0) + (counts['Scored'] ?? 0)} finished
          {view.mean !== null && <> · class average <b>{Math.round(view.mean * 100)}%</b></>}</p>
        {error && <p className={s.error}>{error}</p>}
        <div className={s.actions}>
          {view.unscored.length > 0 && <button className={s.btnPrimary} onClick={scoreAll} disabled={!!busy}>Score {view.unscored.length} submitted test{view.unscored.length === 1 ? '' : 's'}</button>}
          <button className={s.btn} onClick={load} disabled={!!busy}>Refresh</button>
          <button className={s.btn} onClick={exportClass} disabled={!!busy}>Download class results</button>
          <button className={s.btn} onClick={exportResearch} disabled={!!busy}>Download research data</button>
        </div>
        {busy && <p className={s.small}>{busy}</p>}
        <p className={s.small}>Class results include names; keep them private. Research data has no names and includes only learners whose parents agreed to research use.</p>
      </section>

      <section className={s.panel}>
        <h2>Learners</h2>
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead><tr><th>Name</th><th>Status</th><th className={s.num}>Score</th><th></th><th>Finished</th></tr></thead>
            <tbody>
              {view.rows.map(r => (
                <tr key={r.learner.id}>
                  <td>{r.learner.displayName}</td>
                  <td><span className={`${s.badge} ${r.status === 'Scored' ? s.ok : r.status === 'Submitted' || r.status === 'In progress' ? s.warnBadge : ''}`}>{r.status}</span></td>
                  <td className={s.num}>{r.score ? `${r.score.total} / ${r.score.max}` : ''}</td>
                  <td>{r.score && <div className={s.bar}><div className={s.barFill} style={{ width: `${(r.score.total / r.score.max) * 100}%` }} /></div>}</td>
                  <td>{r.attempt?.submittedAt?.toDate().toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {d.scores.length > 0 && (
        <section className={s.panel}>
          <h2>Items, hardest first</h2>
          <p className={s.small}>Share of points the class got on each item. Items near 0% may need reteaching, or the item itself may need checking.</p>
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr><th>Item</th><th className={s.num}>Correct</th><th></th></tr></thead>
              <tbody>
                {[...view.items].filter(i => i.pct !== null).sort((a, b) => a.pct! - b.pct!).map(i => (
                  <tr key={i.code}>
                    <td>{i.code}</td>
                    <td className={s.num}>{Math.round(i.pct! * 100)}%</td>
                    <td style={{ width: '50%' }}><div className={s.bar}><div className={s.barFill} style={{ width: `${i.pct! * 100}%` }} /></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
