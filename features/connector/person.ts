import { type Database, withAccount, AppError } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { type Space, listSpaces } from '@trame/spaces';
import type { Weigh } from '@trame/skills';
import type { Structure } from '@trame/structure';
import type { Originals } from '@trame/files';
import { type Right, atLeast, weakest } from '@trame/access';
import type { Tools } from '@trame/tools';
import type { AskTrame } from './manage.ts';

/** Set apart from some apps, an access is not the person: it stays with entries. */
export const setApart = (person: Person) =>
  Boolean(person.key) || Object.values(person.rights ?? {}).some((r) => r !== 'edit');

export interface ConnectorDeps {
  db: Database;
  originals: Originals;
  /** The console's public address, for links the assistant can give. */
  publicUrl: string;
  /** Reads by sight a photo or a scan of the space; null when it cannot (spec 071). */
  see?: (account: Account, file: SeenFile) => Promise<string | null>;
  /** Asks the console's own routes in the person's place (spec 081). */
  ask?: AskTrame;
  /** What other people share with the person (spec 086): beside their spaces, never searched. */
  sharedWith?: (account: Account) => Promise<SharedWith[]>;
  /** The services the person connected; without them, no gesture reaches outside. */
  tools?: Tools;
  /** Reads a new rule against the others and the last works (spec 108). */
  weigh?: Weigh;
}
export interface SharedWith {
  id: string;
  kind: string;
  name: string;
  from: string;
  right: 'read' | 'edit';
}
export interface SeenFile {
  name: string;
  mime: string;
  bytes: Uint8Array;
}

/** The person behind the token and the assistant acting for them (its registered name). */
export interface Person {
  id: string;
  email: string;
  client: string;
  /** What the person allowed this assistant: edit or read (never beyond their role). */
  access: 'edit' | 'read';
  /** What it writes arrives to check (spec 039); it never confirms its own values. */
  verify?: boolean;
  /**
   * Rights by app or by collection on its own (specs 016, 021); one missing falls back to
   * `access`, or to none for a program.
   */
  rights?: Record<string, Right>;
  /** Set when a program's key opened the door: it sees one space. */
  key?: { id: string; spaceId: string };
  /** Trame's own AI: a file it has just kept is what the person is talking about (spec 069). */
  own?: boolean;
  /** It may use the outside tools the person connected (spec 081). */
  outside?: boolean;
  /** The message being answered, when the door knows it: a yes comes in a later one. */
  turn?: string;
  /** The person's time zone, when the door knows it. */
  timeZone?: string;
  /** Set when Trame's own AI works for a routine (spec 049): the history says so. */
  via?: 'routine';
  /** The step of a work it writes for (spec 104). */
  unit?: string;
}

/** Where rights are given for a collection: its app, or the collection itself when on its own. */
export const holderOf = (type: { id: string; appId: string | null }) => type.appId ?? type.id;

/** What this access may do in one app or collection on its own. */
export function rightFor(person: Person, holder: string | null): Right {
  if (!holder) return person.key ? 'none' : person.access;
  return person.rights?.[holder] ?? (person.key ? 'none' : person.access);
}

/** The right over a collection, by id. */
export function rightOnType(person: Person, structure: Structure, typeId: unknown): Right {
  const type = structure.types.find((t) => t.id === typeId);
  return rightFor(person, type ? holderOf(type) : null);
}

/** Whether the person's door may read entries of a collection. */
export function readsType(person: Person, structure: Structure, typeId: string): boolean {
  return atLeast(rightOnType(person, structure, typeId), 'read');
}

/** Entries' types, to know which apps a write touches. */
export async function typesOfEntries(db: Database, account: Account, ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const rows = await withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<{ id: string; type: string }>(
          'select id, type_id as type from entries where id = any($1::uuid[])',
          [ids],
        )
      ).rows,
  );
  return new Map(rows.map((r) => [r.id, r.type]));
}

/**
 * The weakest right among the apps a write touches: only edit lets it through. Files kept as they
 * are (version, forget) stay with the general access; a program never touches them.
 */
export async function writeRight(
  db: Database,
  account: Account,
  person: Person,
  structure: Structure,
  ops: Record<string, unknown>[],
): Promise<Right> {
  const on = (typeId: unknown) => rightOnType(person, structure, typeId);
  const entryIds = ops
    .filter((o) =>
      ['entry.update', 'entry.delete', 'entry.move', 'entry.confirm'].includes(String(o.op)),
    )
    .map((o) => String(o.entry))
    .filter((id) => /^[0-9a-f-]{36}$/.test(id));
  const typeOfEntry = await typesOfEntries(db, account, entryIds);
  const rights = ops.flatMap((o): Right[] => {
    switch (o.op) {
      case 'entry.create':
        return [on(o.type)];
      case 'entry.update':
      case 'entry.delete':
      case 'entry.confirm':
        return [on(typeOfEntry.get(String(o.entry)))];
      case 'entry.move':
        // Moving takes the entry out of one collection and puts it in another: both count.
        return [on(typeOfEntry.get(String(o.entry))), on(o.type)];
      default:
        return [person.key ? 'none' : person.access];
    }
  });
  return weakest(rights);
}

/** How a write is signed: an assistant's via chat, a program's via api (spec 016). */
export const signed = (person: Person) => ({
  via: person.via ?? (person.key ? ('api' as const) : ('chat' as const)),
  access: person.client.slice(0, 60),
});

/**
 * A write to check (spec 039): every value it sets is marked read or deduced, whatever it says, so
 * the person finds it among what waits for their eyes. Without a source, the access is the source.
 */
export function toCheck<T>(op: T, client: string): T {
  const { values, provenance } = op as {
    values?: Record<string, unknown>;
    provenance?: Record<string, { how?: string }>;
  };
  if (!values || typeof values !== 'object') return op;
  const marks = Object.fromEntries(
    Object.entries(values)
      .filter(([, value]) => value !== null)
      .map(([key]) => {
        const given = provenance?.[key];
        const known = given?.how === 'read' || given?.how === 'deduced';
        return [key, known ? given : { how: 'read', from: client.slice(0, 80) }];
      }),
  );
  return { ...op, provenance: marks };
}

/** The space named by the assistant (id or name), or the personal one, or the only one. */
export async function spaceOf(
  db: Database,
  account: Account,
  wanted: unknown,
  person?: Person,
): Promise<Space> {
  const spaces = (await listSpaces(db, account)).filter(
    (s) => !person?.key || s.id === person.key.spaceId,
  );
  if (typeof wanted === 'string' && wanted.trim()) {
    const w = wanted.trim().toLowerCase();
    const found = spaces.find((s) => s.id === wanted || s.name.toLowerCase() === w);
    if (!found) throw new AppError('space_not_found', 404, { spaces: spaces.map((s) => s.name) });
    return found;
  }
  const personal = spaces.find((s) => s.kind === 'personal') ?? spaces[0];
  if (!personal) throw new AppError('space_not_found', 404);
  return personal;
}
export const APART = (person: Person) =>
  `${person.client} was given some apps only: it reads and writes there, and manages nothing else. The person can change this in Settings › Access.`;

/** One call of a tool: who asks, and what. */
export interface Asked {
  deps: ConnectorDeps;
  account: Account;
  person: Person;
  name: string;
  args: Record<string, unknown>;
}
