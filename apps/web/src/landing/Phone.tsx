import { useEffect, useRef, useState } from 'react';
import { c, useFirstSight, useStill } from './motion.ts';
import {
  BarList,
  Bird,
  Find,
  Mark,
  Mic,
  Pause,
  Pen,
  Phone as PhoneMark,
  Play,
  size,
} from './parts.tsx';
import type { LandingTexts, Turn } from './texts.ts';

/** Heard, looked up, then said and shown together: how long each lasts. */
const BEATS = [2000, 1300, 4600];
interface At {
  q: number;
  beat: number;
  /** What was on the screen before: it stays until the next answer. */
  was?: number;
}

function Paper({ shown }: Readonly<{ shown: Turn }>) {
  const top = Math.max(...(shown.cols ?? []).map((col) => Number(col[1])));
  return (
    <>
      <p className={c('pt')}>{shown.name}</p>
      {shown.bars ? <BarList bars={shown.bars} /> : null}
      {shown.cols ? (
        <ul className={c('colz')}>
          {shown.cols.map(([name, value, said], i) => (
            <li key={name} className={i === shown.cols!.length - 1 ? c('now') : undefined}>
              <b className={c('n')}>{said}</b>
              <i style={size('h', Number(value) / top)} />
              <span>{name}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {shown.steps ? (
        <ol className={c('path')}>
          {shown.steps.map((step) => (
            <li key={step.name} className={step.done ? c('done') : undefined}>
              <b>{step.name}</b>
              <small>{step.when}</small>
            </li>
          ))}
        </ol>
      ) : null}
    </>
  );
}

/** A call on Trame's own phone screen: it plays by itself, one touch and the visitor leads. */
export function PhoneCall({ t }: Readonly<{ t: LandingTexts }>) {
  const still = useStill();
  const screen = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<At>({ q: 0, beat: 2 });
  const [playing, setPlaying] = useState(false);
  const led = useRef(false);
  useFirstSight(screen, () => {
    if (!led.current && !matchMedia('(prefers-reduced-motion: reduce)').matches) setPlaying(true);
  });
  useEffect(() => {
    if (!playing || still) return;
    const next = setTimeout(
      () =>
        setAt((now) =>
          now.beat < 2
            ? { ...now, beat: now.beat + 1 }
            : { q: (now.q + 1) % t.calls.length, beat: 0, was: now.q },
        ),
      BEATS[at.beat],
    );
    return () => clearTimeout(next);
  }, [at, playing, still, t.calls.length]);

  const turn = t.calls[at.q]!;
  const shown = at.beat === 2 ? turn : at.was === undefined ? null : t.calls[at.was]!;
  const lead = (q: number) => {
    led.current = true;
    setPlaying(false);
    setAt({ q, beat: 2 });
  };
  return (
    <section className={c('band callz')} id="talk">
      <div className={c('two')}>
        <div className={c('ph-wrap')}>
          <div className={c('phone')} ref={screen}>
            <div className={c('scr')}>
              <p className={c('stat')} aria-hidden="true">
                <b className={c('n')}>9:41</b>
                <svg width="26" height="12" viewBox="0 0 26 12" fill="none" stroke="currentColor">
                  <rect x=".5" y=".5" width="21" height="11" rx="2" />
                  <path d="M24 4v4" strokeWidth="2" />
                  <path d="M3 6h13" strokeWidth="6" />
                </svg>
              </p>
              <div className={c('bar')} aria-hidden="true">
                <i className={c('sq')}>
                  <Mark />
                </i>
                <span className={c('find')}>
                  <Find />
                  {t.cl_find}
                </span>
                <i className={c('live')}>
                  <PhoneMark />
                </i>
              </div>
              <div className={c('wv', !playing && 'off')} aria-hidden="true">
                <i className={c('sq')}>
                  <Mark />
                </i>
                <svg viewBox="0 0 240 20" preserveAspectRatio="none">
                  <path d="M0 10Q15 2 30 10T60 10T90 10T120 10T150 10T180 10T210 10T240 10" />
                  <path d="M0 10Q20 17 40 10T80 10T120 10T160 10T200 10T240 10" />
                </svg>
              </div>
              <div className={c('call')} aria-live={playing ? 'off' : 'polite'}>
                <div className={c('cv-top')}>
                  <Bird mood={(['listen', 'think', 'speak'] as const)[at.beat]!} />
                  <div>
                    <p className={at.beat ? undefined : c('asks')}>
                      {[turn.q, turn.think, turn.say][at.beat]}
                    </p>
                    <small>
                      {at.beat === 2 ? t.cl_say : t.cl_hear} ·{' '}
                      <span className={c('n')}>
                        0:{String(8 + at.q * 14 + at.beat * 4).padStart(2, '0')}
                      </span>
                    </small>
                  </div>
                </div>
                <div className={c('cv-paper', at.beat < 2 && 'wait')}>
                  {shown ? <Paper key={shown.name} shown={shown} /> : null}
                </div>
              </div>
              <div className={c('acts')} aria-hidden="true">
                <i>
                  <Mic />
                </i>
                <i>
                  <Pen />
                </i>
                <b>
                  <PhoneMark />
                  {t.cl_end}
                </b>
              </div>
            </div>
          </div>
        </div>
        <div className={c('tx')}>
          <h2>{t.cl_t}</h2>
          <p className={c('sub')}>{t.cl_p}</p>
          <div className={c('says')} role="group">
            {t.calls.map((call, i) => (
              <button key={call.q} type="button" aria-pressed={i === at.q} onClick={() => lead(i)}>
                <span>{call.q}</span>
              </button>
            ))}
          </div>
          <p className={c('ctl')}>
            <button
              type="button"
              className={c('btn sec sm')}
              aria-label={playing ? t.cl_pause : t.cl_play}
              onClick={() => {
                led.current = true;
                // Without motion, one touch is one answer.
                if (still) lead((at.q + 1) % t.calls.length);
                else setPlaying(!playing);
              }}
            >
              {playing ? <Pause /> : <Play />}
            </button>
            <span className={c('note')}>{t.cl_n}</span>
          </p>
        </div>
      </div>
    </section>
  );
}
