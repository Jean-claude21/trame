import { AppError, withAccount, type Database } from '@trame/platform';
import { accountById, type Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import { readStructure, type Type } from '@trame/structure';
import { countEntries, listEntries, type Entry } from '@trame/entries';
import {
  AT_ONCE,
  heldAgainst,
  listsSaid,
  MAX_SAMPLE,
  MeaningAnswer,
  readingFor,
  rolesByShape,
  SAMPLES,
  shapeOf,
  stepOf,
  TELL_MEANING,
  type Meaning,
  type MeaningState,
  type Read,
  type Role,
} from './domain.ts';

/** Trame's AI, reading only: it answers with the one gesture it is given, or not at all. */
export type Reader = (ask: {
  accountId: string;
  instructions: string;
  text: string;
  tool: { name: string; description: string; schema: Record<string, unknown> };
}) => Promise<Record<string, unknown> | null>;

export interface LearnDeps {
  db: Database;
  read: Reader;
}

const COLUMNS = 'type_id as "typeId", phrase, roles, proof, state';
interface Kept extends Meaning {
  agreed: boolean;
  shape: string | null;
  step: number;
}

/** Whether Trame reads by itself for this person, yes until they say no, and whether they were told. */
export async function readRights(db: Database, account: Pick<Account, 'id'>) {
  const row = await withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<{ alone: boolean; told: boolean }>(
          'select alone, told_at is not null as told from understanding_rights where account_id = $1',
          [account.id],
        )
      ).rows[0],
  );
  return { alone: row?.alone ?? true, told: row?.told ?? false };
}

/** Their switch. Off, what was guessed is forgotten at once; what they said themselves stays. */
export async function setRights(db: Database, account: Account, input: unknown) {
  const alone = (input as { alone?: unknown } | null)?.alone;
  if (typeof alone !== 'boolean') throw new AppError('invalid_input', 400, { path: 'alone' });
  await withAccount(db, account.id, async (c) => {
    await c.query(
      `insert into understanding_rights (account_id, alone, told_at) values ($1, $2, now())
       on conflict (account_id) do update set alone = excluded.alone, told_at = now()`,
      [account.id, alone],
    );
    if (!alone)
      await c.query(
        `update meanings set phrase = '', roles = '{}', proof = '{}', shape = null, step = 0
         where account_id = $1 and state = 'guessed'`,
        [account.id],
      );
  });
  return { alone, told: true };
}

const keptOf = (db: Database, accountId: string, spaceId: string) =>
  withAccount(
    db,
    accountId,
    async (c) =>
      (
        await c.query<Kept>(
          `select ${COLUMNS}, agreed, shape, step from meanings
           where account_id = $1 and space_id = $2 order by updated_at desc, type_id`,
          [accountId, spaceId],
        )
      ).rows,
  );

/** The roles understood in every space of a person; what they left out or keep private is not there. */
export async function rolesOf(
  db: Database,
  account: Pick<Account, 'id'>,
): Promise<Map<string, { roles: Role[]; sure: boolean }>> {
  const rows = await withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<{ id: string; roles: Role[]; sure: boolean }>(
          `select type_id as id, roles, state = 'corrected' as sure from meanings
            where account_id = $1 and phrase <> '' and state not in ('private', 'left_out')`,
          [account.id],
        )
      ).rows,
  );
  return new Map(rows.map(({ id, ...r }) => [id, r]));
}

/** What Trame understood of a space, for this person alone. */
export async function listMeanings(
  db: Database,
  account: Account,
  spaceId: string,
): Promise<Meaning[]> {
  await requireRole(db, account.id, spaceId, 'read');
  return (await keptOf(db, account.id, spaceId))
    .filter((m) => m.phrase || m.state === 'private' || m.state === 'left_out')
    .map(({ typeId, phrase, roles, proof, state }) => ({ typeId, phrase, roles, proof, state }));
}

/** The person's word on one collection: it is never written over afterwards. */
export async function answerMeaning(
  db: Database,
  account: Account,
  spaceId: string,
  typeId: string,
  input: unknown,
): Promise<void> {
  const parsed = MeaningAnswer.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_meaning', 400);
  const said = parsed.data;
  const type = (await readStructure(db, account, spaceId)).types.find((t) => t.id === typeId);
  if (!type) throw new AppError('type_not_found', 404);
  const row = (await keptOf(db, account.id, spaceId)).find((m) => m.typeId === typeId);
  if (said.answer === 'right' && !row?.phrase) throw new AppError('meaning_not_found', 404);
  const roles =
    said.answer === 'mine'
      ? (said.roles ?? (row?.roles.length ? row.roles : rolesByShape(type.fields)))
      : said.answer === 'right'
        ? row!.roles
        : [];
  const state: MeaningState = (
    { right: 'confirmed', mine: 'corrected', read: 'guessed', leave: 'left_out' } as const
  )[said.answer];
  await withAccount(db, account.id, (c) =>
    c.query(
      `insert into meanings (account_id, type_id, space_id, phrase, roles, proof, state, agreed)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (account_id, type_id) do update set phrase = excluded.phrase,
         roles = excluded.roles, proof = excluded.proof, state = excluded.state,
         agreed = meanings.agreed or excluded.agreed, shape = null, step = 0, updated_at = now()`,
      [
        account.id,
        typeId,
        spaceId,
        said.answer === 'mine' ? said.phrase : said.answer === 'right' ? row!.phrase : '',
        roles,
        said.answer === 'right' ? row!.proof : [],
        state,
        said.answer === 'read',
      ],
    ),
  );
}

