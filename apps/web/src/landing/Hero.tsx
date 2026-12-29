import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Mood } from '@trame/design';
import { c, clamp, ease, useStill, useTimers } from './motion.ts';
import { Bird, Face, toldTo, Undo } from './parts.tsx';
import type { LandingTexts } from './texts.ts';

const APP_DOT = [0, 1, 3, 4];
/** Runs on the server too, where there is nothing to lay out. */
const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** A sentence is said, the thread goes through the bird, the entry lands in its app. */
export function Stage({ t }: Readonly<{ t: LandingTexts }>) {
  const still = useStill();
  const { after, stop } = useTimers();
  const [turn, setTurn] = useState(0);
  // The server sends the scene finished: it reads without a script.
  const [typed, setTyped] = useState(Infinity);
  const [kept, setKept] = useState({ turn: 0, fresh: false });
  const [off, setOff] = useState(false);
  const [mood, setMood] = useState<Mood>('joy');
  const pulled = useRef(1);
  const stage = useRef<HTMLDivElement>(null);
  const bird = useRef<HTMLDivElement>(null);
  const said = useRef<HTMLParagraphElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const path = useRef<SVGPathElement>(null);

  const thread = useCallback((p: number) => {
    pulled.current = p;
    if (!stage.current || !bird.current || !said.current || !card.current || !path.current) return;
    const st = stage.current.getBoundingClientRect();
    const b = bird.current.getBoundingClientRect();
    const k = card.current.getBoundingClientRect();
    const s = said.current.getBoundingClientRect();
    const low = innerWidth <= 640;
    const words = [...said.current.children].map((x) => x.getBoundingClientRect().bottom);
    const bx = b.left - st.left + b.width * 0.5;
    const by = b.top - st.top + b.height * (low ? 0.8 : 0.54);
    const sx = s.left - st.left + 6;
    const sy = Math.max(...words) - st.top + (low ? 10 : 22);
    const kx = k.left - st.left + 40;
    const ky = k.top - st.top + 2;
    const down = low
      ? `C${bx - 90} ${by + 8} ${kx} ${ky - 22} ${kx} ${ky}`
      : `C${bx - 60} ${by + 70} ${kx + 150} ${ky - 96} ${kx + 62} ${ky - 62} C${kx + 6} ${ky - 40} ${kx} ${ky - 26} ${kx} ${ky}`;
    path.current.setAttribute(
      'd',
      `M${sx} ${sy} C${sx + (low ? 60 : 140)} ${sy + (low ? 16 : 34)} ${bx - (low ? 110 : 170)} ${by - (low ? 6 : 40)} ${bx} ${by} ${down}`,
    );
    const length = path.current.getTotalLength();
    path.current.style.strokeDasharray = `${length}`;
    path.current.style.strokeDashoffset = `${length * (1 - p)}`;
  }, []);

  function play(i: number, auto: boolean) {
    stop();
    setTurn(i);
    const text = t.hero[i]![1]!;
    if (still || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTyped(Infinity);
      setKept({ turn: i, fresh: false });
      setOff(false);
      setMood('joy');
      thread(1);
      return;
    }
    setTyped(0);
    setMood('listen');
    thread(0);
    for (let n = 1; n <= text.length; n++) after(250 + n * 27, () => setTyped(n));
    const t0 = 450 + text.length * 27;
    after(t0, () => {
      setMood('think');
      const start = performance.now();
      const pull = () => {
        const p = clamp((performance.now() - start) / 900);
        thread(ease(p));
        if (p < 1) after(16, pull);
      };
      pull();
    });
    after(t0 + 760, () => {
      setKept({ turn: i, fresh: true });
      setOff(false);
      setMood('speak');
    });
    after(t0 + 2100, () => setMood('joy'));
    if (auto && i < t.hero.length - 1) after(t0 + 4300, () => play(i + 1, true));
  }

  const begin = useRef(play);
  useEffect(() => {
    begin.current(0, true);
    return stop;
    // Once a page: the sentences play by themselves until someone chooses.
  }, []);
  // The thread follows what it is tied to.
  useLayout(() => thread(pulled.current));
  useEffect(() => {
    const again = () => thread(pulled.current);
    addEventListener('resize', again);
    void document.fonts.ready.then(again);
    return () => removeEventListener('resize', again);
  }, [thread]);

  const [who, text] = t.hero[turn]! as [string, string];
  const [, , app, title, detail] = t.hero[kept.turn]!;
  return (
    <div className={c('stage field')} ref={stage}>
      <svg className={c('th')} aria-hidden="true">
        <path ref={path} fill="none" stroke="#f6b93b" strokeWidth="4" strokeLinecap="round" />
      </svg>
      <div className={c('who')}>
        <Face who={who} />
        <span>{toldTo(who, t)}</span>
      </div>
      <p className={c('said')} ref={said}>
        <span>{text.slice(0, typed)}</span>
        <span className={c('ghost')}>{text.slice(typed)}</span>
      </p>
      <div className={c('perch')}>
        <div className={c('bird live')} ref={bird} aria-hidden="true">
          <Bird mood={mood} />
        </div>
        <div className={c('kept')} ref={card}>
          <header>
            <i className={c('dot', `d${APP_DOT[kept.turn]}`)} />
            {t.kept_in} <b>{app}</b>
          </header>
          <div key={kept.turn} className={c('row', kept.fresh && 'in', off && 'off')}>
            <div>
              <b>{title}</b>
              <small>{detail}</small>
            </div>
            <Undo
              off={off}
              t={t}
              onClick={() => {
                stop();
                setTyped(Infinity);
                thread(1);
                setMood(off ? 'joy' : 'think');
                setOff(!off);
              }}
            />
          </div>
        </div>
      </div>
      <div className={c('tries')}>
        <span>{t.try}</span>
        {t.short.map((short, i) => (
          <button
            key={short}
            type="button"
            aria-pressed={i === turn}
            onClick={() => play(i, false)}
          >
            {short}
          </button>
        ))}
      </div>
    </div>
  );
}
