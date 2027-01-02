import { useEffect, useState } from 'react';
import { Ask } from './Ask.tsx';
import { c, useStill } from './motion.ts';
import { Pal, Down } from './parts.tsx';
import type { LandingTexts } from './texts.ts';
import { TrialCard, type Trial } from '@/landing/trial/index.ts';

/** The words the title turns through; the first one alone without motion, or while one tries. */
function Turning({ words, held }: Readonly<{ words: string[]; held?: number }>) {
  const still = useStill();
  const [on, setOn] = useState(0);
  useEffect(() => {
    if (still || held !== undefined) return;
    const turn = setInterval(() => {
      if (!document.hidden) setOn((now) => (now + 1) % words.length);
    }, 2400);
    return () => clearInterval(turn);
  }, [still, held, words.length]);
  const shown = held ?? (still ? 0 : on);
  const before = (shown + words.length - 1) % words.length;
  return (
    <span className={c('rot')} aria-hidden="true">
      <span>
        {words.map((word, i) => (
          <b key={word} className={i === shown ? c('on') : i === before ? c('off') : undefined}>
            {word}
          </b>
        ))}
      </span>
    </span>
  );
}

export function Hero({
  t,
  trial,
  said,
  held,
  onAsk,
  onTry,
  onOther,
}: Readonly<{
  t: LandingTexts;
  trial: Trial | null;
  said: string;
  held?: number;
  onAsk: (said: string) => void;
  onTry: () => void;
  onOther: () => void;
}>) {
  return (
    <section className={c('hero', trial && 'on')}>
      <Pal mood={!trial ? 'rest' : trial.tried ? 'speak' : 'listen'} />
      <h1>
        <span>{t.h1}</span> <span className={c('vh')}>{t.words[0]}</span>
        <Turning words={t.words} held={held} />
      </h1>
      <p className={c('lede')}>{t.lede}</p>
      <Ask key={said} t={t} start={said} onAsk={onAsk} />
      {trial ? (
        <TrialCard t={t} trial={trial} onTry={onTry} onOther={onOther} />
      ) : (
        <>
          <div className={c('chips')}>
            {t.chips.map((chip) => (
              <button key={chip} type="button" onClick={() => onAsk(chip)}>
                {chip}
              </button>
            ))}
          </div>
          <p className={c('fine')}>{t.fine}</p>
          <a className={c('more')} href="#life">
            {t.more}
            <Down />
          </a>
        </>
      )}
    </section>
  );
}
