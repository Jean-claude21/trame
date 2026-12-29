import { useState, type KeyboardEvent } from 'react';
import { Assistants, Make, Mistakes, Shape } from './Apps.tsx';
import { Call } from './Call.tsx';
import { PublicFrame } from './Frame.tsx';
import { Hand } from './Hand.tsx';
import { Stage } from './Hero.tsx';
import { c, useStill } from './motion.ts';
import { Bird, Plus, Tick } from './parts.tsx';
import { Day, Sort } from './Sort.tsx';
import { LANDING, type Lang, type LandingTexts } from './texts.ts';

/** What this installation has open: the page sells nothing that is not. */
export interface Capabilities {
  /** The offers its store has. */
  offers: string[];
  /** Its public address, without a final slash. */
  address: string;
}

const VIEWS = ['home', 'money', 'board', 'agenda'] as const;
/** The same information, shown four ways: Trame's own screens, with example data. */
function See({ t, lang }: Readonly<{ t: LandingTexts; lang: Lang }>) {
  const [view, setView] = useState(0);
  const [moved, setMoved] = useState(false);
  const names = [t.v_home, t.v_money, t.v_board, t.v_agenda];
  const pick = (i: number) => {
    setView(i);
    setMoved(true);
  };
  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const next = (view + step + VIEWS.length) % VIEWS.length;
    pick(next);
    (event.currentTarget.children[next] as HTMLElement).focus({ preventScroll: true });
  }
  return (
    <section className={c('band see')} id="see">
      <div className={c('head')}>
        <h2>{t.see_t}</h2>
        <p>{t.see_p}</p>
      </div>
      <div className={c('tabs')} role="tablist" onKeyDown={onKey}>
        {names.map((name, i) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={i === view}
            aria-controls="see-panel"
            tabIndex={i === view ? 0 : -1}
            onClick={() => pick(i)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className={c('shot')} role="tabpanel" id="see-panel">
        <picture key={view}>
          {view === 0 ? (
            <source media="(max-width: 640px)" srcSet={`/landing/phone-${lang}.webp`} />
          ) : null}
          <img
            className={c(moved && 'in', view === 0 ? 'whole' : 'part')}
            src={`/landing/${VIEWS[view]}-${lang}.webp`}
            alt={`${t.shot} ${names[view]}`}
            width={1280}
            height={800}
            loading="lazy"
          />
        </picture>
      </div>
    </section>
  );
}

/** Free, and Plus when this installation sells it. */
function Prices({ t, lang, offers }: Readonly<{ t: LandingTexts; lang: Lang; offers: string[] }>) {
  const [yearly, setYearly] = useState(false);
  const euro = (n: number) => (lang === 'en' ? `€${n}` : `${n}\u00a0€`);
  const list = (items: string[]) => (
    <ul>
      {items.map((item) => (
        <li key={item}>
          <Tick />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <section className={c('band price')} id="price">
      <div className={c('head')}>
        <h2>{t.price_t}</h2>
        {offers.includes('plus_year') ? (
          <div className={c('per')}>
            <button type="button" aria-pressed={!yearly} onClick={() => setYearly(false)}>
              {t.month}
            </button>
            <button type="button" aria-pressed={yearly} onClick={() => setYearly(true)}>
              {t.year}
            </button>
          </div>
        ) : null}
      </div>
      <div className={c('plans')}>
        <div className={c('plan')}>
          <h3>{t.free}</h3>
          <p className={c('for')}>{t.free_for}</p>
          <p className={c('amt')}>{euro(0)}</p>
          {list(t.free_l)}
          <a className={c('btn sec')} href="/sign-up">
            {t.start}
          </a>
        </div>
        <div className={c('plan p field')}>
          <h3>{t.plus}</h3>
          <p className={c('for')}>{t.plus_for}</p>
          <p className={c('amt')} aria-live="polite">
            {euro(yearly ? 70 : 7)}
            <small>{yearly ? t.per_year : t.per_month}</small>
          </p>
          {list(t.plus_l)}
          <a className={c('btn inv')} href="/sign-up">
            {t.plus_cta}
          </a>
        </div>
      </div>
      <p className={c('fine')}>
        {offers.includes('minutes') ? <b>{t.more_min} </b> : null}
        <span>{t.price_fine}</span>
      </p>
    </section>
  );
}

/** The public page (spec 065): the mockup validated on 2026-12-24, one address per language. */
export function Landing({
  lang,
  caps,
  signedIn,
}: Readonly<{ lang: Lang; caps: Capabilities; signedIn: boolean }>) {
  const t = LANDING[lang];
  const still = useStill();
  const sells = caps.offers.includes('plus_month');
  const start = signedIn ? { href: '/', name: t.open } : { href: '/sign-up', name: t.start };
  return (
    <PublicFrame lang={lang} signedIn={signedIn} prices={sells} still={still} home>
      <section className={c('hero')}>
        <div className={c('pitch')}>
          <h1>
            <span>{t.h1a}</span> <span>{t.h1b}</span>
          </h1>
          <p className={c('os')}>{t.os}</p>
          <p className={c('lede')}>{t.lede}</p>
          <div className={c('acts')}>
            <a className={c('btn pri')} href={start.href}>
              {start.name}
            </a>
            {signedIn ? null : (
              <a className={c('btn sec')} href="/sign-in">
                {t.signin}
              </a>
            )}
          </div>
          <p className={c('fine')}>{t.fine}</p>
        </div>
        <Stage t={t} />
      </section>
      <Sort t={t} />
      <Make t={t} lang={lang} />
      <Hand t={t} />
      <Shape t={t} />
      <Assistants t={t} address={`${caps.address}/mcp`} />
      <Call t={t} lang={lang} />
      <Day t={t} />
      <See t={t} lang={lang} />
      <Mistakes t={t} />
      {sells ? <Prices t={t} lang={lang} offers={caps.offers} /> : null}
      <section className={c('band faq')} id="faq">
        <h2>{t.faq_t}</h2>
        <div>
          {t.faq.map(([question, answer], i) => (
            <details key={question} open={!i}>
              <summary>
                {question}
                <Plus />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <section className={c('end field')}>
        <div>
          <h2>{t.end_t}</h2>
          <a className={c('btn inv')} href={start.href}>
            {start.name}
          </a>
        </div>
        <div className={c('bird live')} aria-hidden="true">
          <Bird mood="joy" />
        </div>
      </section>
    </PublicFrame>
  );
}
