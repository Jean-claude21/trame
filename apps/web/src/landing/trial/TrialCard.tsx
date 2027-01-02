import { useEffect, useRef } from 'react';
import { c } from '@/landing/motion.ts';
import { Go, Head, Row } from '@/landing/parts.tsx';
import type { LandingTexts } from '@/landing/texts.ts';
import { wordsOf } from './examples.ts';
import { keepTrial, type Trial } from './trial.ts';

/** What Trame makes of the visitor's words, before any account: one sentence to touch, and it files. */
export function TrialCard({
  t,
  trial,
  onTry,
  onOther,
}: Readonly<{ t: LandingTexts; trial: Trial; onTry: () => void; onOther: () => void }>) {
  const words = wordsOf(trial.example, trial.lang);
  const say = useRef<HTMLButtonElement>(null);
  const keep = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    (trial.tried ? keep : say).current?.focus({ preventScroll: true });
  }, [trial]);
  const [name, more, end] = words.row;
  return (
    <div className={c('card trial')} aria-live="polite">
      <Head name={trial.name} tag={t.try_tag} />
      <div className={c('cols')}>
        {[...words.fields.map((f) => f.label), ...(words.remind ? [words.remind.label] : [])].map(
          (label) => (
            <span key={label}>{label}</span>
          ),
        )}
      </div>
      {trial.tried ? (
        <ul className={c('rows')}>
          <Row name={name!} more={more} end={end} />
        </ul>
      ) : (
        <div className={c('first-say')}>
          <p>{t.try_say}</p>
          <button ref={say} type="button" className={c('sayit')} onClick={onTry}>
            {words.say}
            <Go />
          </button>
        </div>
      )}
      <div className={c('keep')}>
        <a
          ref={keep}
          className={c('btn', trial.tried ? 'pri' : 'sec')}
          href="/sign-up"
          onClick={() => keepTrial(trial)}
        >
          {t.try_keep}
        </a>
        <button type="button" className={c('txt')} onClick={onOther}>
          {t.try_other}
        </button>
        <small>{t.try_note}</small>
      </div>
    </div>
  );
}
