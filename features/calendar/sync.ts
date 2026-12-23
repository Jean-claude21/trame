import { randomUUID } from 'node:crypto';
import { AppError, withAccount, withSystem, type Database } from '@trame/platform';
import { accountById, type Account } from '@trame/accounts';
import { listEntries, submitChange, type Entry } from '@trame/entries';
import { requireRole } from '@trame/spaces';
import { readStructure, type Type } from '@trame/structure';
import { accessTo, type Calendar } from './application.ts';
import { SyncInput, type RemoteEvent } from './domain.ts';
import { moveOf, spanOfWhen, stampOf, whenOfSpan, type Dated } from './mirror.ts';

/** The most entries and events one sync follows. */
const MAX_MIRRORS = 2000;
/** A door the calendar's service knocks on is renewed this long before it closes. */
const RENEW_BEFORE = 2 * 86_400_000;
const HOOK_CONTEXT = 'calendar-hook';

export interface CalendarSync {
  id: string;
  spaceId: string;
  typeId: string;
  field: string;
  imports: boolean;
  lastAt: string | null;
  problem: string | null;
}
interface SyncRow extends CalendarSync {
  accountId: string;
  timeZone: string;
  cursor: string | null;
  channel: string | null;
  channelResource: string | null;
  channelExpires: Date | null;
}
interface Mirror {
  entryId: string;
  eventId: string;
  entryStamp: string;
  eventStamp: string;
  imported: boolean;
  gone: boolean;
}

const PUBLIC_COLUMNS = `id, space_id as "spaceId", type_id as "typeId", field, imports,
  last_at as "lastAt", problem`;
const COLUMNS = `${PUBLIC_COLUMNS}, account_id as "accountId", time_zone as "timeZone", cursor,
  channel, channel_resource as "channelResource", channel_expires as "channelExpires"`;

/** Where the calendar's service may knock; null when nobody outside can reach this address. */
const hookAddress = (publicUrl: string) =>
  publicUrl.startsWith('https://') ? `${publicUrl}/v1/calendar/hook` : null;

export interface SyncDeps {
  db: Database;
  calendar: Calendar;
  publicUrl: string;
  now?: (() => number) | undefined;
  onError?: ((error: unknown) => void) | undefined;
}

export async function listSyncs(db: Database, account: Account): Promise<CalendarSync[]> {
  return withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<CalendarSync>(
          `select ${PUBLIC_COLUMNS} from calendar_syncs where account_id = $1 order by created_at`,
          [account.id],
        )
      ).rows,
  );
}

/** The dated field a sync follows; the collection must still have it. */
function datedField(type: Type | undefined, key: string) {
  const field = type?.fields.find((f) => f.key === key);
  return field?.kind === 'date' ? field : undefined;
}

/** From now on, this collection and the person's calendar follow each other. */
export async function startSync(
  deps: SyncDeps,
  account: Account,
  input: unknown,
): Promise<CalendarSync> {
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
  const made = await withSystem(
    deps.db,
    async (c) =>
      (
        await c.query<CalendarSync>(
          `insert into calendar_syncs (account_id, space_id, type_id, field, imports, time_zone)
           values ($1, $2, $3, $4, $5, $6) on conflict (account_id, type_id) do nothing
           returning ${PUBLIC_COLUMNS}`,
          [account.id, space, type, field, imports, timeZone],
        )
      ).rows[0],
  );
  if (!made) throw new AppError('sync_exists', 409);
  await runSync(deps, made.id);
  return (await listSyncs(deps.db, account)).find((s) => s.id === made.id) ?? made;
}

/** They stop following each other; what is written on both sides stays. */
export async function stopSync(deps: SyncDeps, account: Account, id: string): Promise<void> {
  const row = await withSystem(
    deps.db,
    async (c) =>
      (
        await c.query<SyncRow>(
          `delete from calendar_syncs where id = $1 and account_id = $2 returning ${COLUMNS}`,
          [id, account.id],
        )
      ).rows[0],
  );
  if (!row) throw new AppError('sync_not_found', 404);
  await closeDoor(deps, row);
}

/** Closes the doors of a person's syncs, before their access is given back. */
export async function closeDoors(deps: SyncDeps, account: Account): Promise<void> {
  const rows = await withSystem(
    deps.db,
    async (c) =>
      (
        await c.query<SyncRow>(
          `delete from calendar_syncs where account_id = $1 returning ${COLUMNS}`,
          [account.id],
        )
      ).rows,
  );
  await Promise.all(rows.map((row) => closeDoor(deps, row)));
}

