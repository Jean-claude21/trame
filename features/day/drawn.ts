import {
  gapsOf,
  freeMinutes,
  wornByEntry,
  wornByTitle,
  wornByTopic,
  type DayType,
  type Doable,
  type Gap,
  type Hours,
  type Worn,
} from '@trame/contracts';
import type { Account } from '@trame/accounts';
import { withAccount, type Database } from '@trame/platform';
import { looksIn } from '@trame/structure';
import { minutesOf } from './domain.ts';

/** How the day is drawn (spec 137): what each thing wears, and the time left between them. */
export interface Dressed {
  /** By list. */
  lists: Map<string, Worn>;
  topics: Worn[];
}

/** What the lists and topics of every space wear, read in one go. */
export function dressOf(db: Database, account: Account, types: DayType[]): Promise<Dressed> {
  return withAccount(db, account.id, async (c) => {
    const { rows } = await c.query<{
      id: string;
      spaceId: string;
      name: string;
      icon: string | null;
      hue: number;
      types: string[];
    }>(
      `select a.id, a.space_id as "spaceId", a.name, a.icon, a.hue,
              array(select t.id from types t where t.app_id = a.id) as types
         from apps a join members m on m.space_id = a.space_id and m.account_id = $1
        order by a.created_at, a.id`,
      [account.id],
    );
    const spaces = [...new Set([...types.map((t) => t.spaceId), ...rows.map((a) => a.spaceId)])];
    const looks = new Map<string, Awaited<ReturnType<typeof looksIn>>>();
    for (const id of spaces) looks.set(id, await looksIn(c, id));
    const topic = new Map(rows.flatMap((a) => a.types.map((t) => [t, a] as const)));
    return {
      lists: new Map(
        types.map((t) => [t.id, wornByEntry(t, topic.get(t.id) ?? null, looks.get(t.spaceId))]),
      ),
      topics: rows.map((a) => wornByTopic(a, looks.get(a.spaceId))),
    };
  });
}

export interface HeldEvent {
  title: string;
  at: string | null;
  to: string | null;
  place?: string;
  meet?: string;
}
/** What has no end said is counted for an hour. */
const spanOf = (at: string, to?: string | null): Hours => {
  const from = minutesOf(at);
  const end = to ? minutesOf(to) : from + 60;
  // An event that ends the next day fills the evening.
  return { from, to: end > from ? end : 24 * 60 };
};
export const spansOf = (events: HeldEvent[]) =>
  events.flatMap((e) => (e.at ? [spanOf(e.at, e.to)] : []));

/** The time left, once what has its hour today is on the thread too. */
export function timeLeft(
  events: HeldEvent[],
  day: { priorities: Doable[]; later: Doable[] },
  now: number,
): { free: number; gaps: Gap[] } {
  const timed = [...day.priorities, ...day.later].filter((t) => t.days === 0 && t.at);
  const busy = [...spansOf(events), ...timed.map((t) => spanOf(t.at!))];
  // What is for a later day stays there: only what is late, for today or without a day is offered.
  const waiting = day.priorities.filter((t) => t.timed && !t.at && (t.days ?? 0) <= 0);
  return { free: freeMinutes(busy, now), gaps: gapsOf(busy, now, waiting) };
}

export const dressEvents = (events: HeldEvent[], topics: Worn[]) =>
  events.map((e) => ({ ...e, look: wornByTitle(e.title, topics) }));
