import { entryName } from '@trame/contracts';
import { type Scoped, recordJournal } from '@trame/platform';
import type { Account } from '@trame/accounts';
import type { Operation } from './operations.ts';
import {
  type ChangeState,
  type Effect,
  type Values,
  type Provenance,
  COMPUTED_HOW,
} from './domain.ts';

export interface Change {
  id: string;
  state: ChangeState;
  createdAt: Date;
  actor: string;
  access: string | null;
  via: string;
  said: string;
  ops: Operation[];
  effects: Effect[];
  decidedAt: Date | null;
  undoneAt: Date | null;
  /** What it changed elsewhere, told by the write itself and never kept (spec 070). */
  impact?: Impact[];
}

export interface Entry {
  id: string;
  typeId: string;
  values: Values;
  /** A computed value (spec 029) is marked `computed`; the others say where they come from. */
  provenance: Record<
    string,
    Provenance | { how: typeof COMPUTED_HOW; from?: undefined; quote?: undefined }
  >;
  createdAt: Date;
  updatedAt: Date;
  version: number;
}

export type ChangeRow = {
  id: string;
  state: ChangeState;
  created_at: Date;
  actor: string;
  access: string | null;
  via: string;
  said: string;
  ops: Operation[];
  effects: Effect[];
  decided_at: Date | null;
  undone_at: Date | null;
};
export const CHANGE_COLUMNS =
  'id, state, created_at, actor, access, via, said, ops, effects, decided_at, undone_at';
export const toChange = (r: ChangeRow): Change => ({
  id: r.id,
  state: r.state,
  createdAt: r.created_at,
  actor: r.actor,
  access: r.access,
  via: r.via,
  said: r.said,
  ops: r.ops,
  effects: r.effects,
  decidedAt: r.decided_at,
  undoneAt: r.undone_at,
});

export type EntryRow = {
  id: string;
  type_id: string;
  values: Values;
  provenance: Record<string, Provenance>;
  created_at: Date;
  updated_at: Date;
  version: number;
  deleted_at?: Date | null;
};
export const ENTRY_COLUMNS =
  'id, type_id, values, provenance, created_at, updated_at, version, deleted_at';
export const toEntry = (r: EntryRow): Entry => ({
  id: r.id,
  typeId: r.type_id,
  values: r.values,
  provenance: r.provenance,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  version: r.version,
});

/** JSON with sorted keys: two values compare equal whatever order the database gave the keys. */
export function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${stable((value as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

export async function journal(
  c: Scoped,
  account: Account,
  kind: string,
  change: string,
  data: Record<string, unknown>,
) {
  await recordJournal(c, {
    accountId: account.id,
    actor: account.email,
    kind,
    subject: change,
    data,
  });
}

/** A link value as a list of ids. */
export const idsOf = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : Array.isArray(value) ? (value as string[]) : [];

/** A computed value of an entry that a write changed without touching the entry (spec 070). */
export interface Impact {
  entry: string;
  title: string;
  typeId: string;
  /** The key of the computed field. */
  field: string;
  before: Values[string] | null;
  after: Values[string] | null;
}

/** What an entry is called where it is linked: its title, else its first words. */
export const nameOf = (entry: Pick<Entry, 'values'>): string => entryName(entry.values);
