import type { MomentRule, Condition, Where } from '@trame/contracts';

/** Another hour of the same days (spec 083). */
export interface Clock {
  hour: number;
  minute?: number;
}
/** When a routine wakes: an hour and a minute in its time zone (spec 025). Monday is day 0. */
export type RoutineWhen =
  | { kind: 'daily'; hour: number; minute?: number; more?: Clock[] }
  | { kind: 'weekly'; day: number; hour: number; minute?: number; more?: Clock[] }
  /** The last day when the month is shorter; every month when none is named. */
  | {
      kind: 'monthly';
      day: number;
      months?: number[];
      hour: number;
      minute?: number;
      more?: Clock[];
    }
  | {
      kind: 'deadline';
      type: string;
      field: string;
      days: number[];
      hour: number;
      minute?: number;
    }
  /** Exact moments, or times before a date: one entry's or each entry's (spec 047). */
  | ({ kind: 'moments'; entry?: string; type?: string; field?: string } & MomentRule)
  /** When something happens (spec 104). */
  | {
      kind: 'event';
      on: 'entry' | 'mail' | 'routine' | 'press';
      type?: string;
      only?: 'added' | 'changed';
      routine?: string;
    };
export type RoutineWhat =
  | { kind: 'remind'; text: string }
  | { kind: 'skill'; skill: string; text?: string }
  | { kind: 'create'; type: string; template: string }
  /** Work asked of Trame's own AI (spec 049). */
  | { kind: 'ask'; text: string; skill?: string }
  /** The notes that wait, filed by Trame's own AI (spec 062). */
  | { kind: 'tidy' }
  /** The space, copied readable in the person's Drive (spec 063). */
  | { kind: 'copy' }
  /** The person's day in one message (spec 075). */
  | { kind: 'morning' }
  /** What Trame looks for and proposes (spec 083). */
  | { kind: 'ideas'; tools?: string[]; text?: string }
  /** A service brings rows into a collection (spec 092). */
  | (ServiceAsked & {
      kind: 'bring';
      list?: string;
      unique?: string;
      map: Record<string, string>;
      set?: Record<string, unknown>;
      follow?: string[];
      same?: string[];
      tell?: Condition;
      type?: string;
    })
  /** One action of a service, frozen as agreed (spec 092). */
  | (ServiceAsked & {
      kind: 'act';
      after?: { entry: string; values: Record<string, unknown> };
    })
  /** Conditions, then steps, as far as the person lets it go (spec 104). */
  | {
      kind: 'rule';
      name: string;
      of?: string;
      if: { where?: Where; judged?: string };
      steps: { name: string; use: string }[];
      level: 'propose' | 'ask' | 'alone';
      perDay: number;
    };
export interface ServiceAsked {
  /** The most it may cost in a month, in euros (spec 093). */
  monthly?: number;
  name: string;
  tool: string;
  action: string;
  input: Record<string, unknown>;
}

/** The ways that reach the person (spec 079): one, or several at once. */
export type Way = 'device' | 'messenger' | 'email';
export interface RoutineInput {
  when: RoutineWhen;
  what: RoutineWhat;
  /** Left out only by a routine that writes: it stays in the space. */
  where?: Way | 'chat' | 'space' | Way[];
  timeZone: string;
  paused?: boolean;
}

export interface Routine extends RoutineInput {
  id: string;
  spaceId: string;
  accountId: string;
  paused: boolean;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastState: 'sent' | 'nothing' | 'failed' | 'running' | null;
  lastDetail: string | null;
  /** What its trial found, and the agreements in a row, when it is made of rules. */
  tried?: unknown;
  trust?: number;
}