/** One entry in a line: words and figures only, never who nor what it points to. */
function sampleOf(type: Type, entry: Entry): string {
  return type.fields
    .filter((f) => !['link', 'file', 'person'].includes(f.kind))
    .flatMap((f) => {
      const value = entry.values[f.key];
      if (value === null || value === undefined || value === '') return [];
      const text = typeof value === 'string' ? value : JSON.stringify(value);
      return [`${f.label}: ${text.replace(/\s+/g, ' ').slice(0, 80)}`];
    })
    .join('; ')
    .slice(0, MAX_SAMPLE);
}

/**
 * Reads what changed in a space for one person, and keeps what was understood. The shape first, alone;
 * the entries only where nothing private was seen. Gives how many collections were read.
 */
export async function learn(
  { db, read }: LearnDeps,
  ask: { accountId: string; spaceId: string },
): Promise<number> {
  const account = await accountById(db, ask.accountId);
  if (!account || !(await readRights(db, account)).alone) return 0;
  const [{ types }, counts] = await Promise.all([
    readStructure(db, account, ask.spaceId),
    countEntries(db, account, ask.spaceId),
  ]);
  const nameOf = (id: string) => types.find((t) => t.id === id)?.name;
  let total = 0;
  for (const withEntries of [false, true]) {
    const kept = new Map((await keptOf(db, account.id, ask.spaceId)).map((m) => [m.typeId, m]));
    const due = types.filter((t) => {
      const m = kept.get(t.id);
      if (m && m.state !== 'guessed') return false;
      const known = m?.shape === shapeOf(t);
      return withEntries ? known && stepOf(counts[t.id] ?? 0) > m!.step : !known;
    });
    for (let at = 0; at < due.length; at += AT_ONCE) {
      const some = due.slice(at, at + AT_ONCE);
      const lists = await Promise.all(
        some.map(async (type) => ({
          type,
          nameOf,
          samples: withEntries
            ? (await listEntries(db, account, ask.spaceId, { type: type.id, limit: SAMPLES })).map(
                (e) => sampleOf(type, e),
              )
            : [],
        })),
      );
      const told = await read({
        accountId: account.id,
        instructions: readingFor(account.locale),
        text: listsSaid(lists),
        tool: TELL_MEANING,
      });
      const answers = Array.isArray(told?.lists) ? (told.lists as { list?: unknown }[]) : [];
      for (const [i, type] of some.entries()) {
        const held = heldAgainst(
          type,
          answers.find((a) => a?.list === `L${i + 1}`),
        );
        const step = withEntries ? stepOf(counts[type.id] ?? 0) : 0;
        if (await keep(db, account.id, ask.spaceId, type, step, held, kept.get(type.id)?.agreed))
          total++;
      }
    }
  }
  return total;
}

/**
 * Keeps one reading. Refused, the shape is kept all the same: the same one is not paid for again. What
 * the person said or switched off meanwhile wins.
 */
async function keep(
  db: Database,
  accountId: string,
  spaceId: string,
  type: Type,
  step: number,
  held: Read | null,
  agreed = false,
): Promise<boolean> {
  const set = held && 'private' in held && !agreed;
  const found = held && !('private' in held) ? held : null;
  const row = await withAccount(db, accountId, (c) =>
    c.query(
      `insert into meanings (account_id, type_id, space_id, phrase, roles, proof, state, shape, step)
       select $1, t.id, $3, $4, $5, $6, $7, $8, $9 from types t
       where t.id = $2 and not exists (
         select 1 from understanding_rights r where r.account_id = $1 and not r.alone)
       on conflict (account_id, type_id) do update set
         phrase = case when $10 then excluded.phrase else meanings.phrase end,
         roles = case when $10 then excluded.roles else meanings.roles end,
         proof = case when $10 then excluded.proof else meanings.proof end,
         state = excluded.state, shape = excluded.shape, step = excluded.step, updated_at = now()
       where meanings.state = 'guessed'`,
      [
        accountId,
        type.id,
        spaceId,
        found?.phrase ?? '',
        found?.roles ?? [],
        found?.proof ?? [],
        set ? 'private' : 'guessed',
        shapeOf(type),
        step,
        Boolean(held),
      ],
    ),
  );
  return Boolean(row.rowCount && found);
}

/**
 * Learns a little after a write, for who wrote. Nothing polls: what a restart forgets, the next write
 * catches up, since only what changed is read.
 */
export function startLearning(
  deps: LearnDeps & { onError: (error: unknown) => void },
  wait = 2 * 60_000,
) {
  const soon = new Map<string, ReturnType<typeof setTimeout>>();
  return {
    wrote(spaceId: string, accountId: string) {
      const key = `${accountId} ${spaceId}`;
      if (soon.has(key)) return;
      const timer = setTimeout(() => {
        soon.delete(key);
        learn(deps, { accountId, spaceId }).catch((error: unknown) => {
          // Their day of AI is spent, or they left the space: the next write tries again.
          if (!(error instanceof AppError)) deps.onError(error);
        });
      }, wait);
      timer.unref?.();
      soon.set(key, timer);
    },
  };
}