async function closeDoor(deps: SyncDeps, row: SyncRow): Promise<void> {
  if (deps.calendar.kind === 'none' || !row.channel || !row.channelResource) return;
  try {
    const access = await accessTo(deps.db, deps.calendar, row.accountId);
    await deps.calendar.client.unwatch(access, {
      channel: row.channel,
      resource: row.channelResource,
    });
  } catch {
    // It closes by itself in the end.
  }
}

const running = new Map<string, Promise<void>>();
const again = new Set<string>();
/** One run at a time per sync; asked again meanwhile, it runs once more. */
export function runSync(deps: SyncDeps, id: string): Promise<void> {
  const now = running.get(id);
  if (now) {
    again.add(id);
    return now;
  }
  const run = (async () => {
    do {
      again.delete(id);
      await once(deps, id);
    } while (again.has(id));
  })().finally(() => running.delete(id));
  running.set(id, run);
  return run;
}

async function once(deps: SyncDeps, id: string): Promise<void> {
  const row = await withSystem(
    deps.db,
    async (c) =>
      (await c.query<SyncRow>(`select ${COLUMNS} from calendar_syncs where id = $1`, [id])).rows[0],
  );
  if (!row || deps.calendar.kind === 'none') return;
  let problem: string | null = null;
  try {
    problem = await follow(deps, row);
  } catch (error) {
    deps.onError?.(error);
    problem =
      error instanceof AppError
        ? error.code
        : (error as { status?: number }).status === 403
          ? 'calendar_read_only'
          : 'calendar_unreachable';
  }
  await withSystem(deps.db, (c) =>
    c.query(
      `update calendar_syncs set problem = $2,
         last_at = case when $2::text is null then now() else last_at end where id = $1`,
      [id, problem],
    ),
  );
}

