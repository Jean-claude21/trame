import { shortMonth, spokenDay } from '@/shared/words/format.ts';

/** A day on a calendar's leaf: when something comes back. */
export const Leaf = ({ on }: Readonly<{ on: string }>) => (
  <time className="leaf" dateTime={on} aria-label={spokenDay(on)}>
    <small>{shortMonth(on)}</small>
    {Number(on.slice(8, 10))}
  </time>
);
