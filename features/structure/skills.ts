import { type Scoped, AppError } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { SkillInput, SkillPatch } from './domain.ts';
import { type Skill, SKILL_COLUMNS, parseOrThrow, journal } from './application.ts';

/** One skill of a space, or null. */
export async function skillIn(c: Scoped, spaceId: string, id: string): Promise<Skill | null> {
  return (
    (
      await c.query<Skill>(`select ${SKILL_COLUMNS} from skills where id = $1 and space_id = $2`, [
        id,
        spaceId,
      ])
    ).rows[0] ?? null
  );
}

/** Saves a skill inside a caller's transaction (the single pipe). */
export async function createSkillIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  input: unknown,
): Promise<Skill> {
  const skill = parseOrThrow(SkillInput, input, 'invalid_skill');
  const row = (
    await c.query<Skill>(
      `insert into skills (space_id, name, description, body, category) values ($1, $2, $3, $4, $5)
       returning ${SKILL_COLUMNS}`,
      [spaceId, skill.name, skill.description, skill.body, skill.category],
    )
  ).rows[0]!;
  await journal(c, account, 'structure.skill_created', row.id, { space: spaceId });
  return row;
}

/** Changes what a skill's change names; returns before and after. */
export async function updateSkillIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  id: string,
  input: unknown,
): Promise<{ before: Skill; after: Skill }> {
  const before = await skillIn(c, spaceId, id);
  if (!before) throw new AppError('skill_not_found', 404);
  const patch = parseOrThrow(SkillPatch, input, 'invalid_skill');
  const after = (
    await c.query<Skill>(
      `update skills set name = $2, description = $3, body = $4, category = $5, updated_at = now() where id = $1
       returning ${SKILL_COLUMNS}`,
      [
        id,
        patch.name ?? before.name,
        patch.description ?? before.description,
        patch.body ?? before.body,
        patch.category ?? before.category,
      ],
    )
  ).rows[0]!;
  await journal(c, account, 'structure.skill_updated', id, { space: spaceId });
  return { before, after };
}

/** Removes a skill; a routine that points to it is refused at its next use. */
export async function deleteSkillIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  id: string,
): Promise<Skill> {
  const row = (
    await c.query<Skill>(
      `delete from skills where id = $1 and space_id = $2 returning ${SKILL_COLUMNS}`,
      [id, spaceId],
    )
  ).rows[0];
  if (!row) throw new AppError('skill_not_found', 404);
  await journal(c, account, 'structure.skill_deleted', id, { space: spaceId });
  return row;
}

/** Puts a removed skill back with its id (undoing its removal). */
export async function restoreSkillIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  skill: Skill,
): Promise<void> {
  await c.query(
    `insert into skills (id, space_id, name, description, body, category)
     values ($1, $2, $3, $4, $5, $6)`,
    // One removed before spec 080 has no category in the journal.
    [skill.id, spaceId, skill.name, skill.description, skill.body, skill.category ?? ''],
  );
  await journal(c, account, 'structure.skill_restored', skill.id, { space: spaceId });
}
