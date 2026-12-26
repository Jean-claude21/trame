import { randomUUID } from 'node:crypto';
import {
  AppError,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
  type Vault,
} from '@trame/platform';
import type { Account } from '@trame/accounts';
import {
  AgendaRange,
  ChosenCalendars,
  EventInput,
  EventPatch,
  eventSpan,
  MAX_EVENTS,
  type CalendarClient,
  type CalendarEvent,
  type CalendarRead,
  type CalendarState,
  type OwnCalendar,
} from './domain.ts';

/** The calendar of this installation: a provider with Trame's OAuth client, or none. */
export type Calendar =
  | {
      kind: 'linked';
      client: CalendarClient;
      vault: Vault;
      /** Whether another link of this person rests on the same consent, given with that address. */
      shared?: (accountId: string, email: string) => Promise<boolean>;
    }
  | { kind: 'none' };

const STATE_CONTEXT = 'calendar-state';
const linkContext = (accountId: string) => `calendar:${accountId}`;
/** Access tokens in memory only (one server instance), per account. */
const access = new Map<string, { token: string; expiresAt: number }>();
/** The list of calendars, a few minutes in memory: names and colours seldom change. */
const lists = new Map<string, { calendars: OwnCalendar[]; until: number }>();
const LIST_MS = 5 * 60_000;

interface LinkRow {
  email: string;
  sealed: string;
  broken: boolean;
  writes: boolean;
  lists: boolean;
  calendars: string[] | null;
}

async function linkOf(db: Database, accountId: string): Promise<LinkRow | undefined> {
  return withAccount(
    db,
    accountId,
    async (c) =>
      (
        await c.query<LinkRow>(
          `select email, sealed, broken_at is not null as broken, writes, lists, calendars
           from calendar_links where account_id = $1`,
          [accountId],
        )
      ).rows[0],
  );
}

export async function calendarStatus(
  db: Database,
  calendar: Calendar,
  account: Account,
): Promise<{ state: CalendarState; email: string; writes: boolean; lists: boolean }> {
  const none = { email: '', writes: false, lists: false };
  if (calendar.kind === 'none') return { state: 'unavailable', ...none };
  const link = await linkOf(db, account.id);
  if (!link) return { state: 'off', ...none };
  const { email, writes, lists } = link;
  return { state: link.broken ? 'broken' : 'connected', email, writes, lists };
}

/** Where to send the person to allow Trame to read their calendar; the state proves who comes back. */
export function calendarConnectUrl(calendar: Calendar, account: Account, back: string): string {
  if (calendar.kind === 'none') throw new AppError('calendar_unavailable', 409);
  const safeBack = back.startsWith('/') && !back.startsWith('//') ? back : '/';
  const state = calendar.vault.seal(
    JSON.stringify({ a: account.id, e: Date.now() + 10 * 60 * 1000, b: safeBack }),
    STATE_CONTEXT,
  );
  return calendar.client.authUrl(state);
}

/** The provider's answer: the code is exchanged and the refresh token sealed for this account. */
export async function calendarCallback(
  db: Database,
  calendar: Calendar,
  account: Account,
  code: string,
  state: string,
): Promise<{ back: string }> {
  if (calendar.kind === 'none') throw new AppError('calendar_unavailable', 409);
  let claim: { a: string; e: number; b: string };
  try {
    claim = JSON.parse(calendar.vault.open(state, STATE_CONTEXT)) as typeof claim;
  } catch {
    throw new AppError('calendar_state_invalid', 400);
  }
  // Whoever comes back is whoever left: a link sent to someone else gives nothing.
  if (claim.e < Date.now() || claim.a !== account.id)
    throw new AppError('calendar_state_invalid', 400);
  const tokens = await calendar.client.exchange(code);
  await withSystem(db, async (c) => {
    await c.query(
      `insert into calendar_links (account_id, email, sealed, writes, lists) values ($1, $2, $3, $4, $5)
       on conflict (account_id) do update
         set email = excluded.email, sealed = excluded.sealed, writes = excluded.writes,
           lists = excluded.lists, broken_at = null, created_at = now(),
           -- Another account has other calendars: the choice starts again.
           calendars = case when calendar_links.email = excluded.email then calendar_links.calendars end`,
      [
        claim.a,
        tokens.email,
        calendar.vault.seal(tokens.refreshToken, linkContext(claim.a)),
        tokens.writes,
        tokens.lists,
      ],
    );
    await recordJournal(c, {
      accountId: claim.a,
      actor: tokens.email,
      kind: 'calendar.connected',
      subject: claim.a,
      data: {},
    });
  });
  lists.delete(claim.a);
  access.set(claim.a, { token: tokens.accessToken, expiresAt: tokens.expiresAt });
  return { back: claim.b };
}

