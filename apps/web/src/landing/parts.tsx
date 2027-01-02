import type { ReactNode } from 'react';
import { Mascot, type Mood } from '@trame/design';
import { c } from './motion.ts';
import type { LandingTexts } from './texts.ts';

const line = (d: string) => (
  <svg
    className={c('ic')}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);
export const Back = () => line('M9 7 4.5 11.5 9 16M5 11.5h9a5 5 0 0 1 0 10h-3');
export const Clip = () =>
  line(
    'M19 11.5 12 18.5a4.5 4.5 0 0 1-6.4-6.4l7.5-7.5a3 3 0 0 1 4.3 4.3l-7.5 7.4a1.5 1.5 0 0 1-2.1-2.1l6.5-6.5',
  );
export const Go = () => line('M5 12h14M13 6l6 6-6 6');
export const Down = () => line('M12 5v14M6 13l6 6 6-6');
export const Tick = () => line('M5 12.5 10 17.5 19.5 7');
export const Plus = () => line('M12 5v14M5 12h14');
export const Pause = () => line('M8 5v14M16 5v14');
export const Play = () => line('M8 5.5 18.5 12 8 18.5z');
export const Mic = () => line('M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3');
export const Pen = () => line('M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4');
export const Phone = () =>
  line(
    'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  );
export const Find = () => line('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.5 16.5 21 21');
export const Bars = () => line('M4 7h16M4 12h16M4 17h16');

export const Mark = () => (
  <svg
    viewBox="8 7 48 48"
    fill="none"
    strokeWidth="6.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M29 25V49" stroke="currentColor" />
    <path d="M12 24H38C48 24 50 12 43 12C36 12 37 24 52 24" stroke="#f6b93b" />
  </svg>
);

/** The mark and the name: they lead home. */
export function Logo({ href, label }: Readonly<{ href: string; label: string }>) {
  return (
    <a className={c('logo')} href={href} aria-label={label}>
      <i>
        <Mark />
      </i>
      Trame
    </a>
  );
}

export const AIS = { chatgpt: 'ChatGPT', claude: 'Claude', muse: 'Muse' } as const;
const LOGOS: Record<string, string> = {
  chatgpt: '/landing/chatgpt.svg',
  claude: '/landing/claude.svg',
  muse: '/landing/muse.svg',
  gmail: '/logos/gmail.svg',
};
/** The logo of who heard it or sent it; Trame's own mark otherwise. */
export const Face = ({ who }: Readonly<{ who: string }>) =>
  LOGOS[who] ? (
    <span className={c('lg')}>
      <img src={LOGOS[who]} alt="" width={19} height={19} />
    </span>
  ) : (
    <span className={c('lg mk')}>
      <Mark />
    </span>
  );

export const Pal = ({ mood }: { mood: Mood }) => (
  <div className={c('pal')} aria-hidden="true">
    <Mascot kind="panda" mood={mood} />
  </div>
);

/** One thing of daily life, drawn in the mascot's colours. */
export const Thing = ({ name }: { name: string }) => (
  <img
    className={c('obj')}
    src={`/landing/things/${name}.svg`}
    alt=""
    width={56}
    height={56}
    loading="lazy"
  />
);

export const Head = ({ name, tag }: Readonly<{ name: string; tag?: ReactNode }>) => (
  <p className={c('head')}>
    <i className={c('dot')} />
    <b>{name}</b>
    {tag ? <span className={c('tag')}>{tag}</span> : null}
  </p>
);
export const Row = ({
  name,
  more,
  end,
}: Readonly<{ name: string; more?: string; end?: string }>) => (
  <li>
    <div>
      <b>{name}</b>
      {more ? <small>{more}</small> : null}
    </div>
    {end ? <span className={c('n')}>{end}</span> : null}
  </li>
);
export const Sum = ({ of }: Readonly<{ of: string[] }>) => (
  <p className={c('sum')}>
    <span>{of[0]}</span>
    <b className={c('n')}>{of[1]}</b>
  </p>
);

/** A CSS number given to the style: how long a bar is, from 0 to 1. */
export const size = (name: 'w' | 'h', value: number) => ({ [`--${name}`]: value }) as object;
export function BarList({ bars }: Readonly<{ bars: (string | number)[][] }>) {
  const most = Math.max(...bars.map((bar) => Number(bar[1])));
  return (
    <ul className={c('bars')}>
      {bars.map(([name, value, said]) => (
        <li key={name}>
          <span>{name}</span>
          <i style={size('w', Number(value) / most)} />
          <b className={c('n')}>{said}</b>
        </li>
      ))}
    </ul>
  );
}

/** A row of choices, one pressed. */
export function Opts({
  items,
  on,
  onPick,
  className = 'opts',
}: Readonly<{
  items: ReactNode[];
  on: number;
  onPick: (index: number) => void;
  className?: string;
}>) {
  return (
    <div className={c(className)} role="group">
      {items.map((item, i) => (
        <button key={i} type="button" aria-pressed={i === on} onClick={() => onPick(i)}>
          {item}
        </button>
      ))}
    </div>
  );
}

export const Faq = ({ of }: Readonly<{ of: string[][] }>) => (
  <div className={c('faq')}>
    {of.map(([question, answer]) => (
      <details key={question}>
        <summary>
          {question}
          <Plus />
        </summary>
        <p>{answer}</p>
      </details>
    ))}
  </div>
);

/** The two plans, each with its own way in; the whole list on the page that explains. */
export function Plans({
  t,
  lang,
  yearly = false,
  whole = false,
  signedIn,
}: Readonly<{
  t: LandingTexts;
  lang: string;
  yearly?: boolean;
  whole?: boolean;
  signedIn: boolean;
}>) {
  const euro = (n: number) => (lang === 'en' ? `€${n}` : `${n}\u00a0€`);
  const plan = (name: string, items: string[], paid: boolean) => (
    <div className={c('plan', paid && 'plus')}>
      <h3>{name}</h3>
      <p className={c('price')}>
        <b>{euro(paid ? (yearly ? 70 : 7) : 0)}</b> {paid ? (yearly ? t.per_y : t.per_m) : null}
      </p>
      <ul>
        {items.map((item) => (
          <li key={item}>
            <Tick />
            <span>{item}</span>
          </li>
        ))}
      </ul>
      <a
        className={c('btn', paid ? 'soft' : 'sec')}
        href={signedIn ? (paid ? '/plan' : '/') : paid ? '/sign-up?plan=plus' : '/sign-up'}
      >
        {paid ? t.plan_plus : t.plan_free}
      </a>
    </div>
  );
  return (
    <div className={c('duo')}>
      {plan(t.free, whole ? t.free_l : t.plans[0]!.short, false)}
      {plan(t.plus, whole ? t.plus_l : t.plans[1]!.short, true)}
    </div>
  );
}

/** Copies, and says so for a moment. The text stays selectable when the browser refuses. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
