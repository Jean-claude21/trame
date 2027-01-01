import { AppError, type Scoped } from '@trame/platform';
import { momentsBetween, waysOf } from '@trame/contracts';
import { clockAt, instantAt, type Channel, type MomentsWhen, type Where } from './domain.ts';
import { type Routine, COLUMNS, scheduled } from './saved.ts';

/** Moments that count from a date say whose: one entry's, or each entry's of a collection. */
export async function checkMoments(c: Scoped, spaceId: string, when: MomentsWhen) {
  const wrong = (path: string) => new AppError('invalid_routine', 400, { path });
  if (when.entry && when.type) throw wrong('when.type');
  if (!when.moments.some((m) => 'before' in m) && !when.entry && !when.type) return;
  if (!when.entry && !when.type) throw wrong('when.entry');
  if (!when.moments.some((m) => 'before' in m) && !when.type) {
    const there = await c.query('select 1 from entries where id = $1 and space_id = $2', [
      when.entry,
      spaceId,
    ]);
    if (!there.rowCount) throw new AppError('entry_not_found', 404);
    return;
  }
  const fields = (
    await c.query<{ fields: { key: string; kind: string }[] }>(
      `select fields from types where space_id = $1
         and id = coalesce($2::uuid, (select type_id from entries where id = $3 and space_id = $1))`,
      [spaceId, when.type ?? null, when.entry ?? null],
    )
  ).rows[0]?.fields;
  if (!fields) throw new AppError(when.type ? 'type_not_found' : 'entry_not_found', 404);
  if (!fields.some((f) => f.key === when.field && f.kind === 'date')) throw wrong('when.field');
}

/** The dates moments count from: none for a free reminder, one entry's, or a collection's. */
export interface Anchor {
  id: string | null;
  title: string;
  date: string | null;
  label: string;
}

export async function anchorsOf(c: Scoped, spaceId: string, when: MomentsWhen): Promise<Anchor[]> {
  if (!when.entry && !when.type) return [{ id: null, title: '', date: null, label: '' }];
  return (
    await c.query<Anchor>(
      `select e.id, coalesce(nullif(e.values->>'title', ''), e.values->>'text', '') as title,
         e.values->>$4 as date,
         coalesce((select f->>'label' from jsonb_array_elements(t.fields) f where f->>'key' = $4), '') as label
       from entries e join types t on t.id = e.type_id
       where e.space_id = $1 and e.deleted_at is null and (e.id = $2 or e.type_id = $3)`,
      [spaceId, when.entry ?? null, when.type ?? null, when.field ?? ''],
    )
  ).rows;
}

/** The next moment of a routine, from the dates as they are now; null when none is ahead. */
export async function nextMoment(
  c: Scoped,
  spaceId: string,
  when: MomentsWhen,
  timeZone: string,
  now: Date,
): Promise<Date | null> {
  const after = clockAt(now, timeZone);
  let first: string | null = null;
  for (const anchor of await anchorsOf(c, spaceId, when)) {
    const clock = momentsBetween(when, anchor.date, after)[0]?.clock;
    if (clock && (!first || clock < first)) first = clock;
  }
  return first ? instantAt(first, timeZone) : null;
}

/** What a routine says now, by channel: every moment since the one it was woken for. */
export async function dueMoments(c: Scoped, routine: Routine, when: MomentsWhen, now: Date) {
  const until = clockAt(now, routine.timeZone);
  // One minute before the wake-up it was planned for, so that very moment counts.
  const from = clockAt(
    new Date(new Date(routine.nextRunAt ?? now).getTime() - 60000),
    routine.timeZone,
  );
  const due = new Map<Channel, Anchor[]>();
  for (const anchor of await anchorsOf(c, routine.spaceId, when))
    for (const { where } of momentsBetween(when, anchor.date, from, until)) {
      for (const to of waysOf((where as Where | undefined) ?? routine.where)) {
        const said = due.get(to) ?? [];
        if (!said.includes(anchor)) due.set(to, [...said, anchor]);
      }
    }
  return due;
}

/**
 * Entries changed (written, moved, deleted, brought back): the routines that count from their dates
 * are planned again, in the same transaction, so nothing has to look for them later (spec 047).
 */
export async function replanMomentsIn(
  c: Scoped,
  spaceId: string,
  entries: string[],
  types: string[] = [],
  now = new Date(),
): Promise<void> {
  if (!entries.length) return;
  const rows = (
    await c.query<Routine>(
      `select ${COLUMNS} from routines where space_id = $1 and not paused
         and schedule->>'kind' = 'moments' and (schedule->>'entry' = any($2::text[])
           or schedule->>'type' = any($3::text[] || array(
             select distinct type_id::text from entries where id = any($2::uuid[]))))
       for update`,
      [spaceId, entries, types],
    )
  ).rows;
  for (const r of rows) {
    if (r.when.kind !== 'moments') continue;
    const next = await nextMoment(c, spaceId, r.when, r.timeZone, now);
    await c.query('update routines set next_run_at = $2 where id = $1', [r.id, next]);
    scheduled(next);
  }
}