/** Reads what changed on both sides, then writes each change on the other. */
async function follow(deps: SyncDeps, row: SyncRow): Promise<string | null> {
  const { db, publicUrl } = deps;
  if (deps.calendar.kind === 'none') return null;
  const { client } = deps.calendar;
  const now = (deps.now ?? Date.now)();
  const account = await accountById(db, row.accountId);
  if (!account) return 'forbidden';
  await requireRole(db, account.id, row.spaceId, 'apply');
  const structure = await readStructure(db, account, row.spaceId);
  const type = structure.types.find((t) => t.id === row.typeId);
  const field = datedField(type, row.field);
  if (!type || !field) return 'sync_field_gone';
  const access = await accessTo(db, deps.calendar, account.id);
  // Not the past: yesterday still counts wherever the person is.
  const since = new Date(now - 86_400_000).toISOString().slice(0, 10);

  const remote = await client.changes(access, {
    cursor: row.cursor,
    from: since,
    tz: row.timeZone,
  });
  const entries = new Map(
    (await listEntries(db, account, row.spaceId, { type: type.id, limit: 5000 })).map((e) => [
      e.id,
      e,
    ]),
  );
  const mirrors = await withSystem(
    db,
    async (c) =>
      (
        await c.query<Mirror>(
          `select entry_id as "entryId", event_id as "eventId", entry_stamp as "entryStamp",
             event_stamp as "eventStamp", imported, gone from calendar_mirrors where sync_id = $1`,
          [row.id],
        )
      ).rows,
  );
  const byEvent = new Map(mirrors.map((m) => [m.eventId, m]));
  const byEntry = new Map(mirrors.map((m) => [m.entryId, m]));
  const datedOf = (e: Entry): Dated => ({
    title: String(e.values.title ?? ''),
    when: typeof e.values[field.key] === 'string' ? (e.values[field.key] as string) : '',
  });
  const eventStamp = (e: RemoteEvent) =>
    stampOf({ title: e.title, when: `${e.start}/${e.end}${e.allDay ? '' : ' h'}` });
  const save = async (m: Mirror) => {
    byEntry.set(m.entryId, m);
    byEvent.set(m.eventId, m);
    await withSystem(db, (c) =>
      c.query(
        `insert into calendar_mirrors
           (sync_id, entry_id, event_id, entry_stamp, event_stamp, imported, gone)
         values ($1, $2, $3, $4, $5, $6, $7)
         on conflict (sync_id, entry_id) do update set event_id = excluded.event_id,
           entry_stamp = excluded.entry_stamp, event_stamp = excluded.event_stamp,
           gone = excluded.gone`,
        [row.id, m.entryId, m.eventId, m.entryStamp, m.eventStamp, m.imported, m.gone],
      ),
    );
  };
  const drop = async (m: Mirror) => {
    byEntry.delete(m.entryId);
    byEvent.delete(m.eventId);
    await withSystem(db, (c) =>
      c.query('delete from calendar_mirrors where sync_id = $1 and entry_id = $2', [
        row.id,
        m.entryId,
      ]),
    );
  };

  // 1. From the calendar to Trame: one Change, undoable like any other.
  interface Read {
    op: Record<string, unknown>;
    done: (entry: string) => Promise<void>;
  }
  const reads: Read[] = [];
  const settled = new Set<string>();
  for (const e of remote.events) {
    const m = byEvent.get(e.id);
    if (!m) {
      // Written by Trame, and lost before it was noted: it is the same event.
      const mine = e.entry && !byEntry.has(e.entry) ? entries.get(e.entry) : undefined;
      if (mine && !e.cancelled) {
        await save({
          entryId: mine.id,
          eventId: e.id,
          entryStamp: stampOf(datedOf(mine)),
          eventStamp: eventStamp(e),
          imported: false,
          gone: false,
        });
      } else if (row.imports && !e.cancelled && !e.recurring && !e.entry && e.end > since) {
        if (byEntry.size + reads.length >= MAX_MIRRORS) continue;
        const values = { title: e.title || '…', [field.key]: whenOfSpan(e, field) };
        reads.push({
          op: { op: 'entry.create', type: type.id, values },
          done: (entryId) => {
            settled.add(entryId);
            return save({
              entryId,
              eventId: e.id,
              entryStamp: stampOf({ title: values.title, when: values[field.key]! }),
              eventStamp: eventStamp(e),
              imported: true,
              gone: false,
            });
          },
        });
      }
      continue;
    }
    const entry = entries.get(m.entryId);
    if (!entry || m.gone) continue;
    const seen = eventStamp(e);
    if (e.cancelled) {
      // What came from the calendar leaves with it. What was born here stays, without its date.
      const keeps = !m.imported && !field.required;
      if (!m.imported && !keeps) {
        await save({ ...m, gone: true });
        continue;
      }
      reads.push({
        op: keeps
          ? { op: 'entry.update', entry: entry.id, values: { [field.key]: null } }
          : { op: 'entry.delete', entry: entry.id },
        done: () => {
          settled.add(entry.id);
          entries.delete(entry.id);
          return drop(m);
        },
      });
      continue;
    }
    const here = datedOf(entry);
    const move = moveOf(
      { entry: m.entryStamp, event: m.eventStamp },
      {
        entry: stampOf(here),
        event: seen,
        entryAt: new Date(entry.updatedAt).getTime(),
        eventAt: e.updated,
      },
    );
    if (move !== 'read') continue;
    const next = { title: e.title || here.title, when: whenOfSpan(e, field) };
    const noted = { ...m, entryStamp: stampOf(next), eventStamp: seen };
    settled.add(entry.id);
    if (stampOf(next) === stampOf(here)) await save(noted);
    else
      reads.push({
        op: {
          op: 'entry.update',
          entry: entry.id,
          values: { title: next.title, [field.key]: next.when },
        },
        done: () => save(noted),
      });
  }
  const send = async (batch: Read[]) => {
    const change = await submitChange(db, account, row.spaceId, {
      via: 'calendar',
      ops: batch.map((r) => r.op),
    });
    const created = change.effects.flatMap((f) => (f.kind === 'entry.created' ? [f.id] : []));
    for (const r of batch) await r.done(r.op.op === 'entry.create' ? created.shift()! : '');
  };
  let refused = 0;
  for (let i = 0; i < reads.length; i += 50) {
    const batch = reads.slice(i, i + 50);
    try {
      await send(batch);
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      // One of them does not fit: the others still go.
      for (const r of batch) await send([r]).catch(() => refused++);
    }
  }

  // 2. From Trame to the calendar.
  for (const m of [...byEntry.values()])
    if (!entries.has(m.entryId) && !settled.has(m.entryId)) {
      if (!m.gone) await client.remove(access, m.eventId);
      await drop(m);
    }
  for (const entry of entries.values()) {
    if (settled.has(entry.id)) continue;
    const m = byEntry.get(entry.id);
    const here = datedOf(entry);
    const stamp = stampOf(here);
    if (m && m.entryStamp === stamp) continue;
    if (!here.when) {
      if (m) {
        if (!m.gone) await client.remove(access, m.eventId);
        await drop(m);
      }
      continue;
    }
    const span = spanOfWhen(here.when);
    if (!m && (span.end <= since || byEntry.size >= MAX_MIRRORS)) continue;
    const written = await client.write(access, {
      // The same entry always writes the same event, even when a run was cut in the middle.
      id: m?.eventId ?? `trame${row.id}${entry.id}`.replaceAll('-', ''),
      known: Boolean(m),
      entry: entry.id,
      title: here.title,
      ...span,
      tz: row.timeZone,
      url: `${publicUrl}/s/${row.spaceId}?e=${entry.id}`,
    });
    await save({
      entryId: entry.id,
      eventId: written.id,
      entryStamp: stamp,
      eventStamp: eventStamp(written),
      imported: m?.imported ?? false,
      gone: false,
    });
  }
  // Only now: cut before the end, the next run reads the same changes again.
  await withSystem(db, (c) =>
    c.query('update calendar_syncs set cursor = $2 where id = $1', [row.id, remote.cursor]),
  );
  await openDoor(deps, row, access, now);
  return refused ? 'sync_some_refused' : null;
}

