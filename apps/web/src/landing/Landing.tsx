import { useEffect, useState } from 'react';
import { Ask } from './Ask.tsx';
import type { Capabilities } from './caps.ts';
import { PublicFrame } from './Frame.tsx';
import { Hero } from './Hero.tsx';
import { c } from './motion.ts';
import { AIS, Pal, Clip, Face, Faq, Go, Head, Plans, Row, Thing, Tick } from './parts.tsx';
import { PhoneCall } from './Phone.tsx';
import { takeSaid } from './said.ts';
import { LANDING, type LandingTexts, type Lang } from './texts.ts';
import { EXAMPLES, trialOf, type Trial } from '@/landing/trial/index.ts';

const MOMENTS = ['cv', 'badge', 'boxes'];
const THINGS = ['cake', 'case', 'ticket', 'tap', 'passport', 'book', 'car', 'bag'];

/** One life over six months: what is new comes, what was there stays. */
const Changes = ({ t }: Readonly<{ t: LandingTexts }>) => (
  <section className={c('band w')} id="life">
    <h2 className={c('mid')}>{t.life_t}</h2>
    <ol className={c('life3')}>
      {t.life3.map((moment, i) => (
        <li key={moment.month}>
          <div className={c('when3')}>
            <Thing name={MOMENTS[i]!} />
            <div>
              <p className={c('mo')}>{moment.month}</p>
              <h3>{moment.title}</h3>
            </div>
          </div>
          <p className={c('qu')}>{moment.say}</p>
          <div className={c('stack')}>
            {moment.apps.map((app) => (
              <div key={app.name} className={c('card', app.fresh ? 'born2' : 'old')}>
                <Head name={app.name} tag={app.fresh ? t.life_new : undefined} />
                {app.fresh ? (
                  <ul className={c('real')}>
                    {app.rows.map(([name, more]) => (
                      <li key={name}>
                        <b>{name}</b>
                        <span>{more}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))}
          </div>
        </li>
      ))}
    </ol>
    <p className={c('safe mid')}>
      <Tick />
      {t.life_n}
    </p>
  </section>
);

/** Told to one AI, found again with another: what one keeps is in Trame. */
function KeepYourAi({ t, lang }: Readonly<{ t: LandingTexts; lang: Lang }>) {
  const [gone, setGone] = useState(false);
  return (
    <section className={c('ai w')} id="ai">
      <div className={c('in')}>
        <div className={c('intro')}>
          <h2>{t.ai_t}</h2>
          <p>{t.ai_p}</p>
        </div>
        <p className={c('names')}>
          {Object.entries(AIS).map(([id, name]) => (
            <b key={id}>
              <Face who={id} />
              {name}
            </b>
          ))}
          <span>{t.others}</span>
        </p>
        <div className={c('flow', gone && 'gone')}>
          <div className={c('talk first')}>
            <p className={c('wh')}>
              <Face who="chatgpt" />
              <b>{AIS.chatgpt}</b>
              <small>{t.told[0]}</small>
            </p>
            <p className={c('bub')}>{t.ask1}</p>
          </div>
          <div className={c('link')}>
            <Go />
          </div>
          <div className={c('card')}>
            <p className={c('head')}>
              <Face who="voice" />
              <b>{t.trip}</b>
            </p>
            <ul className={c('rows')}>
              {t.trip_rows.map(([name, more]) => (
                <Row key={name} name={name!} more={more} />
              ))}
            </ul>
          </div>
          <div className={c('link')}>
            <Go />
          </div>
          <div className={c('talk')}>
            <p className={c('wh')}>
              <Face who="claude" />
              <b>{AIS.claude}</b>
              <small>{t.told[1]}</small>
            </p>
            <p className={c('bub')}>{t.ask2}</p>
            <p className={c('ans')}>{t.ans2}</p>
          </div>
        </div>
        <p className={c('leave')}>
          <a className={c('btn pri sm')} href={`/${lang}/how#connect`}>
            {t.ai_go}
          </a>
          <button type="button" className={c('btn sec sm')} onClick={() => setGone(!gone)}>
            {gone ? t.back : t.quit}
          </button>
          <span aria-live="polite">{gone ? t.quit_said : null}</span>
        </p>
      </div>
    </section>
  );
}

const Whole = ({ t }: Readonly<{ t: LandingTexts }>) => (
  <section className={c('band all')} id="all">
    <h2>{t.all_t}</h2>
    <p className={c('sub')}>{t.all_p}</p>
    <ul className={c('cloud')}>
      {t.all.map(([area, name, more], i) => (
        <li key={area}>
          <Thing name={THINGS[i]!} />
          <b>{name}</b>
          <span>{more}</span>
        </li>
      ))}
    </ul>
  </section>
);

function YourYes({ t }: Readonly<{ t: LandingTexts }>) {
  const [sent, setSent] = useState(false);
  const { mail } = t;
  return (
    <section className={c('band w')}>
      <div className={c('two')}>
        <div className={c('tx')}>
          <h2>{t.ok_t}</h2>
          <p className={c('sub')}>{t.ok_p}</p>
        </div>
        <div className={c('res')} aria-live="polite">
          <div className={c('card')}>
            <p className={c('head')}>
              <Face who="gmail" />
              <b>{mail.from}</b>
              <span className={c('tag')}>
                {mail.was} <Go /> {mail.now}
              </span>
            </p>
            <p className={c('mq')}>{mail.text}</p>
            <div className={c('rep')}>
              <p>{mail.reply}</p>
              <p className={c('att')}>
                <Clip />
                {mail.file}
              </p>
            </div>
            <p className={c('act')}>
              {sent ? <span>{mail.sent}</span> : null}
              <button
                type="button"
                className={c('btn pri sm')}
                disabled={sent}
                onClick={() => setSent(true)}
              >
                {mail.send}
              </button>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/** The end of the public pages: the first question again. */
export const End = ({ t, onAsk }: Readonly<{ t: LandingTexts; onAsk: (said: string) => void }>) => (
  <section className={c('end')}>
    <Pal mood="listen" />
    <h2>{t.end}</h2>
    <Ask t={t} onAsk={onAsk} />
  </section>
);

/** The public home (spec 099): what Trame is in one line, tried in the next, explained below. */
export function Landing({
  lang,
  caps,
  signedIn,
}: Readonly<{ lang: Lang; caps: Capabilities; signedIn: boolean }>) {
  const t = LANDING[lang];
  const sells = caps.offers.includes('plus_month');
  const [said, setSaid] = useState('');
  const [trial, setTrial] = useState<Trial | null>(null);
  const ask = (words: string) => {
    setSaid(words);
    setTrial(trialOf(words, lang));
    scrollTo({ top: 0, behavior: 'instant' });
  };
  // Asked at the end of another page: it is tried here.
  useEffect(() => {
    const words = takeSaid();
    if (!words) return;
    setSaid(words);
    setTrial(trialOf(words, lang));
  }, [lang]);
  return (
    <PublicFrame lang={lang} signedIn={signedIn} prices={sells} home>
      <Hero
        t={t}
        trial={trial}
        said={said}
        held={trial ? EXAMPLES.find((e) => e.id === trial.example)!.title : undefined}
        onAsk={ask}
        onTry={() => setTrial(trial && { ...trial, tried: true })}
        onOther={() => {
          setSaid('');
          setTrial(null);
        }}
      />
      <Changes t={t} />
      <PhoneCall t={t} />
      <KeepYourAi t={t} lang={lang} />
      <Whole t={t} />
      <YourYes t={t} />
      <section className={c('band pr')} id="plans">
        {sells ? (
          <>
            <h2>{t.pr_t}</h2>
            <Plans t={t} lang={lang} signedIn={signedIn} />
            <p className={c('note')}>
              {t.pr_n}{' '}
              <a className={c('txt')} href={`/${lang}/how#full`}>
                {t.pr_all}
              </a>
            </p>
          </>
        ) : null}
        <Faq of={t.faq} />
      </section>
      <End t={t} onAsk={ask} />
    </PublicFrame>
  );
}
