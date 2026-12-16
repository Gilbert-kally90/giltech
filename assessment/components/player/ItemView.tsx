'use client';
// Shows one item and its parts. Presentational only: the page owns the answers.
import { useEffect, useRef, useState } from 'react';
import type { Item, ItemPart } from '../../lib/types';
import s from './player.module.css';

interface Props {
  item: Item;
  answers: (string | null)[];
  onAnswer: (part: number, value: string | null) => void;
  reasoning?: string | null;
  onReasoning?: (text: string) => void;
  onEvent?: (type: string, extra?: string) => void;
}

export default function ItemView({ item, answers, onAnswer, reasoning, onReasoning, onEvent }: Props) {
  const isDrag = item.parts.some(p => p.interaction === 'drag_to_target');
  return (
    <article className={s.item} aria-labelledby={`stem-${item.itemCode}`}>
      <p id={`stem-${item.itemCode}`} className={s.stem}>{item.stem}</p>
      {item.instruction && <p className={s.instruction}>{item.instruction}</p>}

      {item.stimulus && <Stimulus item={item} onOpen={() => onEvent?.('stimulus_open')} />}

      {isDrag
        ? <DragToTargets item={item} answers={answers} onAnswer={onAnswer} />
        : item.parts.map((part, i) => (
            <ChoicePart key={i} item={item} part={part} index={i} value={answers[i] ?? null}
                        onChange={v => onAnswer(i, v)} />
          ))}

      {item.asksReasoning && onReasoning && (
        <label className={s.reasoning}>
          <span>Explain your reasoning</span>
          <textarea value={reasoning ?? ''} rows={4} onChange={e => onReasoning(e.target.value)} />
        </label>
      )}
    </article>
  );
}

// An image that may fail before React is ready (server-rendered pages), so check on mount too.
function useImageFallback() {
  const ref = useRef<HTMLImageElement>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    const img = ref.current;
    if (!img) return;
    const fail = () => setBroken(true);
    if (img.complete && img.naturalWidth === 0) fail();
    img.addEventListener('error', fail);
    return () => img.removeEventListener('error', fail);
  }, []);
  return { ref, broken, onError: () => setBroken(true) };
}

function Stimulus({ item, onOpen }: { item: Item; onOpen: () => void }) {
  const { ref, broken, onError } = useImageFallback();
  const st = item.stimulus!;
  if (broken) return <p className={s.stimulusText}>{st.description}</p>;
  return (
    <figure className={s.stimulus}>
      <img ref={ref} src={st.mediaPath} alt={st.altText} loading="eager" onError={onError} onClick={onOpen} />
    </figure>
  );
}

function ChoicePart({ item, part, index, value, onChange }: {
  item: Item; part: ItemPart; index: number; value: string | null; onChange: (v: string) => void;
}) {
  const name = `${item.itemCode}-p${index + 1}`;
  const twoPart = item.parts.length > 1;
  return (
    <fieldset className={s.part}>
      <legend className={twoPart || part.prompt ? s.partPrompt : s.visuallyHidden}>
        {part.prompt ?? (twoPart ? `Part ${index + 1}` : 'Choose one answer')}
      </legend>
      <div className={part.options.every(o => o.text.length <= 12) ? s.optionsGrid : s.options}>
        {part.options.map(o => (
          <label key={o.id} className={value === o.id ? `${s.option} ${s.selected}` : s.option}>
            <input type="radio" name={name} value={o.id} checked={value === o.id}
                   onChange={() => onChange(o.id)} />
            <span>{o.text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// Tap a label, then tap a box (works on phones). Mouse drag-and-drop also works.
function DragToTargets({ item, answers, onAnswer }: {
  item: Item; answers: (string | null)[]; onAnswer: (part: number, value: string | null) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const labels = item.parts[0].options;
  const used = new Set(answers.filter(Boolean));
  const textOf = (id: string | null) => labels.find(l => l.id === id)?.text ?? '';

  const place = (part: number, labelId: string) => {
    const from = answers.indexOf(labelId);
    if (from >= 0 && from !== part) onAnswer(from, null);   // a label sits in one box only
    onAnswer(part, labelId);
    setPicked(null);
  };

  return (
    <div className={s.drag}>
      <p className={s.dragHelp}>Tap a word, then tap the box where it belongs. Tap a placed word to remove it.</p>
      <div className={s.pool} role="list" aria-label="Words to place">
        {labels.map(l => (
          <button key={l.id} type="button" role="listitem" draggable={!used.has(l.id)}
                  disabled={used.has(l.id)}
                  aria-pressed={picked === l.id}
                  className={picked === l.id ? `${s.chip} ${s.chipPicked}` : s.chip}
                  onClick={() => setPicked(picked === l.id ? null : l.id)}
                  onDragStart={e => { e.dataTransfer.setData('text/plain', l.id); setPicked(l.id); }}>
            {l.text}
          </button>
        ))}
      </div>
      <div className={s.targets}>
        {item.parts.map((part, i) => (
          <div key={i} className={answers[i] ? `${s.target} ${s.targetFilled}` : s.target}
               onClick={() => { if (picked) place(i, picked); }}
               onDragOver={e => e.preventDefault()}
               onDrop={e => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (id) place(i, id); }}
               role="button" tabIndex={0} aria-label={`${part.prompt ?? `Box ${i + 1}`}: ${answers[i] ? textOf(answers[i]) : 'empty'}`}
               onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && picked) { e.preventDefault(); place(i, picked); } }}>
            <span className={s.targetTitle}>{part.prompt ?? `Box ${i + 1}`}</span>
            <TargetPicture src={`/items/${item.itemCode}_${i + 1}.png`} alt={part.prompt ?? ''} />
            {answers[i]
              ? <button type="button" className={`${s.chip} ${s.chipPlaced}`}
                        onClick={e => { e.stopPropagation(); onAnswer(i, null); }}>{textOf(answers[i])} ✕</button>
              : <span className={s.dropHint}>{picked ? 'Tap to place here' : 'Empty'}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

function TargetPicture({ src, alt }: { src: string; alt: string }) {
  const { ref, broken, onError } = useImageFallback();
  if (broken) return null;
  return <img ref={ref} className={s.targetImg} src={src} alt={alt} onError={onError} />;
}
