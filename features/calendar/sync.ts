import { AppError, withAccount, withSystem, type Database } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import { readStructure, type Type } from '@trame/structure';
import { keep, stopFollow, type Followed, type SyncDeps } from '@trame/sync';
import { accessTo, type Calendar } from './application.ts';
import { SyncInput } from './domain.ts';
import { calendarTranslation, PLACE } from './translation.ts';

/** The calendar's name among the tools the common engine follows (spec 110). */
export const CALENDAR_TOOL = 'calendar';

export interface CalendarSync {
  id: string;
  spaceId: string;
  typeId: string;
  field: string;
  imports: boolean;
  lastAt: string | null;
  problem: string | null;
}

/** The calendar as the common engine follows it; nothing when this installation has none. */
export const calendarTool = (db: Database, calendar: Calendar, name = PLACE.name): Followed[] =>
  calendar.kind === 'none'
    ? []
    : [
        {
          id: CALENDAR_TOOL,
          name,
          translation: calendarTranslation(calendar.client),
          access: (accountId) => accessTo(db, calendar, accountId),
          own: true,
        },
      ];

export async function listSyncs(db: Database, account: Account): Promise<CalendarSync[]> {
  return withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<CalendarSync>(
          `select id, space_id as "spaceId", type_id as "typeId", fields ->> 'when' as field,
             brings as imports, last_at as "lastAt", problem
           from follows where account_id = $1 and tool = $2 and stopped_at is null
           order by created_at`,
          [account.id, CALENDAR_TOOL],
        )
      ).rows,
  );
}

/** The dated field a sync follows; the collection must still have it. */
const datedField = (type: Type | undefined, key: string) =>
  type?.fields.find((f) => f.key === key && f.kind === 'date');

/** From now on, this collection and the person's calendar follow each other; the caller runs it. */
export async function startSync(deps: SyncDeps, account: Account, input: unknown): Promise<string> {
  const parsed = SyncInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_sync', 400);
  const { space, type, field, imports, timeZone } = parsed.data;
  await requireRole(deps.db, account.id, space, 'apply');
  const structure = await readStructure(deps.db, account, space);
  if (
    !datedField(
      structure.types.find((t) => t.id === type),
      field,
    )
  )
    throw new AppError('invalid_sync', 400);
  const link = await withAccount(
    deps.db,
    account.id,
    async (c) =>
      (
        await c.query<{ writes: boolean }>(
          'select writes from calendar_links where account_id = $1 and broken_at is null',
          [account.id],
        )
      ).rows[0],
  );
  if (!link) throw new AppError('calendar_off', 409);
  if (!link.writes) throw new AppError('calendar_read_only', 409);
  const made = await keep(deps, account, {
    space,
    type,
    tool: CALENDAR_TOOL,
    place: PLACE,
    way: 'follow',
    sends: true,
    brings: imports,
    fields: { title: 'title', when: field },
    timeZone,
  });
  if (!made) throw new AppError('sync_exists', 409);
  return made;
}

/** Stops a person's syncs, before their access is given back; what is written on both sides stays. */
export async function stopAll(deps: SyncDeps, account: Account): Promise<void> {
  for (const s of await listSyncs(deps.db, account)) await stopFollow(deps, account, s.id);
}

/** The events of the person's calendar that are entries already: shown once. */
export async function mirroredEvents(db: Database, accountId: string): Promise<Set<string>> {
  const { rows } = await withSystem(db, (c) =>
    c.query<{ id: string }>(
      `select o.item as id from originals o join follows f on f.id = o.follow_id
       where f.account_id = $1 and f.tool = $2 and f.stopped_at is null and o.state = 'live'`,
      [accountId, CALENDAR_TOOL],
    ),
  );
  return new Set(rows.map((r) => r.id));
}
