import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { c, useFirstSight, useStill, useTimers } from './motion.ts';
import { Bell, copyText, Face, LinkMark, nameOf, Opts, Tick, toldTo, Undo } from './parts.tsx';
import type { Idea, Lang, LandingTexts } from './texts.ts';

const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

function Built({ idea }: Readonly<{ idea: Idea }>) {
  if (idea.board)
    return (
      <div className={c('body kb')}>
        {(idea.board as [string, [string, string][]][]).map(([name, cards]) => (
          <div key={name} className={c('kc')}>
            <span className={c('kh')}>{name}</span>
            {cards.map(([title, about]) => (
              <div key={title} className={c('kk')}>
                <b>{title}</b>
                <span>{about}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  if (idea.time)
    return (
      <div className={c('body tl')}>
        {idea.time.map(([date, title, note, next]) => (
          <div key={date} className={c('tm', Boolean(next) && 'next')}>
            <span className={c('dt')}>{date}</span>
            <i />
            <div>
              <b>{title}</b>
              <span>
                {next ? <Bell /> : null}
                {note}
              </span>
            </div>
          </div>
        ))}
      </div>
    );
  return (
    <div className={c('body')}>
      {idea.todo?.map(([title, date, price, done]) => (
        <div key={title} className={c('tk')}>
          <i className={c('ck', Boolean(done) && 'on')}>{done ? <Tick /> : null}</i>
          <div>
            <b>{title}</b>
            <span>{date}</span>
          </div>
          <span className={c('pr')}>{price}</span>
        </div>
      ))}
      {idea.total ? (
        <div className={c('tot')}>
          <span>{idea.total[0]}</span>
          <b>{idea.total[1]}</b>
        </div>
      ) : null}
      {idea.list?.map(([title, author, mark]) => (
        <div key={title} className={c('bk')}>
          <div>
            <b>{title}</b>
            <span>{author}</span>
          </div>
          <span className={c('mark5')} role="img" aria-label={`${mark}/5`}>
            {[1, 2, 3, 4, 5].map((n) => (
              <i key={n} className={n <= Number(mark) ? c('on') : undefined} />
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}

/** An idea is asked for, its app is built, in the form that suits it. */
export function Make({ t, lang }: Readonly<{ t: LandingTexts; lang: Lang }>) {
  const still = useStill();
  const { after, stop } = useTimers();
  const [at, setAt] = useState(0);
  const [making, setMaking] = useState(false);
  const [copied, setCopied] = useState(false);
  const app = useRef<HTMLDivElement>(null);
  const make = (i: number) => {
    setAt(i);
    setMaking(!still);
  };
  useFirstSight(app, () => {
    if (still) return;
    make(0);
    t.ideas.slice(1).forEach((_, n) => after((n + 1) * 4200, () => make(n + 1)));
  });
  const idea = t.ideas[at]!;
  return (
    <section className={c('band make')} id="make">
      <div className={c('ideas')}>
        <h2>{t.mk_t}</h2>
        <p className={c('what')}>{t.mk_p}</p>
        <Opts
          items={t.ideas.map((i) => i.short)}
          on={at}
          onPick={(i) => {
            stop();
            make(i);
          }}
        />
      </div>
      <div className={c('built')}>
        <div className={c('ask1')}>
          <div className={c('by')}>
            <Face who={idea.who} />
            <span>{toldTo(idea.who, t)}</span>
          </div>
          <p>{lang === 'en' ? `“${idea.say}”` : `«\u00a0${idea.say}\u00a0»`}</p>
          <button
            className={c('btn sec')}
            type="button"
            aria-live="polite"
            onClick={() => {
              stop();
              void copyText(idea.say).then((done) => {
                if (!done) return;
                setCopied(true);
                after(1800, () => setCopied(false));
              });
            }}
          >
            {copied ? t.copied : t.mk_copy}
          </button>
        </div>
        <div key={at} className={c('kept app', making && 'making')} ref={at ? undefined : app}>
          <header>
            <i className={c('dot', `d${idea.dot}`)} />
            <b>{idea.name}</b>
          </header>
          <Built idea={idea} />
        </div>
      </div>
    </section>
  );
}

/** The app takes a new shape. Its rows are the same elements all along: they only move. */
export function Shape({ t }: Readonly<{ t: LandingTexts }>) {
  const still = useStill();
  const { after, stop } = useTimers();
  const [form, setForm] = useState(0);
  const [turned, setTurned] = useState(false);
  const app = useRef<HTMLDivElement>(null);
  const was = useRef<number[]>([]);
  const rows = () => [...(app.current?.querySelectorAll<HTMLElement>('[data-row]') ?? [])];
  const shape = (i: number) => {
    was.current = rows().map((r) => r.getBoundingClientRect().top);
    setTurned(!still);
    setForm(i);
  };
  useLayout(() => {
    if (still) return;
    rows().forEach((row, n) => {
      const from = was.current[n];
      const moved = from === undefined ? 0 : from - row.getBoundingClientRect().top;
      if (moved)
        row.animate([{ transform: `translateY(${moved}px)` }, { transform: 'none' }], {
          duration: 620,
          easing: 'cubic-bezier(.16,1,.3,1)',
        });
    });
    was.current = [];
  }, [form, still]);
  useFirstSight(app, () => {
    if (!still) [1, 2, 3].forEach((n) => after(n * 2600 - 1000, () => shape(n)));
  });
  const [moveName, tasks, tied] = t.move as unknown as [string, [string, string][], string];
  const [c0, c1, c2, c3] = t.cols;
  return (
    <section className={c('band shape')} id="shape">
      <div className={c('head')}>
        <h2>{t.sh_t}</h2>
        <p>{t.sh_p}</p>
      </div>
      <div className={c('morph')}>
        <ol className={c('turns')}>
          {t.turns.map(([when, said, done], i) => (
            <li key={when}>
              <button
                type="button"
                className={i < form ? c('past') : undefined}
                aria-pressed={i === form}
                onClick={() => {
                  stop();
                  shape(i);
                }}
              >
                <span className={c('when')}>{when}</span>
                <span className={c('say')}>{said}</span>
                <span className={c('done')}>{done}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className={c('apps')}>
          <p className={c('now')}>{t.turns[form]![1]}</p>
          <div className={c('kept app', turned && 'turned')} data-f={form} ref={app}>
            <header>
              <i className={c('dot d0')} />
              <b>{t.week_app}</b>
            </header>
            <div className={c('x xh')}>
              <span>{c0}</span>
              <span className={c('cat')}>{c1}</span>
              <span className={c('by')}>{c2}</span>
              <span className={c('sum')}>{c3}</span>
            </div>
            {t.spent.map(([name, category, sum], n) => (
              <div key={name} data-row="">
                {form >= 2 ? <div className={c('grp')}>{category}</div> : null}
                <div className={c('x', form === 3 && !n && 'tied')}>
                  <b>
                    {name}
                    <LinkMark />
                  </b>
                  <span className={c('cat')}>{category}</span>
                  <span className={c('by')}>{t.by}</span>
                  <span className={c('sum')}>{sum}</span>
                </div>
              </div>
            ))}
            {form === 3 ? (
              <div className={c('new')}>
                <header>
                  <i className={c('dot d4')} />
                  <b>{moveName}</b>
                </header>
                {tasks.map(([title, date]) => (
                  <div key={title} className={c('task')}>
                    <b>{title}</b>
                    <span>{date}</span>
                  </div>
                ))}
                <div className={c('task tie')}>
                  <b>{t.spent[0]![0]}</b>
                  <span className={c('rel')}>
                    <LinkMark />
                    {tied}
                  </span>
                </div>
              </div>
            ) : null}
          </div>
          <div className={c('safe')}>
            <span>
              <Tick />
            </span>
            <b>{t.safe[0]}</b>
            <span>{t.safe[1]}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

const CONNECT = [
  ['claude', 'Claude'],
  ['chatgpt', 'ChatGPT'],
  ['mistral', 'Mistral'],
  ['cursor', 'Cursor'],
] as const;

/** One week, several assistants, one place: leaving one of them moves nothing. */
export function Assistants({ t, address }: Readonly<{ t: LandingTexts; address: string }>) {
  const { after } = useTimers();
  const [left, setLeft] = useState(false);
  const [seen, setSeen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [wires, setWires] = useState<string[]>([]);
  const week = useRef<HTMLDivElement>(null);
  useFirstSight(week, () => setSeen(true), 0.3);
  useEffect(() => {
    const box = week.current;
    if (!box) return;
    const draw = () => {
      const o = box.getBoundingClientRect();
      const low = innerWidth <= 900;
      const said = [...box.querySelectorAll('[data-said]')];
      const rows = [...box.querySelectorAll('[data-kept]')];
      setWires(
        said.map((s, i) => {
          const a = s.getBoundingClientRect();
          const b = rows[i]!.getBoundingClientRect();
          const y1 = a.top - o.top + a.height / 2;
          const y2 = b.top - o.top + b.height / 2;
          const x2 = b.left - o.left;
          if (low) {
            const g = 4 + i * 7;
            return `M${a.left - o.left - 7} ${y1} C${g} ${y1} ${g} ${y1 + 6} ${g} ${y1 + 26} V${y2 - 26} C${g} ${y2 - 6} ${g} ${y2} ${x2} ${y2}`;
          }
          const x1 = a.right - o.left;
          const half = (x2 - x1) / 2;
          return `M${x1} ${y1} C${x1 + half} ${y1} ${x2 - half} ${y2} ${x2} ${y2}`;
        }),
      );
    };
    const watch = new ResizeObserver(draw);
    watch.observe(box);
    void document.fonts.ready.then(draw);
    return () => watch.disconnect();
  }, []);
  return (
    <section className={c('band ai')} id="ai">
      <div className={c('head')}>
        <h2>
          <span>{t.ai_t1}</span> <span>{t.ai_t2}</span>
        </h2>
        <p>{t.ai_p}</p>
      </div>
      <div className={c('week', seen && 'go')} ref={week}>
        <svg aria-hidden="true">
          {wires.map((d, i) => (
            <path key={i} pathLength={1} d={d} className={left && !i ? c('gone') : undefined} />
          ))}
        </svg>
        <ol className={c('says')}>
          {t.week.map(([who, when, text], i) => (
            <li key={when} data-said="" className={left && !i ? c('gone') : undefined}>
              <div className={c('by')}>
                <Face who={who!} />
                <span>
                  {[when, nameOf(who!, t), left && !i && t.gone].filter(Boolean).join(' · ')}
                </span>
              </div>
              <p>{text}</p>
            </li>
          ))}
        </ol>
        <div className={c('one')}>
          <div className={c('kept')}>
            <header>
              <i className={c('dot d0')} />
              <b>{t.week_app}</b>
            </header>
            {t.week.map(([who, , , title, sum]) => (
              <div key={title} className={c('r')} data-kept="">
                <Face who={who!} />
                <b>{title}</b>
                <span>{sum}</span>
              </div>
            ))}
            <div className={c('tot')}>
              <span>{t.week_total}</span>
              <b>{t.total}</b>
            </div>
          </div>
          <div className={c('quit')}>
            <button
              className={c('btn sec')}
              type="button"
              aria-pressed={left}
              onClick={() => setLeft(!left)}
            >
              {left ? t.back : t.quit}
            </button>
            <p aria-live="polite">{left ? t.quit_said : ''}</p>
          </div>
        </div>
      </div>
      <div className={c('link')}>
        <ul className={c('brands')}>
          {CONNECT.map(([logo, name]) => (
            <li key={logo}>
              <img src={`/landing/${logo}.svg`} alt="" width={34} height={34} />
              {name}
            </li>
          ))}
          <li>
            <img src="/landing/modelcontextprotocol.svg" alt="" width={24} height={24} />
            <span>{t.ai_any}</span>
          </li>
        </ul>
        <div>
          <h3>{t.ai_how}</h3>
          <ol className={c('steps')}>
            <li>
              <div>
                <span>{t.s1}</span>
                <div className={c('addr')}>
                  <span className={c('mono')}>{address}</span>
                  <button
                    className={c('btn pri')}
                    type="button"
                    aria-live="polite"
                    onClick={() =>
                      void copyText(address).then((done) => {
                        if (!done) return;
                        setCopied(true);
                        after(1800, () => setCopied(false));
                      })
                    }
                  >
                    {copied ? t.copied : t.copy}
                  </button>
                </div>
              </div>
            </li>
            <li>{t.s2}</li>
            <li>{t.s3}</li>
          </ol>
          <p className={c('note')}>{t.ai_note}</p>
        </div>
      </div>
    </section>
  );
}

/** What was changed, by whom, with which words; each line can be undone. */
export function Mistakes({ t }: Readonly<{ t: LandingTexts }>) {
  const [off, setOff] = useState<number[]>([]);
  return (
    <section className={c('band err')}>
      <div>
        <h2>{t.err_t}</h2>
        <p className={c('t')}>{t.err_p}</p>
      </div>
      <div className={c('hist')} aria-live="polite">
        <h3>{t.today}</h3>
        {t.history.map(([who, name, what, said, at], i) => (
          <div key={at} className={c('h', off.includes(i) && 'off')}>
            <Face who={who!} />
            <div>
              <span className={c('w')}>
                <b>{name}</b> {what}
              </span>
              <span className={c('q')}>
                {said} · <span className={c('mono')}>{at}</span>
              </span>
            </div>
            <Undo
              off={off.includes(i)}
              t={t}
              onClick={() => setOff(off.includes(i) ? off.filter((n) => n !== i) : [...off, i])}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
