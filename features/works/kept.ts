import type { Database, Scoped } from '@trame/platform';
import type { Account } from '@trame/accounts';
import {
  type KeptStep,
  type Step,
  type WorkState,
  type StepState,
  type Unit,
  stateOf,
} from './domain.ts';

/** How one doing of a step ended. */
export type Outcome =
  | { state: 'done'; result: string }
  | { state: 'failed'; detail: string }
  | { state: 'waiting'; callId: string };
export interface Doing {
  account: Account;
  spaceId: string;
  timeZone: string;
  step: KeptStep;
  input: Record<string, unknown>;
  /** What was done until now, in words, for a step that thinks. */
  before: string;
  /** The routine it works for: what it costs is told by routine. */
  routine?: string | undefined;
  /** Names this doing for good: written on the call, looked up after a stop. */
  unit: string;
  /** What it costs is counted for it, up to this. */
  work: { id: string; most: number };
}
/** What does the steps: Trame's gestures, the person's services, Trame's AI. Wired by the server. */
export interface Hands {
  /**
   * Whether a step can be done for this person, whether it only reads, and whether its service asks them
   * each time; refuses what cannot.
   */
  check(account: Account, step: Step): Promise<{ reads: boolean; asks?: boolean }>;
  act(doing: Doing): Promise<Outcome>;
}
export interface WorksDeps {
  db: Database;
  hands: Hands;
  /** A work ended, or waits for its person: told where it was asked. */
  told?: (work: WorkView, account: Account) => Promise<void>;
  onError?: (error: unknown) => void;
  /** How long what a routine sends alone can still be stopped. */
  spareMs?: number;
}

export interface WorkRow {
  /** The most it may cost, in millionths of a euro. */
  most: number;
  id: string;
  accountId: string;
  spaceId: string;
  name: string;
  origin: 'chat' | 'routine';
  originId: string | null;
  timeZone: string;
  steps: KeptStep[];
  state: WorkState;
  detail: string | null;
  createdAt: Date;
  endedAt: Date | null;
  about: Record<string, unknown> | null;
  chain: string[];
  agreed: boolean;
  leavesAt: Date | null;
}
export interface StepView {
  name: string;
  use: Step['use'];
  state: StepState;
  /** How many were done, of how many, for a step done for each of a list. */
  done: number;
  of: number;
  detail: string | null;
  /** The calls that wait for the person's word. */
  calls: string[];
}
export interface WorkView {
  id: string;
  spaceId: string;
  name: string;
  origin: 'chat' | 'routine';
  originId: string | null;
  state: WorkState;
  detail: string | null;
  createdAt: Date;
  endedAt: Date | null;
  steps: StepView[];
  /** The routines it came through, and whether the person agreed to something in it. */
  chain: string[];
  agreed: boolean;
  /** What is about to leave, and when: it can be stopped until then. */
  leaves: { at: Date; what: Record<string, unknown>[] } | null;
  /** What the last step that thinks said: the answer of the work. */
  answer: string | null;
  /** Moves with each change, for who watches. */
  version: number;
}

export const WORK = `id, account_id as "accountId", space_id as "spaceId", name, origin, origin_id as "originId",
  time_zone as "timeZone", about, chain, agreed, leaves_at as "leavesAt", most_micro::int as most, steps, state, detail, created_at as "createdAt", ended_at as "endedAt"`;
export const UNIT = `id, step, item, input, state, tries, call_id as "callId", result, detail`;
/** The most of an answer that is kept. */
export const KEPT = 60_000;

export const workIn = async (c: Scoped, id: string) =>
  (await c.query<WorkRow>(`select ${WORK} from works where id = $1`, [id])).rows[0];
export const unitsIn = async (c: Scoped, id: string) =>
  (
    await c.query<Unit>(`select ${UNIT} from work_units where work_id = $1 order by step, item`, [
      id,
    ])
  ).rows;

// Who watches a work is told when it moves, in memory: the database is never asked again and again.
export const versions = new Map<string, number>();
export const watchers = new Map<string, Set<() => void>>();
export function moved(id: string) {
  versions.set(id, (versions.get(id) ?? 0) + 1);
  for (const tell of watchers.get(id) ?? []) tell();
}

export function viewOf(work: WorkRow, units: Unit[]): WorkView {
  const { id, spaceId, name, origin, originId, state, detail, createdAt, endedAt, steps } = work;
  const answer = steps
    .map((s, i) => (s.use === 'think' && !s.gives && !s.each ? i : -1))
    .filter((i) => i >= 0)
    .map((i) => units.find((u) => u.step === i && u.state === 'done')?.result)
    .findLast(Boolean);
  return {
    ...{ id, spaceId, name, origin, originId, state, detail, createdAt, endedAt },
    chain: work.chain,
    agreed: work.agreed,
    steps: steps.map((s, i) => {
      const mine = units.filter((u) => u.step === i);
      const at = stateOf(mine);
      return {
        name: s.name,
        use: s.use,
        // Held for the person's word: it is not being done.
        state: state === 'waiting' && at === 'running' ? 'waiting' : at,
        done: mine.filter((u) => u.state === 'done').length,
        of: mine.length,
        detail: mine.find((u) => u.detail)?.detail ?? null,
        calls: mine.flatMap((u) => (u.state === 'waiting' && u.callId ? [u.callId] : [])),
      };
    }),
    leaves:
      state === 'waiting' && detail === 'soon' && work.leavesAt
        ? {
            at: work.leavesAt,
            what: units.filter((u) => u.state === 'next').map((u) => u.input),
          }
        : null,
    answer: answer ?? null,
    version: versions.get(id) ?? 0,
  };
}
