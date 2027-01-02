/**
 * The free time of a day (spec 137), between what has its hour: minutes counted from midnight. One
 * pure reading for the thread of the home page and the figure above it.
 */
export interface Hours {
  from: number;
  to: number;
}
/** The day is read until the evening. */
export const EVENING = 21 * 60;
/** Under an hour, free time is not worth a card. */
export const WORTH = 60;
/** Between two things, time to breathe before the next begins. */
const BREATH = 15;

export function freeSpans(busy: Hours[], now: number, end = EVENING): Hours[] {
  const free: Hours[] = [];
  let at = now;
  for (const b of [...busy].sort((a, c) => a.from - c.from)) {
    if (b.to <= at || b.from >= end) continue;
    if (b.from > at) free.push({ from: at, to: b.from });
    at = Math.max(at, b.to);
  }
  if (at < end) free.push({ from: at, to: end });
  return free;
}
/** How much of the day is left between what the calendar holds, in minutes. */
export const freeMinutes = (busy: Hours[], now: number, end?: number) =>
  freeSpans(busy, now, end).reduce((sum, s) => sum + s.to - s.from, 0);

export const clockOf = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

export interface Gap {
  from: string;
  /** What comes next begins then; null: nothing more until the evening. */
  to: string | null;
  /** What could be done there, and when. */
  idea: { id: string; title: string; at: string } | null;
}
/**
 * The spans worth showing, each with one thing that has no hour yet, in their order. The last one of
 * the day is shown only when it has something to offer.
 */
export function gapsOf(
  busy: Hours[],
  now: number,
  waiting: { id: string; title: string }[],
  end = EVENING,
): Gap[] {
  const left = [...waiting];
  return freeSpans(busy, now, end).flatMap(({ from, to }) => {
    // From now on: said at the next quarter.
    const start = from === now ? Math.ceil(from / 15) * 15 : from;
    if (to - start < WORTH) return [];
    const at = Math.ceil((start + BREATH) / 30) * 30;
    const next = at + WORTH / 2 <= to ? left.shift() : undefined;
    const last = to === end && !busy.some((b) => b.from === end);
    if (last && !next) return [];
    return {
      from: clockOf(start),
      to: last ? null : clockOf(to),
      idea: next ? { id: next.id, title: next.title, at: clockOf(at) } : null,
    };
  });
}
