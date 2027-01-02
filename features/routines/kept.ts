import { waysOf } from '@trame/contracts';
import type { Channel, RoutineWhat, RoutineWhen, Where } from './domain.ts';

/** A routine as it is kept, and who is told when its next time changes. */
export interface Routine {
  id: string;
  spaceId: string;
  accountId: string;
  when: RoutineWhen;
  what: RoutineWhat;
  where: Where;
  timeZone: string;
  paused: boolean;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastState: 'sent' | 'nothing' | 'failed' | 'running' | null;
  lastDetail: string | null;
  /** For one made of rules (spec 104): what its trial found, and the agreements in a row. */
  tried: unknown;
  trust: number;
}

/** What a Change sets on a routine: compared to undo it, run times aside. */
export interface RoutineState {
  when: RoutineWhen;
  what: RoutineWhat;
  where: Where;
  timeZone: string;
  paused: boolean;
}

export const routineState = (r: RoutineState): RoutineState => ({
  when: r.when,
  what: r.what,
  where: r.where,
  timeZone: r.timeZone,
  paused: r.paused,
});

export const COLUMNS = `id, space_id as "spaceId", account_id as "accountId", schedule as "when",
  action as "what", coalesce(to_jsonb(channels), to_jsonb(channel)) as "where", time_zone as "timeZone", paused,
  next_run_at as "nextRunAt", last_run_at as "lastRunAt", last_state as "lastState",
  last_detail as "lastDetail", tried, trust`;

/** The two columns a routine's ways are kept in: the first, and all of them when there are several. */
export const kept = (where: Where): [Channel, Channel[] | null] => [
  waysOf(where)[0]!,
  Array.isArray(where) ? where : null,
];

// The clock learns of each new wake-up without asking the database (startRoutineClock).
export const watchers = new Set<(at: Date) => void>();

export const scheduled = (at: Date | null) => {
  if (at) for (const watch of watchers) watch(at);
};
