import { whereEntries, type TableField, type Where } from '@trame/contracts';
import { z } from 'zod';

/** One thing that may wake a rule: named for good, so that it is done once. */
export interface Woken {
  key: string;
  title: string;
  /** What its steps read as `{0}`. */
  about: Record<string, unknown>;
  /** The routines it comes through. */
  chain: string[];
  at: string;
}
export type Verdict = 'yes' | 'no' | 'unsure';
export type EventState = 'started' | 'no' | 'held' | 'left' | 'failed';
/** Why the person is asked: the AI is unsure, there are many at once, the day's limit is reached. */
export type Why = 'unsure' | 'many' | 'limit';

/** More than this at once is one question to the person, not as many acts. */
export const TOGETHER = 10;
/** The routines one thing may go through, the first included. */
export const CHAIN = 3;
/** After this many agreements in a row, doing it alone is offered. */
export const TRUSTED = 10;
/** How far back a trial looks, and how many of what it found the AI judges. */
export const TRIAL_DAYS = 30;
export const TRIAL_JUDGED = 10;

export const Held = z.object({
  answer: z.enum(['go', 'leave']),
  /** Some of them only; all when left out. */
  events: z.array(z.uuid()).max(500).optional(),
});

/** Whether a rule may begin from something that came through these routines: never itself, never too far. */
export const follows = (chain: string[], routine: string) =>
  !chain.includes(routine) && chain.length < CHAIN;

export const meets = (
  values: Record<string, unknown>,
  fields: TableField[],
  where: Where | undefined,
  today: string,
) => whereEntries([{ id: '', values }], fields, where, today).length > 0;

/**
 * Whether a write makes an entry meet the conditions: added so, or changed into it. Already so before, a
 * change is nothing new; with no condition at all, each change counts.
 */
export function becomes(
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  fields: TableField[],
  where: Where | undefined,
  today: string,
  only?: 'added' | 'changed',
): boolean {
  if (only === (before ? 'added' : 'changed')) return false;
  if (!meets(after, fields, where, today)) return false;
  return !before || !where?.rules.length || !meets(before, fields, where, today);
}

/** The values the conditions read: what they are names a case, so that a date that moves is a new one. */
export const readBy = (where: Where | undefined, values: Record<string, unknown>) => {
  const keys = (where?.rules ?? [])
    .flatMap((r) => ('rules' in r ? r.rules : [r]))
    .map((c) => c.field.split('.')[0]!);
  return [...new Set(keys)].sort().map((k) => [k, values[k] ?? null]);
};

/** What is left to the trust after a work: one more agreement, or back to the start. */
export const trustAfter = (trust: number, went: 'agreed' | 'alone' | 'wrong') =>
  went === 'wrong' ? 0 : went === 'agreed' ? trust + 1 : trust;
