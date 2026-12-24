import { Fragment, useEffect, useRef, useState } from 'react';
import type { MascotKind, Mood } from '@trame/design';
import { c, useFirstSight, useStill, useTimers } from './motion.ts';
import { Bird, Opts, Undo } from './parts.tsx';
import type { Asked, Lang, LandingTexts } from './texts.ts';

const KINDS: MascotKind[] = ['weaver', 'ball', 'cat'];
type State = 'rest' | 'listen' | 'think' | 'speak';
const STATES: State[] = ['rest', 'listen', 'think', 'speak'];
/** The stylesheet's own names for them. */
const SHOWN: Record<State, string> = {
  rest: 'repos',
  listen: 'ecoute',
  think: 'pense',
  speak: 'parle',
};

function Answer({ asked, t, undo }: Readonly<{ asked: Asked; t: LandingTexts; undo?: boolean }>) {
  const [off, setOff] = useState(false);
  const bars = asked.bars as [string, number, string][] | undefined;
  const top = Math.max(...(bars ?? []).map(([, n]) => n));
  return (
    <div className={c('panel', Boolean(asked.kept) && 'is-kept')}>
      {bars ? (
        <>
          <b className={c('sum')}>{t.total}</b>
          <small>{t.week_total}</small>
          {bars.map(([name, n, sum]) => (
            <div key={name} className={c('bar1')}>
              <span>{name}</span>
              <span className={c('n')}>{sum}</span>
              <i style={{ width: `${(n / top) * 100}%` }} />
            </div>
          ))}
        </>
      ) : null}
      {asked.kept ? (
        <>
          <header>
            <i className={c('dot d2')} />
            {t.kept_in} <b>{asked.kept[0]}</b>
          </header>
          <div className={c('row', off && 'off')}>
            <div>
              <b>{asked.kept[1]}</b>
              <small>{asked.kept[2]}</small>
            </div>
            {undo ? <Undo off={off} t={t} onClick={() => setOff(!off)} /> : null}
          </div>
        </>
      ) : null}
      {asked.list?.map(([name, when]) => (
        <div key={name} className={c('li1')}>
          <b>{name}</b>
          <span>{when}</span>
        </div>
      ))}
    </div>
  );
}

/** A question is said, the mascot thinks, then answers aloud while the answer is drawn. */
export function Call({ t, lang }: Readonly<{ t: LandingTexts; lang: Lang }>) {
  const still = useStill();
  const { after, stop } = useTimers();
  const [kind, setKind] = useState<MascotKind>('weaver');
  const [state, setState] = useState<State>('speak');
  const [at, setAt] = useState(0);
  const [words, setWords] = useState(Infinity);
  const [mouth, setMouth] = useState(false);
  const phone = useRef<HTMLDivElement>(null);
  const asked = t.asks[at]!;

  useEffect(() => {
    if (still || state !== 'speak') return;
    const talk = setInterval(() => !document.hidden && setMouth((open) => !open), 260);
    return () => clearInterval(talk);
  }, [still, state]);

  function ask(i: number, auto: boolean) {
    stop();
    setAt(i);
    if (still) {
      setWords(Infinity);
      setState('speak');
      return;
    }
    const count = t.asks[i]!.q.split(' ').length;
    setState('listen');
    setWords(1);
    for (let n = 1; n <= count; n++) after(60 + n * 190, () => setWords(n));
    const said = 700 + count * 190;
    after(said, () => {
      setWords(Infinity);
      setState('think');
    });
    after(said + 1300, () => setState('speak'));
    if (auto && i < t.asks.length - 1) after(said + 7300, () => ask(i + 1, true));
  }
  useFirstSight(phone, () => !still && ask(0, true), 0.45);

  const heard = asked.q.split(' ').slice(0, words).join(' ');
  const whole = words >= asked.q.split(' ').length && words === Infinity;
  const quoted =
    lang === 'en' ? `“${heard}${whole ? '”' : ''}` : `«\u00a0${heard}${whole ? '\u00a0»' : ''}`;
  const mood: Mood = state === 'speak' && mouth && !still ? 'joy' : state;
  const line = { rest: t.line_repos, listen: '', think: asked.think, speak: asked.say }[state];
  return (
    <section className={c('band deep call')} id="call">
      <div>
        <h2>{t.call_t}</h2>
        <p className={c('big')}>{t.call_p}</p>
        <fieldset>
          <legend>{t.call_ask}</legend>
          <Opts
            items={t.asks.map((a) => a.short)}
            on={state === 'rest' ? -1 : at}
            onPick={(i) => ask(i, false)}
          />
        </fieldset>
        <fieldset>
          <legend>{t.call_look}</legend>
          <Opts
            className="m"
            items={KINDS.map((k, i) => (
              <Fragment key={k}>
                <Bird kind={k} mood="joy" />
                {[t.tisserin, t.pelote, t.chat][i]}
              </Fragment>
            ))}
            on={KINDS.indexOf(kind)}
            onPick={(i) => setKind(KINDS[i]!)}
          />
        </fieldset>
        <fieldset>
          <legend>{t.call_state}</legend>
          <Opts
            items={STATES.map((s) => t[s])}
            on={STATES.indexOf(state)}
            onPick={(i) => {
              stop();
              setWords(Infinity);
              setState(STATES[i]!);
            }}
          />
        </fieldset>
      </div>
      <div className={c('scene')}>
        <div className={c('pc')}>
          <img
            src={`/landing/board-${lang}.webp`}
            alt=""
            width={1280}
            height={800}
            loading="lazy"
          />
          <div className={c('bar')} />
          <div className={c('pop', state === 'speak' && 'on')} aria-hidden="true">
            {state === 'speak' ? <Answer key={at} asked={asked} t={t} /> : null}
          </div>
          <div className={c('corner bird live')} aria-hidden="true">
            <Bird kind={kind} mood={mood} />
          </div>
        </div>
        <p className={c('pccap')}>{t.call_pc}</p>
        <div className={c('tel')} data-s={SHOWN[state]} ref={phone}>
          <p className={c('st')}>
            <span>{t.call_on}</span> · <span className={c('mono')}>0:42</span>
          </p>
          <p className={c('q')}>{state === 'rest' ? '' : quoted}</p>
          <div className={c('mas bird live')} aria-hidden="true">
            <Bird kind={kind} mood={mood} />
          </div>
          <div className={c('wave')} aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
          <p className={c('ln')} aria-live="polite">
            {line}
          </p>
          <div className={c('ans')}>
            {state === 'speak' ? <Answer key={at} asked={asked} t={t} undo /> : null}
          </div>
          <p className={c('left')}>{t.call_left}</p>
          <div className={c('hang')}>{t.hang}</div>
        </div>
      </div>
    </section>
  );
}