export async function calendarDisconnect(
  db: Database,
  calendar: Calendar,
  account: Account,
): Promise<void> {
  if (calendar.kind === 'none') return;
  const gone = await withSystem(db, async (c) => {
    const row = (
      await c.query<{ sealed: string; email: string }>(
        'delete from calendar_links where account_id = $1 returning sealed, email',
        [account.id],
      )
    ).rows[0];
    if (row)
      await recordJournal(c, {
        accountId: account.id,
        actor: account.email,
        kind: 'calendar.disconnected',
        subject: account.id,
        data: {},
      });
    return row;
  });
  access.delete(account.id);
  lists.delete(account.id);
  // The service withdraws everything Trame was given at once: what else rests on it would stop.
  if (gone && !(await calendar.shared?.(account.id, gone.email)))
    await calendar.client
      .revoke(calendar.vault.open(gone.sealed, linkContext(account.id)))
      .catch(() => undefined);
}

async function markBroken(db: Database, accountId: string): Promise<void> {
  access.delete(accountId);
  await withSystem(db, (c) =>
    c.query('update calendar_links set broken_at = now() where account_id = $1', [accountId]),
  );
}

/** A living access for this person; the link must exist and hold. */
export async function accessTo(
  db: Database,
  calendar: Extract<Calendar, { kind: 'linked' }>,
  accountId: string,
): Promise<string> {
  const known = access.get(accountId);
  if (known && known.expiresAt >= Date.now() + 60_000) return known.token;
  const link = await linkOf(db, accountId);
  if (!link) throw new AppError('calendar_off', 409);
  if (link.broken) throw new AppError('calendar_broken', 409);
  try {
    const fresh = await calendar.client.refresh(
      calendar.vault.open(link.sealed, linkContext(accountId)),
    );
    access.set(accountId, { token: fresh.accessToken, expiresAt: fresh.expiresAt });
    return fresh.accessToken;
  } catch (error) {
    if ((error as { revoked?: unknown }).revoked === true) await markBroken(db, accountId);
    throw error;
  }
}

/** The address this person linked their calendar with, or null. */
export async function calendarEmail(db: Database, accountId: string): Promise<string | null> {
  return (await linkOf(db, accountId))?.email ?? null;
}

const revoked = (error: unknown) => (error as { revoked?: unknown }).revoked === true;

async function ownCalendars(
  db: Database,
  calendar: Extract<Calendar, { kind: 'linked' }>,
  accountId: string,
): Promise<OwnCalendar[]> {
  const known = lists.get(accountId);
  if (known && known.until > Date.now()) return known.calendars;
  const calendars = await calendar.client.calendars(await accessTo(db, calendar, accountId));
  lists.set(accountId, { calendars, until: Date.now() + LIST_MS });
  return calendars;
}

