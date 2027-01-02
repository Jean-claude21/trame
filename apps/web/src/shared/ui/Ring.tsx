import type { CSSProperties, ReactNode } from 'react';

const ROUND = 2 * Math.PI * 42;
/** Room left between the two ends, so that round tips do not touch. */
const GAP = 18;

/** How far along, as an open ring with its figure inside. `share` is from 0 to 1; null: not measured. */
export function Ring({
  share,
  label,
  hue,
  children,
}: Readonly<{
  share: number | null;
  label: string;
  hue?: number | undefined;
  children: ReactNode;
}>) {
  const part = Math.max(0, Math.min(1, share ?? 0));
  const room = ROUND - 2 * GAP;
  const done = part >= 1 ? ROUND : part * room;
  const left = part <= 0 ? ROUND : part >= 1 ? 0 : room - done;
  return (
    <span
      className={`ring${part >= 1 ? ' full' : ''}${hue === undefined ? '' : ' tinted'}`}
      style={hue === undefined ? undefined : ({ '--hue': hue } as CSSProperties)}
      role="img"
      aria-label={label}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {left ? (
          <circle
            className="ring-l"
            cx="50"
            cy="50"
            r="42"
            strokeDasharray={part ? `${left} ${ROUND}` : undefined}
            strokeDashoffset={part ? -(done + GAP * 1.5) : undefined}
          />
        ) : null}
        {done ? (
          <circle
            className="ring-d"
            cx="50"
            cy="50"
            r="42"
            strokeDasharray={`${Math.max(done, 0.1)} ${ROUND}`}
            strokeDashoffset={part >= 1 ? 0 : -GAP / 2}
          />
        ) : null}
      </svg>
      <span>{children}</span>
    </span>
  );
}
