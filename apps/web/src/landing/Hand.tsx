import { useRef, useState } from 'react';
import { c, useFirstSight, useStill, useTimers } from './motion.ts';
import { Tick, Undo } from './parts.tsx';
import type { LandingTexts } from './texts.ts';

/**
 * A message comes, its entry follows, the answer is ready (spec 097). It plays once, up to where the
 * person decides: accepting and sending stay theirs, here as in Trame.
 */
export function Hand({ t }: Readonly<{ t: LandingTexts }>) {
  const still = useStill();
  const { after } = useTimers();
  const [step, setStep] = useState(3);
  const [accepted, setAccepted] = useState(false);
  const [sent, setSent] = useState(false);
  const scene = useRef<HTMLDivElement>(null);
  useFirstSight(
    scene,
    () => {
      if (still) return;
      setStep(1);
      after(900, () => setStep(2));
      after(1900, () => setStep(3));
    },
    0.35,
  );
  const { mail, entry, answer } = t.hand;
  return (
    <section className={c('band hand')} id="mail">
      <div>
        <h2>{t.hand_t}</h2>
        <p className={c('t')}>{t.hand_p}</p>
        <p className={c('note')}>{t.hand_note}</p>
      </div>
      <div className={c('desk')} ref={scene} data-step={step}>
        <article className={c('sheet')}>
          <header>
            <b>{mail.from}</b>
            <span className={c('mono')}>{mail.at}</span>
          </header>
          <h3>{mail.subject}</h3>
          <p>{mail.text}</p>
        </article>
        <div className={c('sheet tied')}>
          <div>
            <small>{entry.app}</small>
            <b>{entry.title}</b>
            <p className={c('moves')} aria-live="polite">
              {accepted ? null : <s>{entry.was}</s>}
              <span>{entry.now}</span>
            </p>
          </div>
          {accepted ? (
            <Undo off={false} t={t} onClick={() => setAccepted(false)} />
          ) : (
            <button className={c('undo')} type="button" onClick={() => setAccepted(true)}>
              <Tick />
              <span>{t.hand_accept}</span>
            </button>
          )}
        </div>
        <div className={c('sheet reply')}>
          <p className={c('asked')}>{answer.asked}</p>
          <p>{answer.text}</p>
          <div className={c('ends')}>
            <span className={c('file')}>{answer.file}</span>
            <button
              className={c('btn', sent ? 'sec' : 'pri')}
              type="button"
              onClick={() => setSent(!sent)}
            >
              {sent ? t.hand_again : t.hand_send}
            </button>
          </div>
          <p className={c('told')} role="status">
            {sent ? t.hand_sent : ''}
          </p>
        </div>
      </div>
    </section>
  );
}
