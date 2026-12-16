'use client';
// Learner test player: intro, background questions (if the test has them), items one per
// screen, review of unanswered items, submit, result.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../../../lib/firebaseClient';
import { getSession, loadPreviousLogs, loadTestForAssignment, type LearnerSession } from '../../../lib/playerData';
import { ItemRecorder, startAttempt, submitAttempt } from '../../../lib/attemptClient';
import type { Assignment, Item, Question, Questionnaire, SavedLog, Test } from '../../../lib/types';
import ItemView from '../../../components/player/ItemView';
import QuestionnaireView from '../../../components/player/QuestionnaireView';
import s from '../../../components/player/player.module.css';

type Screen =
  | { kind: 'question'; code: string; question: Question }
  | { kind: 'text'; code: string; text: string }
  | { kind: 'item'; code: string; item: Item };

type Phase = 'loading' | 'error' | 'intro' | 'run' | 'review' | 'done';

export default function TestPlayer() {
  const { assignmentId } = useParams<{ assignmentId: string }>();
  const router = useRouter();

  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<LearnerSession | null>(null);
  const [data, setData] = useState<{ assignment: Assignment; test: Test; items: Item[]; questionnaire: Questionnaire | null } | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [logs, setLogs] = useState<Record<string, SavedLog>>({});
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<(string | null)[]>([]);
  const [reasoning, setReasoning] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(true);
  const [result, setResult] = useState<{ total: number; max: number } | { queued: true } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const recorder = useRef<ItemRecorder | null>(null);

  // ---------- load ----------
  useEffect(() => onAuthStateChanged(auth, async user => {
    if (!user) { router.replace('/join'); return; }
    const sess = await getSession();
    if (!sess) { router.replace('/join'); return; }
    setSession(sess);
    try {
      const d = await loadTestForAssignment(assignmentId);
      if (d.assignment.classId !== sess.classId) throw new Error('This test is not for your class.');
      setData(d);
      setPhase('intro');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the test.');
      setPhase('error');
    }
  }), [assignmentId, router]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);

  useEffect(() => {
    const onHide = () => { if (document.hidden) recorder.current?.log('focus_lost'); };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  const screens: Screen[] = useMemo(() => {
    if (!data) return [];
    const out: Screen[] = [];
    if (data.questionnaire) {
      if (data.questionnaire.intro) out.push({ kind: 'text', code: 'q-intro', text: data.questionnaire.intro });
      for (const q of data.questionnaire.questions) out.push({ kind: 'question', code: q.code, question: q });
      if (data.questionnaire.transition) out.push({ kind: 'text', code: 'q-transition', text: data.questionnaire.transition });
    }
    for (const item of data.items) out.push({ kind: 'item', code: item.itemCode, item });
    return out;
  }, [data]);

  const itemScreens = useMemo(() => screens.filter(x => x.kind === 'item') as Extract<Screen, { kind: 'item' }>[], [screens]);
  const current = screens[index];

  // ---------- moving between screens ----------
  const enter = useCallback((i: number, logsNow: Record<string, SavedLog>, aId: string) => {
    const sc = screens[i];
    recorder.current = null;
    if (sc && sc.kind !== 'text') {
      const parts = sc.kind === 'item' ? sc.item.parts.length : (sc.question.rows?.length ?? 1);
      const version = sc.kind === 'item' ? sc.item.version : 1;
      const rec = new ItemRecorder(aId, sc.code, version, parts, logsNow[sc.code]);
      recorder.current = rec;
      setAnswers([...rec.answers]);
      setReasoning(rec.reasoning);
    }
    setIndex(i);
    window.scrollTo({ top: 0 });
  }, [screens]);

  const leave = useCallback(async (direction: 'next' | 'back' | 'jump' | 'submit') => {
    const rec = recorder.current;
    const sc = screens[index];
    if (!rec || !sc) return logs;
    try {
      const saved = await rec.save(direction);
      const next = { ...logs, [sc.code]: saved };
      setLogs(next);
      return next;
    } catch {
      setError('Your answer could not be saved. Check your connection and try again.');
      throw new Error('save failed');
    }
  }, [index, logs, screens]);

  async function go(to: number, direction: 'next' | 'back' | 'jump') {
    if (busy || !attemptId) return;
    setBusy(true); setError(null);
    try {
      const next = await leave(direction);
      if (to >= screens.length) { recorder.current = null; setPhase('review'); }
      else enter(to, next, attemptId);
    } catch { /* message already shown */ }
    finally { setBusy(false); }
  }

  async function begin() {
    if (!session || !data) return;
    setBusy(true);
    try {
      const a = await startAttempt(assignmentId, session.classId, session.learnerPid, data.assignment.teacherUid);
      setAttemptId(a.id);
      if (a.submitted) { setPhase('done'); return; }
      const prev = await loadPreviousLogs(a.id);
      setLogs(prev);
      // Resume at the first screen that has nothing saved yet.
      const first = Math.max(0, screens.findIndex(sc => sc.kind !== 'text' && !prev[sc.code]));
      enter(first === -1 ? 0 : first, prev, a.id);
      if (data.assignment.timeLimitMin) setSecondsLeft(data.assignment.timeLimitMin * 60);
      setPhase('run');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the test.');
    } finally { setBusy(false); }
  }

  const finish = useCallback(async () => {
    if (!attemptId) return;
    setBusy(true);
    try {
      let latest = logs;
      if (recorder.current) latest = await leave('submit');
      const done = itemScreens.filter(sc => isAnswered(latest[sc.code])).length;
      setResult(await submitAttempt(attemptId, done));
      recorder.current = null;
      setPhase('done');
    } catch {
      setError('Could not submit. Your answers are kept on this device; try again.');
    } finally { setBusy(false); }
  }, [attemptId, itemScreens, leave, logs]);

  // Optional time limit set on the assignment.
  useEffect(() => {
    if (secondsLeft === null || phase === 'done') return;
    if (secondsLeft <= 0) { void finish(); return; }
    const t = setTimeout(() => setSecondsLeft(x => (x === null ? null : x - 1)), 1000);
    return () => clearTimeout(t);
  }, [secondsLeft, phase, finish]);

  function answer(part: number, value: string | null) {
    recorder.current?.setAnswer(part, value);
    setAnswers(a => { const n = [...a]; n[part] = value; return n; });
  }
  function event(type: string, extra?: string) { recorder.current?.log(type, extra ? { extra } : {}); }

  // ---------- views ----------
  const itemNo = current?.kind === 'item' ? itemScreens.findIndex(x => x.code === current.code) + 1 : 0;
  const progress = phase === 'review' || phase === 'done' ? 1 : screens.length ? index / screens.length : 0;

  return (
    <div className={s.shell}>
      {data && (
        <header className={s.top}>
          <div className={s.topRow}>
            <span className={s.testName}>{data.assignment.title ?? data.test.name}</span>
            <span>
              {phase === 'run' && (itemNo ? `Question ${itemNo} of ${itemScreens.length}` : 'About you')}
              {secondsLeft !== null && phase === 'run' && ` · ${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`}
            </span>
          </div>
          <div className={s.progress} aria-hidden="true"><div className={s.progressBar} style={{ width: `${progress * 100}%` }} /></div>
          {!online && <p className={s.offline}>You are offline. Keep going: your answers are saved on this device and sent later.</p>}
        </header>
      )}

      <main className={s.main}>
        {error && <p className={s.error} role="alert">{error}</p>}
        {phase === 'loading' && <p className={s.muted}>Loading the test…</p>}

        {phase === 'intro' && data && (
          <section className={s.card}>
            <h1>{data.assignment.title ?? data.test.name}</h1>
            <p>{itemScreens.length} questions{data.questionnaire ? ', after a few questions about you' : ''}.</p>
            <p className={s.muted}>Answer every question as well as you can. You can go back and change answers before you submit.
              {data.assignment.timeLimitMin ? ` You have ${data.assignment.timeLimitMin} minutes.` : ''}</p>
            <button className={s.btnPrimary} onClick={begin} disabled={busy}>{busy ? 'Starting…' : 'Start'}</button>
          </section>
        )}

        {phase === 'run' && current?.kind === 'text' && (
          <section className={s.card}><p>{current.text}</p></section>
        )}
        {phase === 'run' && current?.kind === 'question' && (
          <QuestionnaireView question={current.question} answers={answers} onAnswer={answer} />
        )}
        {phase === 'run' && current?.kind === 'item' && (
          <ItemView item={current.item} answers={answers} onAnswer={answer}
                    reasoning={reasoning} onReasoning={t => { recorder.current?.setReasoning(t); setReasoning(t); }}
                    onEvent={event} />
        )}

        {phase === 'review' && (
          <section className={s.card}>
            <h1>Check your answers</h1>
            {(() => {
              const missing = itemScreens.filter(sc => !isAnswered(logs[sc.code])).length;
              return <p>{missing === 0 ? 'You have answered every question.' : `${missing} question${missing === 1 ? ' is' : 's are'} not fully answered (marked in orange). Tap a number to go back to it.`}</p>;
            })()}
            <ol className={s.reviewList}>
              {itemScreens.map((sc, i) => (
                <li key={sc.code}>
                  <button className={isAnswered(logs[sc.code]) ? '' : s.unanswered}
                          onClick={() => { setPhase('run'); attemptId && enter(screens.indexOf(sc), logs, attemptId); }}>
                    {i + 1}
                  </button>
                </li>
              ))}
            </ol>
            <p className={s.muted}>After you submit you cannot change your answers.</p>
            <button className={s.btnPrimary} onClick={finish} disabled={busy}>{busy ? 'Submitting…' : 'Submit'}</button>
          </section>
        )}

        {phase === 'done' && (
          <section className={s.card}>
            <h1>Well done, you have finished</h1>
            {result && 'total' in result
              ? <p>Your score: <strong>{result.total} out of {result.max}</strong>. Your teacher will go through the results with you.</p>
              : <p>Your answers are saved. They will be sent and scored when this device is back online.</p>}
            <button className={s.btn} onClick={() => router.push('/join')}>Back to my tests</button>
          </section>
        )}

        {phase === 'error' && <button className={s.btn} onClick={() => router.push('/join')}>Back</button>}
      </main>

      {phase === 'run' && (
        <footer className={s.bottom}>
          <div className={s.bottomRow}>
            <button className={s.btn} onClick={() => go(index - 1, 'back')} disabled={busy || index === 0}>Back</button>
            <button className={s.btnPrimary} onClick={() => go(index + 1, 'next')} disabled={busy}>
              {index === screens.length - 1 ? 'Review' : 'Next'}
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}

function isAnswered(log?: SavedLog) {
  return Boolean(log && log.answers.length && log.answers.every(a => a !== null && a !== ''));
}
