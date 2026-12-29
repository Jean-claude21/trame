import { withSystem, type Database } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { withRights, type FoundAction, type ToolAction } from './domain.ts';

/** Trame's own services are a tool like the others, at an address nobody can type. */
export const HOUSE = 'trame:services';
export const HOUSE_NAME = 'Trame';

/** Who counts what a call to Trame's own services costs the person. */
export interface Meter {
  /** Keeps what the call may cost at most; throws when the credit or the routine's limit is reached. */
  hold(ask: {
    /** The call's own number: counted once. */
    call: string;
    accountId: string;
    service: string;
    routineId?: string | undefined;
    routineName?: string | undefined;
    /** What this routine may cost in a month, in millionths of a euro. */
    monthly?: number | undefined;
    /** What it costs, or at most when only its end tells. */
    price: number;
    known: boolean;
  }): Promise<void>;
  /** How it ended, and what it cost Trame. One that did not work costs the person nothing. */
  settle(call: string, end: { worked: boolean; cost: number }): Promise<void>;
}
export interface House {
  actions(): Promise<FoundAction[]>;
  /** `key` names this very call: asked twice, it works once. */
  call(
    action: string,
    input: Record<string, unknown>,
    key: string,
  ): Promise<{ text: string; failed: boolean; cost?: number }>;
  meter: Meter;
}

let house: House | null = null;
let known: { at: number; actions: FoundAction[] } | null = null;
/** Gives every account Trame's own services; null: this installation has none. */
export function openHouse(own: House | null) {
  house = own;
  known = null;
}
export const theHouse = () => house;

const AGAIN = 5 * 60 * 1000;
const SOON = 20 * 1000;
/** What the house does, asked now and then; the last answer stays when it does not come. */
export async function houseActions(): Promise<FoundAction[]> {
  if (!house) return [];
  if (known && Date.now() - known.at < (known.actions.length ? AGAIN : SOON)) return known.actions;
  const actions = await house.actions().catch(() => known?.actions ?? []);
  known = { at: Date.now(), actions };
  return actions;
}

/** The same whatever the order the database gives the keys back in. */
const same = (value: unknown): string =>
  JSON.stringify(value, (_, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );

/** The account's own line for the house: made the first time, brought up to date when it changed. */
export async function settleIn(
  db: Database,
  account: Account,
  mine: { id: string; actions: ToolAction[] } | undefined,
): Promise<boolean> {
  const found = await houseActions();
  if (!found.length) return false;
  const next = withRights(found, mine?.actions ?? []);
  if (mine && same(next) === same(mine.actions)) return false;
  await withSystem(db, (c) =>
    c.query(
      `insert into tools (account_id, name, kind, address, auth, preset, state, actions, checked_at)
       values ($1, $2, 'api', $3, 'none', 'trame', 'connected', $4, now())
       on conflict (account_id) where address = 'trame:services'
       do update set actions = excluded.actions, checked_at = now()`,
      [account.id, HOUSE_NAME, HOUSE, JSON.stringify(next)],
    ),
  );
  return true;
}
