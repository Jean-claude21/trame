import { z } from 'zod';
import { AppError, type Database, withAccount } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import {
  hueOfPicture,
  lookKey,
  TOPIC_HUES,
  TOPIC_ICONS,
  unknownNames,
  type Looks,
  type TopicIcon,
  type Unknown,
} from '@trame/contracts';
import { looksIn, readStructure } from './application.ts';

/** Asks the AI what each name looks like; null when the person keeps the AI away from their lists. */
export type Pictures = (
  account: Account,
  names: Unknown[],
) => Promise<Record<string, TopicIcon[]> | null>;

const Key = z.union([z.object({ name: z.string().trim().min(1) }), z.object({ type: z.uuid() })]);
const Chosen = z.object({
  icon: z.enum(TOPIC_ICONS),
  hue: z
    .number()
    .refine((h) => (TOPIC_HUES as readonly number[]).includes(h))
    .optional(),
});

const readLooks = (db: Database, account: Account, spaceId: string) =>
  withAccount(db, account.id, async (c) => ({ looks: await looksIn(c, spaceId) }));

function keyOf(input: unknown): string {
  const parsed = Key.safeParse(input);
  const key = parsed.success
    ? 'type' in parsed.data
      ? parsed.data.type
      : lookKey(parsed.data.name)
    : '';
  if (!key) throw new AppError('invalid_input', 400, { path: 'name' });
  return key;
}

/**
 * Asks once for the names nothing says how to draw. What the AI does not know is kept too, so that it
 * is never asked again; a choice made meanwhile stays.
 */
export async function findLooks(
  db: Database,
  pictures: Pictures | undefined,
  account: Account,
  spaceId: string,
): Promise<{ looks: Looks }> {
  await requireRole(db, account.id, spaceId, 'apply');
  const space = await readStructure(db, account, spaceId);
  const names = unknownNames(space, space.looks);
  const told = names.length && pictures ? await pictures(account, names).catch(() => null) : null;
  if (!told) return { looks: space.looks };
  await withAccount(db, account.id, (c) =>
    c.query(
      `insert into looks (space_id, key, icons, hue)
       select $1, key, array(select jsonb_array_elements_text(icons)), hue
         from jsonb_to_recordset($2::jsonb) as t(key text, icons jsonb, hue integer)
       on conflict (space_id, key) do nothing`,
      [
        spaceId,
        JSON.stringify(
          names.map(({ name }) => {
            const icons = (told[name] ?? []).slice(0, 3);
            return { key: lookKey(name), icons, hue: icons[0] ? hueOfPicture(icons[0]) : null };
          }),
        ),
      ],
    ),
  );
  return readLooks(db, account, spaceId);
}

/** What a person chose for a list (`type`) or for a name wherever it stands in the space. */
export async function keepLook(
  db: Database,
  account: Account,
  spaceId: string,
  input: unknown,
): Promise<{ looks: Looks }> {
  await requireRole(db, account.id, spaceId, 'apply');
  const key = keyOf(input);
  const chosen = Chosen.safeParse(input);
  if (!chosen.success) throw new AppError('invalid_input', 400, { path: 'icon' });
  const { icon, hue } = chosen.data;
  await withAccount(db, account.id, (c) =>
    c.query(
      `insert into looks (space_id, key, icons, hue, own) values ($1, $2, $3, $4, true)
       on conflict (space_id, key)
       do update set icons = excluded.icons, hue = excluded.hue, own = true, updated_at = now()`,
      [spaceId, key, [icon], hue ?? hueOfPicture(icon)],
    ),
  );
  return readLooks(db, account, spaceId);
}

/** Back to what Trame finds by itself. */
export async function forgetLook(
  db: Database,
  account: Account,
  spaceId: string,
  input: unknown,
): Promise<{ looks: Looks }> {
  await requireRole(db, account.id, spaceId, 'apply');
  const key = keyOf(input);
  await withAccount(db, account.id, (c) =>
    c.query('delete from looks where space_id = $1 and key = $2 and own', [spaceId, key]),
  );
  return readLooks(db, account, spaceId);
}