/** The person's calendars and which ones they see in Trame; the main one until they choose. */
export async function listCalendars(
  db: Database,
  calendar: Calendar,
  account: Account,
): Promise<{ calendars: (OwnCalendar & { chosen: boolean })[] }> {
  if (calendar.kind === 'none') throw new AppError('calendar_unavailable', 409);
  const link = await linkOf(db, account.id);
  if (!link) throw new AppError('calendar_off', 409);
  if (!link.lists) return { calendars: [] };
  try {
    const all = await ownCalendars(db, calendar, account.id);
    return {
      calendars: all.map((c) => ({ ...c, chosen: link.calendars?.includes(c.id) ?? c.primary })),
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (revoked(error)) {
      await markBroken(db, account.id);
      throw new AppError('calendar_broken', 409);
    }
    throw new AppError('calendar_unreachable', 502);
  }
}

/** Keeps the calendars the person ticked; one that is not theirs is left out. */
export async function chooseCalendars(
  db: Database,
  calendar: Calendar,
  account: Account,
  input: unknown,
): Promise<{ calendars: (OwnCalendar & { chosen: boolean })[] }> {
  const parsed = ChosenCalendars.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_calendars', 400);
  const { calendars } = await listCalendars(db, calendar, account);
  if (!calendars.length) throw new AppError('calendar_list_missing', 409);
  const chosen = calendars.map((c) => c.id).filter((id) => parsed.data.calendars.includes(id));
  await withSystem(db, (c) =>
    c.query('update calendar_links set calendars = $2 where account_id = $1', [account.id, chosen]),
  );
  return { calendars: calendars.map((c) => ({ ...c, chosen: chosen.includes(c.id) })) };
}

/**
 * The person's events for a period, read now in the calendars they chose (nothing stored). An access
 * refused for good marks the link « to reconnect »; a passing failure says « unreachable », and one
 * calendar that fails does not hide the others.
 */
export async function calendarEvents(
  db: Database,
  calendar: Calendar,
  account: Pick<Account, 'id'>,
  input: unknown,
): Promise<CalendarRead> {
  const parsed = AgendaRange.safeParse(input);
  if (!parsed.success)
    throw new AppError('invalid_range', 400, { reason: parsed.error.issues[0]?.message });
  if (calendar.kind === 'none') return { state: 'unavailable', events: [] };
  const link = await linkOf(db, account.id);
  if (!link) return { state: 'off', events: [] };
  if (link.broken) return { state: 'broken', events: [] };
  try {
    const token = await accessTo(db, calendar, account.id);
    // Without the list, or while it fails, the main one is still read.
    const all = link.lists
      ? await ownCalendars(db, calendar, account.id).catch((error: unknown) => {
          if (revoked(error)) throw error;
          return [];
        })
      : [];
    const calendars = all.filter((c) => link.calendars?.includes(c.id) ?? c.primary);
    if (all.length && !calendars.length) return { state: 'connected', events: [], calendars };
    const reads = await Promise.allSettled(
      calendars.length
        ? calendars.map(async (c) =>
            (await calendar.client.events(token, parsed.data, c.primary ? undefined : c.id)).map(
              (e) => ({ ...e, calendar: c.id }),
            ),
          )
        : [calendar.client.events(token, parsed.data)],
    );
    const failed = reads.flatMap((r) => (r.status === 'rejected' ? [r.reason as unknown] : []));
    if (failed.some(revoked) || failed.length === reads.length) throw failed[0];
    // An event in two calendars shows once, in the first.
    const events = new Map<string, CalendarRead['events'][number]>();
    for (const r of reads)
      if (r.status === 'fulfilled')
        for (const e of r.value.slice(0, MAX_EVENTS)) if (!events.has(e.id)) events.set(e.id, e);
    return {
      state: 'connected',
      events: [...events.values()].sort((a, b) => a.start.localeCompare(b.start)),
      calendars,
      ...(failed.length
        ? {
            missing: calendars.filter((_, n) => reads[n]!.status === 'rejected').map((c) => c.name),
          }
        : {}),
    };
  } catch (error) {
    // Any adapter's refusal carries `revoked` (the domain's CalendarRefused, or the provider's own).
    if (!revoked(error)) return { state: 'unreachable', events: [] };
    await markBroken(db, account.id);
    return { state: 'broken', events: [] };
  }
}

/** A refusal of the calendar, in Trame's words; an access gone for good marks the link. */
async function writing<T>(db: Database, account: Pick<Account, 'id'>, run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (!revoked(error)) throw new AppError('calendar_unreachable', 502);
    await markBroken(db, account.id);
    throw new AppError('calendar_broken', 409);
  }
}

async function writable(
  db: Database,
  calendar: Calendar,
  account: Pick<Account, 'id'>,
): Promise<Extract<Calendar, { kind: 'linked' }>> {
  if (calendar.kind === 'none') throw new AppError('calendar_unavailable', 409);
  const link = await linkOf(db, account.id);
  if (!link) throw new AppError('calendar_off', 409);
  if (!link.writes) throw new AppError('calendar_read_only', 409);
  return calendar;
}