/** Asks the calendar's service to say when something changes: nothing polls (REGLES §2). */
async function openDoor(deps: SyncDeps, row: SyncRow, access: string, now: number): Promise<void> {
  const address = hookAddress(deps.publicUrl);
  if (deps.calendar.kind === 'none' || !address) return;
  if (row.channelExpires && row.channelExpires.getTime() - now > RENEW_BEFORE) return;
  const { client, vault } = deps.calendar;
  const channel = randomUUID();
  try {
    const { resource, expiresAt } = await client.watch(access, {
      channel,
      token: vault.seal(row.id, HOOK_CONTEXT),
      address,
    });
    await withSystem(deps.db, (c) =>
      c.query(
        `update calendar_syncs set channel = $2, channel_resource = $3, channel_expires = $4
         where id = $1`,
        [row.id, channel, resource, new Date(expiresAt)],
      ),
    );
    await closeDoor(deps, row);
  } catch (error) {
    // Without it, the agenda still follows each time it is opened or something is written here.
    deps.onError?.(error);
  }
}

/** The sync a knock is for; the seal is read before anything touches the base. */
export function syncOfHook(calendar: Calendar, headers: Headers): string | null {
  if (calendar.kind === 'none') return null;
  const token = calendar.client.hookToken(headers);
  if (!token) return null;
  try {
    return calendar.vault.open(token, HOOK_CONTEXT);
  } catch {
    return null;
  }
}

/** The events of the person's calendar that are entries already: shown once. */
export async function mirroredEvents(db: Database, accountId: string): Promise<Set<string>> {
  const rows = await withAccount(db, accountId, (c) =>
    c.query<{ id: string }>(
      `select m.event_id as id from calendar_mirrors m join calendar_syncs s on s.id = m.sync_id
       where s.account_id = $1 and not m.gone`,
      [accountId],
    ),
  );
  return new Set(rows.rows.map((r) => r.id));
}

/** Follows every write of a space, and keeps the doors open. */
export function startCalendarSync(deps: SyncDeps): {
  wrote: (space: string) => void;
  stop: () => void;
} {
  const failed = (error: unknown) => deps.onError?.(error);
  const run = async (query: string, values: unknown[]) => {
    const { rows } = await withSystem(deps.db, (c) => c.query<{ id: string }>(query, values));
    for (const { id } of rows) await runSync(deps, id);
  };
  // The doors close by themselves after a while: one look a day finds those to renew.
  const renew = () =>
    void run(
      `select id from calendar_syncs where channel_expires < now() + interval '2 days'`,
      [],
    ).catch(failed);
  const first = setTimeout(renew, 60_000);
  const daily = setInterval(renew, 86_400_000);
  first.unref();
  daily.unref();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  return {
    // Several writes in a row leave together.
    wrote: (space) => {
      if (timers.has(space)) return;
      timers.set(
        space,
        setTimeout(() => {
          timers.delete(space);
          run('select id from calendar_syncs where space_id = $1', [space]).catch(failed);
        }, 1500),
      );
    },
    stop: () => {
      clearTimeout(first);
      clearInterval(daily);
      for (const t of timers.values()) clearTimeout(t);
    },
  };
}
