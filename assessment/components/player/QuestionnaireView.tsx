'use client';
// One background question. Answers are saved like items (itemLogs/BQ01 ...) but never scored.
import type { Question } from '../../lib/types';
import s from './player.module.css';

interface Props {
  question: Question;
  answers: (string | null)[];
  onAnswer: (index: number, value: string | null) => void;
}

export default function QuestionnaireView({ question, answers, onAnswer }: Props) {
  const q = question;
  return (
    <article className={s.item}>
      <p className={s.stem}>{q.text}</p>

      {q.type === 'number' && (
        <input className={s.numberInput} type="number" inputMode="numeric" min={8} max={25}
               value={answers[0] ?? ''} aria-label={q.text}
               onChange={e => onAnswer(0, e.target.value === '' ? null : e.target.value)} />
      )}

      {q.type === 'single_choice' && (
        <div className={(q.options ?? []).every(o => o.label.length <= 12) ? s.optionsGrid : s.options}>
          {(q.options ?? []).map((o, i) => {
            const v = String(i);
            return (
              <label key={i} className={answers[0] === v ? `${s.option} ${s.selected}` : s.option}>
                <input type="radio" name={q.code} checked={answers[0] === v} onChange={() => onAnswer(0, v)} />
                <span>{o.label}</span>
              </label>
            );
          })}
        </div>
      )}

      {q.type === 'grid_single_choice' && (
        <div className={s.grid}>
          {(q.rows ?? []).map((row, r) => (
            <fieldset key={r} className={s.gridRow}>
              <legend className={s.gridLabel}>{row}</legend>
              <div className={s.gridOptions}>
                {(q.options ?? []).map((o, i) => {
                  const v = String(i);
                  return (
                    <label key={i} className={answers[r] === v ? `${s.pill} ${s.selected}` : s.pill}>
                      <input type="radio" name={`${q.code}-${r}`} checked={answers[r] === v}
                             onChange={() => onAnswer(r, v)} />
                      <span>{o.label}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
      )}
    </article>
  );
}
