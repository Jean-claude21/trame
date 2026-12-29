/** A copy each night, kept so many days (spec 090). */
export const KEPT_DAYS = 14;
/** In UTC, on the hour: the database is awake for the other work of the night. */
export const HOUR = 2;
/** Past this age, the last copy is late. */
export const LATE_MS = 26 * 3_600_000;

const NAME = /^trame-(\d{4}-\d{2}-\d{2})\.dump$/;

export const nameOf = (at: Date): string => `trame-${at.toISOString().slice(0, 10)}.dump`;

/** The copies of a folder, newest first; anything else there is not ours. */
export const copiesIn = (names: string[]): string[] =>
  names
    .filter((n) => NAME.test(n))
    .sort()
    .reverse();

/** The ones too old to keep. Counted in copies: while none is made, none is thrown away. */
export const tooOld = (names: string[]): string[] => copiesIn(names).slice(KEPT_DAYS);

/** When the next copy is made: at the usual hour, or at the next one when the last is late. */
export function nextAt(now: Date, last: Date | null): Date {
  const at = new Date(now);
  if (!last || now.getTime() - last.getTime() > LATE_MS) {
    at.setUTCHours(at.getUTCHours() + 1, 0, 0, 0);
    return at;
  }
  at.setUTCHours(HOUR, 0, 0, 0);
  if (at.getTime() <= now.getTime()) at.setUTCDate(at.getUTCDate() + 1);
  return at;
}
