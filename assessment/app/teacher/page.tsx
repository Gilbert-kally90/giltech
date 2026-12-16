'use client';
// Teacher home: my classes, create a class.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import StaffGate from '../../components/teacher/StaffGate';
import { createClass, listMyClasses, type ClassDoc } from '../../lib/teacherData';
import s from '../../components/teacher/teacher.module.css';

export default function TeacherHome() {
  return <StaffGate>{() => <Classes />}</StaffGate>;
}

function Classes() {
  const [classes, setClasses] = useState<ClassDoc[] | null>(null);
  const [name, setName] = useState('');
  const [school, setSchool] = useState('');
  const [grade, setGrade] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () => listMyClasses().then(setClasses).catch(() => setError('Could not load your classes.'));
  useEffect(() => { void load(); }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await createClass(name.trim(), school.trim(), grade.trim());
      setName(''); await load();
    } catch { setError('Could not create the class.'); }
    finally { setBusy(false); }
  }

  return (
    <main className={s.main}>
      <section className={s.panel}>
        <h1>My classes</h1>
        {error && <p className={s.error}>{error}</p>}
        {classes === null ? <p className={s.muted}>Loading…</p>
          : classes.length === 0 ? <p className={s.muted}>No classes yet. Create your first class below.</p>
          : (
            <div className={s.cards}>
              {classes.map(c => (
                <Link key={c.id} href={`/teacher/class/${c.id}`} className={s.card}>
                  <strong>{c.name}</strong>
                  <span className={s.muted}>{[c.school, c.grade && `Grade ${c.grade}`].filter(Boolean).join(' · ')}</span>
                  <div>Join code <span className={s.code}>{c.joinCode}</span></div>
                </Link>
              ))}
            </div>
          )}
      </section>

      <form className={`${s.panel} ${s.form}`} onSubmit={add}>
        <h2>Create a class</h2>
        <div className={s.row}>
          <label className={s.field}>Class name<input value={name} onChange={e => setName(e.target.value)} required placeholder="Grade 7 East" /></label>
          <label className={s.field}>School<input value={school} onChange={e => setSchool(e.target.value)} placeholder="Optional" /></label>
          <label className={s.field}>Grade<input value={grade} onChange={e => setGrade(e.target.value)} placeholder="7" inputMode="numeric" /></label>
          <button className={s.btnPrimary} disabled={busy || !name.trim()}>{busy ? 'Creating…' : 'Create class'}</button>
        </div>
      </form>
    </main>
  );
}