/** An event of the main calendar, looked for on the day it starts. */
async function eventOn(
  db: Database,
  calendar: Calendar,
  account: Pick<Account, 'id'>,
  id: string,
  day: string,
  tz: string,
) {
  const read = await calendarEvents(db, calendar, account, { from: day, to: day, tz });
  if (read.state !== 'connected') throw new AppError(`calendar_${read.state}`, 409);
  const found = read.events.find((e) => e.id === id);
  if (!found) throw new AppError('event_not_found', 404, { day });
  const of = read.calendars?.find((c) => c.id === found.calendar);
  if (of && !of.primary) throw new AppError('event_other_calendar', 409, { calendar: of.name });
  return found;
}

const withGuests = (event: CalendarEvent) =>
  new AppError('event_has_guests', 409, {
    guests: (event.guests ?? []).slice(0, 10).map((g) => g.email),
    do: 'ask the person, then send tell:true',
  });

/** Puts an event in the person's main calendar, or changes one (spec 081). */
export async function writeEvent(
  db: Database,
  calendar: Calendar,
  account: Pick<Account, 'id'>,
  input: unknown,
  publicUrl: string,
  id?: string,
): Promise<
  Pick<CalendarEvent, 'id' | 'title' | 'start' | 'end' | 'allDay' | 'place' | 'meet' | 'guests'> & {
    link?: string | null;
  }
> {
  const parsed = (id ? EventPatch : EventInput).safeParse(input);
  if (!parsed.success)
    throw new AppError('invalid_event', 400, { path: parsed.error.issues[0]?.path.join('.') });
  const asked = parsed.data;
  const tz = asked.timeZone;
  const linked = await writable(db, calendar, account);
  const was =
    id && 'day' in asked ? await eventOn(db, calendar, account, id, asked.day as string, tz) : null;
  // Someone else is concerned: whoever changes it says that they know.
  if (was?.guests?.length && !('tell' in asked && asked.tell === true)) throw withGuests(was);
  let span = asked.start ? eventSpan(asked.start, asked.end) : null;
  if (was && !asked.start && !asked.end) {
    const cut = (at: string) => at.slice(0, was.allDay ? 10 : 16);
    span = { start: cut(was.start), end: cut(was.end), allDay: was.allDay };
  } else if (was && !asked.start)
    span = eventSpan(was.start.slice(0, was.allDay ? 10 : 16), asked.end);
  else if (was && asked.start && !asked.end && span && !span.allDay && !was.allDay) {
    // Moved, it keeps how long it lasts.
    const lasts = Date.parse(was.end) - Date.parse(was.start);
    span.end = new Date(Date.parse(`${span.start}:00Z`) + lasts).toISOString().slice(0, 16);
  }
  if (!span) throw new AppError('invalid_event', 400, { path: 'start, end' });
  const made = await writing(db, account, async () =>
    linked.client.write(await accessTo(db, linked, account.id), {
      id: id ?? `trame${randomUUID()}`.replaceAll('-', ''),
      known: Boolean(id),
      entry: null,
      title: asked.title ?? was!.title,
      ...span,
      tz,
      url: publicUrl,
      place: asked.place,
      notes: asked.notes,
      guests: asked.guests,
      meet: asked.meet,
      tell: Boolean(asked.guests?.length || was?.guests?.length),
    }),
  );
  return {
    id: made.id,
    title: made.title,
    start: made.start,
    end: made.end,
    allDay: made.allDay,
    ...(made.link ? { link: made.link } : {}),
    ...(made.place ? { place: made.place } : {}),
    ...(made.meet ? { meet: made.meet } : {}),
    ...(made.guests?.length ? { guests: made.guests } : {}),
  };
}

export async function removeEvent(
  db: Database,
  calendar: Calendar,
  account: Pick<Account, 'id'>,
  id: string,
  where: { day: string; tz: string; tell?: boolean },
): Promise<void> {
  const day = EventPatch.shape.day.safeParse(where.day);
  if (!day.success) throw new AppError('invalid_event', 400, { path: 'day' });
  const linked = await writable(db, calendar, account);
  const was = await eventOn(db, calendar, account, id, day.data, where.tz);
  const others = Boolean(was.guests?.length);
  if (others && !where.tell) throw withGuests(was);
  await writing(db, account, async () =>
    linked.client.remove(await accessTo(db, linked, account.id), id, others),
  );
}

/** Forgets cached access (tests). */
export function forgetCalendarAccess(): void {
  access.clear();
  lists.clear();
}
