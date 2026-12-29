import { z } from 'zod';
import { AppError, withAccount, type Database } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';

/** How a person likes their things filed in a space (spec 072): one short rule, theirs alone. */
export interface Habit {
  id: string;
  text: string;
  createdAt: Date;
}
/** Beyond, the AI reads rules rather than what it is given: old ones give way by hand, not silently. */
export const MAX_HABITS = 40;
const HabitText = z
  .string()
  .transform((t) => t.replace(/\s+/g, ' ').trim())
  .pipe(z.string().min(1).max(240));
const COLUMNS = 'id, text, created_at as "createdAt"';

const said = (text: unknown) => {
  const parsed = HabitText.safeParse(text);
  if (!parsed.success) throw new AppError('invalid_habit', 400);
  return parsed.data;
};
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export async function listHabits(
  db: Database,
  account: Account,
  spaceId: string,
): Promise<Habit[]> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<Habit>(
          `select ${COLUMNS} from habits where space_id = $1 and account_id = $2 order by created_at, id`,
          [spaceId, account.id],
        )
      ).rows,
  );
}

/** Keeps a habit; said twice, it stays one. */
export async function keepHabit(
  db: Database,
  account: Account,
  spaceId: string,
  text: unknown,
): Promise<Habit> {
  const words = said(text);
  const held = await listHabits(db, account, spaceId);
  const twin = held.find((h) => plain(h.text) === plain(words));
  if (twin) return twin;
  if (held.length >= MAX_HABITS) throw new AppError('habits_full', 409, { max: MAX_HABITS });
  return withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<Habit>(
          `insert into habits (space_id, account_id, text) values ($1, $2, $3) returning ${COLUMNS}`,
          [spaceId, account.id, words],
        )
      ).rows[0]!,
  );
}

/** Corrects a habit. */
export async function changeHabit(
  db: Database,
  account: Account,
  spaceId: string,
  id: string,
  text: unknown,
): Promise<Habit> {
  const words = said(text);
  const row = await withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<Habit>(
          `update habits set text = $4, updated_at = now()
           where id = $1 and space_id = $2 and account_id = $3 returning ${COLUMNS}`,
          [id, spaceId, account.id, words],
        )
      ).rows[0],
  );
  if (!row) throw new AppError('habit_not_found', 404);
  return row;
}

export async function dropHabit(
  db: Database,
  account: Account,
  spaceId: string,
  id: string,
): Promise<void> {
  const gone = await withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query('delete from habits where id = $1 and space_id = $2 and account_id = $3', [
          id,
          spaceId,
          account.id,
        ])
      ).rowCount,
  );
  if (!gone) throw new AppError('habit_not_found', 404);
}
