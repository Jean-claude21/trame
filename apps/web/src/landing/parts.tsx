import type { ReactNode } from 'react';
import { Mascot, type MascotKind, type Mood } from '@trame/design';
import { c } from './motion.ts';
import type { LandingTexts } from './texts.ts';

const line = (d: string) => (
  <svg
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
export const Tick = () => line('M5 12.5 10 17.5 19.5 7');
export const Plus = () => line('M12 5v14M5 12h14');
export const Bell = () => line('M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4');
export const LinkMark = () =>
  line(
    'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  );
const Mark = ({ width = 1.8 }: { width?: number }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={width}
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M4 7H20M12 4V5.2M12 8.8V20M7.5 13H10.4M13.6 13H16.5" />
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

const NAMES: Record<string, string> = { claude: 'Claude', chatgpt: 'ChatGPT' };
export const nameOf = (who: string, t: LandingTexts) => NAMES[who] ?? t.by_voice;
export const toldTo = (who: string, t: LandingTexts) =>
  NAMES[who] ? `${t.said_to} ${NAMES[who]}` : t.by_voice;

/** The logo of the assistant that heard it; Trame's own mark when it was said aloud. */
export function Face({ who }: Readonly<{ who: string }>) {
  return (
    <span className={c('lg')}>
      {who === 'voice' ? (
        <span style={{ color: '#4a50d6' }}>
          <Mark width={2} />
        </span>
      ) : (
        <img src={`/landing/${who}.svg`} alt="" width={20} height={20} />
      )}
    </span>
  );
}

export function Undo({
  off,
  t,
  onClick,
}: Readonly<{ off: boolean; t: LandingTexts; onClick: () => void }>) {
  return (
    <button className={c('undo')} type="button" onClick={onClick}>
      <Back />
      <span>{off ? t.redo : t.undo}</span>
    </button>
  );
}

export const Bird = ({ kind = 'weaver', mood }: { kind?: MascotKind; mood: Mood }) => (
  <Mascot kind={kind} mood={mood} />
);

/** A row of choices, one pressed. */
export function Opts({
  items,
  on,
  onPick,
  className = '',
}: Readonly<{
  items: ReactNode[];
  on: number;
  onPick: (index: number) => void;
  className?: string;
}>) {
  return (
    <div className={c('opts')}>
      {items.map((item, i) => (
        <button
          key={i}
          type="button"
          className={className ? c(className) : undefined}
          aria-pressed={i === on}
          onClick={() => onPick(i)}
        >
          {item}
        </button>
      ))}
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
