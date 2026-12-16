import Link from 'next/link';
import s from '../components/player/player.module.css';

// Start page: learners go to /join, teachers to /teacher.
export default function Home() {
  return (
    <div className={s.shell}>
      <main className={s.main}>
        <section className={s.card}>
          <h1>Gilly Tech assessment</h1>
          <p className={s.muted}>Short tests of scientific and deductive reasoning.</p>
          <ul className={s.list}>
            <li><Link href="/join"><b>I am a learner</b><br /><span className={s.muted}>Join with your class code and PIN</span></Link></li>
            <li><Link href="/teacher"><b>I am a teacher</b><br /><span className={s.muted}>Classes, tests and results</span></Link></li>
          </ul>
        </section>
      </main>
    </div>
  );
}
