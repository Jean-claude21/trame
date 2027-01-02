import { useCallback, useEffect, useState } from 'react';
import type { AimedAt, Doable, Gap, Progress, Reason, Worn } from '@trame/contracts';
import { call } from '@/shared/data/api.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { formatAmount, formatNumber } from '@/shared/words/format.ts';
import { myTimeZone } from '@/shared/words/routines.ts';
import * as m from '@/paraglide/messages.js';

export type Who = 'you' | 'trame' | 'both';
export type First = Doable & { who: Who | null; how: string };
export interface Day {
  events: {
    title: string;
    at: string | null;
    to: string | null;
    place?: string;
    meet?: string;
    look: Worn;
  }[];
  free: number | null;
  gaps: Gap[];
  priorities: First[];
  later: Doable[];
  someday: Doable[];
  aims: AimedAt[];
  reached: number;
  /** What the entries of each list wear. */
  looks: Record<string, Worn>;
  lists: { doable: boolean; aimed: boolean };
}

const two = (n: number) => String(n).padStart(2, '0');
/** A day of the person's own calendar, `n` days from now. */
export const dayIn = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
const asked = () => {
  const now = new Date();
  return {
    today: dayIn(0),
    now: `${two(now.getHours())}:${two(now.getMinutes())}`,
    timeZone: myTimeZone(),
  };
};

/** The day across every space, read again after each write and when the person comes back. */
export function useDay(): { day: Day | null; failed: boolean; read: () => Promise<void> } {
  const { revision } = useConsole();
  const [day, setDay] = useState<Day | null>(null);
  const [failed, setFailed] = useState(false);
  const read = useCallback(async () => {
    try {
      const ask = asked();
      const now = await call<Day>('GET', `/v1/me/day?${new URLSearchParams(ask)}`);
      setDay(now);
      setFailed(false);
      // Who can do it comes after: the page never waits for an AI.
      if (now.priorities.some((t) => t.who === null)) {
        const { hands } = await call<{ hands: { id: string; who: Who; how: string }[] }>(
          'POST',
          '/v1/me/day/hands',
          ask,
        ).catch(() => ({ hands: [] }));
        const of = new Map(hands.map((h) => [h.id, h]));
        setDay((d) =>
          d === now
            ? { ...now, priorities: now.priorities.map((t) => ({ ...t, ...of.get(t.id) })) }
            : d,
        );
      }
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => void read(), [read, revision]);
  useEffect(() => {
    const back = () => void read();
    window.addEventListener('focus', back);
    return () => window.removeEventListener('focus', back);
  }, [read]);
  return { day, failed, read };
}

/** Why it is here, in words. */
export function reasonText(r: Reason): string {
  if (r.code === 'late') return m.day_late({ count: r.days });
  if (r.code === 'today') return m.day_due_today();
  if (r.code === 'soon') return m.day_soon({ count: r.days });
  if (r.code === 'aim') return m.day_for_aim({ title: r.title });
  return m.day_pushed({ count: r.times });
}

/** « 1 h 20 »; under an hour, the minutes alone. */
export const spanText = (minutes: number) =>
  minutes < 60
    ? m.day_minutes({ count: minutes })
    : minutes % 60
      ? m.day_hours_minutes({ hours: Math.floor(minutes / 60), minutes: two(minutes % 60) })
      : m.day_hours({ hours: minutes / 60 });

const figureText = (p: Progress, n: number) =>
  p.by === 'done'
    ? formatNumber(n)
    : p.currency
      ? formatAmount({ amount: String(n), currency: p.currency })
      : formatNumber(n, p.unit ? { unit: p.unit } : {});
export const progressText = (p: Progress): string =>
  p.by === 'done'
    ? m.aim_done_of({ done: p.now, of: p.target })
    : m.aim_figure({ now: figureText(p, p.now), target: figureText(p, p.target) });
/** What the ring holds: the figure, then what it goes to; the unit is said once. */
export const ringText = (p: Progress) => ({
  now: p.by === 'figure' && p.currency ? figureText(p, p.now) : formatNumber(p.now),
  target: m.aim_of({
    target: p.by === 'figure' && p.currency ? formatNumber(p.target) : figureText(p, p.target),
  }),
});
