import { useEffect, useRef, useState } from 'react';
import type { Capabilities } from './caps.ts';
import { PublicFrame } from './Frame.tsx';
import { ADDRESS } from './guides.ts';
import { End } from './Landing.tsx';
import { c } from './motion.ts';
import {
  AIS,
  Back,
  BarList,
  Bird,
  Face,
  Faq,
  Head,
  Opts,
  Plans,
  Row,
  Sum,
  Tick,
  copyText,
} from './parts.tsx';
import { carrySaid } from './said.ts';
import { LANDING, type Asked, type Idea, type LandingTexts, type Lang } from './texts.ts';

function IdeaCard({ idea }: Readonly<{ idea: Idea }>) {
  return (
    <div className={c('card')}>
      <Head name={idea.name} />
      {idea.board ? (
        <div className={c('board')}>
          {idea.board.map(([stage, items]) => (
            <div key={stage as string}>
              <p>
                {stage as string} <span>{items!.length}</span>
              </p>
              {(items as string[][]).map(([name, more]) => (
                <div key={name} className={c('tick')}>
                  <b>{name}</b>
                  <small>{more}</small>
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : null}
      {idea.todo ? (
        <ul className={c('rows')}>
          {idea.todo.map((item) => (
            <li key={item.name}>
              <i className={c('cb', item.done && 'on')}>{item.done ? <Tick /> : null}</i>
              <div>
                <b>{item.name}</b>
                <small>{item.when}</small>
              </div>
              <span className={c('n')}>{item.price}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {idea.total ? <Sum of={idea.total} /> : null}
      {idea.list ? (
        <ul className={c('rows')}>
          {idea.list.map(([name, more, end]) => (
            <Row key={name} name={name!} more={more} end={end} />
          ))}
        </ul>
      ) : null}
      {idea.time ? (
        <ul className={c('rows wrap')}>
          {idea.time.map(([when, name, end]) => (
            <li key={when}>
              <span className={c('when')}>{when}</span>
              <div>
                <b>{name}</b>
              </div>
              <span className={c('n')}>{end}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

const Answer = ({ asked }: Readonly<{ asked: Asked }>) => (
  <div className={c('card')}>
    {asked.bars ? <BarList bars={asked.bars} /> : null}
    {asked.kept ? (
      <>
        <Head name={asked.kept[0]!} />
        <ul className={c('rows')}>
          <Row name={asked.kept[1]!} more={asked.kept[2]} />
        </ul>
      </>
    ) : null}
    {asked.list ? (
      <ul className={c('rows')}>
        {asked.list.map(([name, end]) => (
          <Row key={name} name={name!} end={end} />
        ))}
      </ul>
    ) : null}
  </div>
);

/** The days drawn in the example's calendar, and which line falls on which. */
const DAYS = Array.from({ length: 14 }, (_, i) => i + 14);
const ON: Record<number, number> = { 20: 2, 21: 0, 23: 1 };

/** The same lines, as a list, a chart, columns or a calendar. */
function Views({ t, view }: Readonly<{ t: LandingTexts; view: number }>) {
  const bars = t.asks[0]!.bars!;
  const name = (day: number) => t.life_rows[ON[day]!]![0]!;
  return (
    <div className={c('card')}>
      <Head name={t.life_app} tag={view === 3 ? t.see_when : undefined} />
      {view === 0 ? (
        <>
          <ul className={c('rows')}>
            {t.life_rows.map(([row, end]) => (
              <Row key={row} name={row!} end={end} />
            ))}
          </ul>
          <Sum of={t.scene_sum} />
        </>
      ) : null}
      {view === 1 ? <BarList bars={bars} /> : null}
      {view === 2 ? (
        <div className={c('board')}>
          {bars.map((bar, i) => (
            <div key={bar[0]}>
              <p>
                {bar[0]} <span>{bar[2]}</span>
              </p>
              <div className={c('tick')}>
                <b>{t.life_rows[i]![0]}</b>
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {view === 3 ? (
        <>
          <div className={c('cal')}>
            {t.see_days.map((day) => (
              <small key={day}>{day}</small>
            ))}
            {DAYS.map((day) => (
              <div key={day} className={day in ON ? c('has') : undefined}>
                <em>{day}</em>
                {day in ON ? <b>{name(day)}</b> : null}
              </div>
            ))}
          </div>
          <ul className={c('rows legend')}>
            {Object.keys(ON).map((day) => (
              <Row key={day} name={name(Number(day))} end={day} />
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

const WAYS = ['claude', 'chatgpt', 'muse', 'mcp'] as const;
/** Where to paste Trame's address, assistant by assistant. */
function Connect({ t, address }: Readonly<{ t: LandingTexts; address: string }>) {
  const [way, setWay] = useState(0);
  const [copied, setCopied] = useState(false);
  const code = useRef<HTMLPreElement>(null);
  const [lead, text] = t.connect[WAYS[way]!];
  const said = text!.replace(ADDRESS, address);
  useEffect(() => {
    if (!copied) return;
    const back = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(back);
  }, [copied]);
  return (
    <div className={c('con')}>
      <Opts
        className="tabs"
        on={way}
        onPick={(i) => {
          setWay(i);
          setCopied(false);
        }}
        items={WAYS.map((id) =>
          id === 'mcp' ? (
            t.mcp
          ) : (
            <>
              <Face who={id} />
              {AIS[id]}
            </>
          ),
        )}
      />
      <p>{lead}</p>
      <div className={c('code')}>
        <pre ref={code}>{said}</pre>
        <button
          type="button"
          className={c('btn sec sm')}
          aria-live="polite"
          onClick={() =>
            void copyText(said).then((done) => {
              if (done) setCopied(true);
              else if (code.current) getSelection()?.selectAllChildren(code.current);
            })
          }
        >
          {copied ? t.copied : t.copy}
        </button>
      </div>
      <p className={c('note')}>{t.con_n}</p>
    </div>
  );
}

/** What was done, by whom, and the way back. */
function Undoing({ t }: Readonly<{ t: LandingTexts }>) {
  const [undone, setUndone] = useState<number[]>([]);
  return (
    <ul className={c('hist card')}>
      {t.hist.map(([who, name, what], i) => {
        const off = undone.includes(i);
        const word = off ? t.redo : t.undo;
        return (
          <li key={what} className={off ? c('off') : undefined}>
            <Face who={who!} />
            <p>
              <b>{name}</b> {what}
            </p>
            <button
              type="button"
              aria-label={`${word} : ${name} ${what}`}
              onClick={() => setUndone(off ? undone.filter((x) => x !== i) : [...undone, i])}
            >
              <Back />
              <span>{word}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** « Comment ça marche »: the same promise, shown step by step, down to every price. */
export function HowPage({
  lang,
  caps,
  signedIn,
}: Readonly<{ lang: Lang; caps: Capabilities; signedIn: boolean }>) {
  const t = LANDING[lang];
  const sells = caps.offers.includes('plus_month');
  const [idea, setIdea] = useState(0);
  const [asked, setAsked] = useState(1);
  const [view, setView] = useState(0);
  const [yearly, setYearly] = useState(false);
  const shown = t.ideas[idea]!;
  return (
    <PublicFrame lang={lang} signedIn={signedIn} prices={sells}>
      <section className={c('hhead')}>
        <h1>{t.how_t}</h1>
        <p className={c('lede')}>{t.how_p}</p>
      </section>
      <section className={c('band first')}>
        <div className={c('two')}>
          <div>
            <h2>{t.mk_t}</h2>
            <p className={c('sub')}>{t.mk_p}</p>
            <Opts items={t.ideas.map((i) => i.short)} on={idea} onPick={setIdea} />
            <p className={c('quote')}>
              <Face who={shown.who} />
              <span>{lang === 'fr' ? `«\u00a0${shown.say}\u00a0»` : `“${shown.say}”`}</span>
            </p>
          </div>
          <div className={c('res')} aria-live="polite">
            <IdeaCard idea={shown} />
          </div>
        </div>
      </section>
      <section className={c('band w')}>
        <div className={c('two flip')}>
          <div className={c('res callr')} aria-live="polite">
            <div className={c('callb')}>
              <Bird mood="speak" />
              <p>{t.asks[asked]!.say}</p>
            </div>
            <Answer asked={t.asks[asked]!} />
          </div>
          <div>
            <h2>{t.call_t}</h2>
            <p className={c('sub')}>{t.call_p}</p>
            <Opts
              className="opts col"
              items={t.asks.map((a) => a.q)}
              on={asked}
              onPick={setAsked}
            />
          </div>
        </div>
      </section>
      <section className={c('band')}>
        <h2>{t.see_t}</h2>
        <Opts items={t.see} on={view} onPick={setView} />
        <div className={c('res wide')} aria-live="polite">
          <Views t={t} view={view} />
        </div>
      </section>
      <section className={c('ai w')} id="connect">
        <div className={c('in')}>
          <div className={c('intro')}>
            <h2>{t.con_t}</h2>
            <p>{t.con_p}</p>
          </div>
          <Connect t={t} address={caps.address} />
        </div>
      </section>
      <section className={c('band ok')}>
        <div className={c('two')}>
          <div>
            <h2>{t.ok_t}</h2>
            <p className={c('sub')}>{t.ok_p}</p>
          </div>
          <Undoing t={t} />
        </div>
      </section>
      <section className={c('band w')}>
        <h2>{t.day_t}</h2>
        <ol className={c('day')}>
          {t.day.map(([hour, title, text, result]) => (
            <li key={hour}>
              <b className={c('n')}>{hour}</b>
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
                <small>{result}</small>
              </div>
            </li>
          ))}
        </ol>
      </section>
      {sells ? (
        <section className={c('band pr')} id="full">
          <div className={c('ph')}>
            <h2>{t.full_t}</h2>
            <Opts
              items={[t.month, t.year]}
              on={yearly ? 1 : 0}
              onPick={(i) => setYearly(i === 1)}
            />
          </div>
          <Plans t={t} lang={lang} yearly={yearly} whole signedIn={signedIn} />
          <p className={c('note')}>
            {t.price_fine} {t.more_min}
          </p>
        </section>
      ) : null}
      <section className={c('band')}>
        <div className={c('qa')}>
          <h2>{t.faq_t}</h2>
          <Faq of={t.faq_all} />
        </div>
      </section>
      <End
        t={t}
        onAsk={(words) => {
          carrySaid(words);
          location.href = `/${lang}`;
        }}
      />
    </PublicFrame>
  );
}
