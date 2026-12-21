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
  CalendarRefused,
  MAX_EVENTS,
  type CalendarClient,
  type CalendarRead,
  type CalendarState,
} from './domain.ts';

/** The calendar of this installation: a provider with Trame's OAuth client, or none. */
export type Calendar = { kind: 'linked'; client: CalendarClient; vault: Vault } | { kind: 'none' };

const STATE_CONTEXT = 'calendar-state';
const linkContext = (accountId: string) => `calendar:${accountId}`;
/** Access tokens in memory only (one server instance), per account. */
const access = new Map<string, { token: string; expiresAt: number }>();

interface LinkRow {
  email: string;
  sealed: string;
  broken: boolean;
}

async function linkOf(db: Database, accountId: string): Promise<LinkRow | undefined> {
  return withAccount(
    db,
    accountId,
    async (c) =>
      (
        await c.query<LinkRow>(
          `select email, sealed, broken_at is not null as broken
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
): Promise<{ state: CalendarState; email: string }> {
  if (calendar.kind === 'none') return { state: 'unavailable', email: '' };
  const link = await linkOf(db, account.id);
  if (!link) return { state: 'off', email: '' };
  return { state: link.broken ? 'broken' : 'connected', email: link.email };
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
  if (claim.e < Date.now()) throw new AppError('calendar_state_invalid', 400);
  const tokens = await calendar.client.exchange(code);
  await withSystem(db, async (c) => {
    await c.query(
      `insert into calendar_links (account_id, email, sealed) values ($1, $2, $3)
       on conflict (account_id) do update
         set email = excluded.email, sealed = excluded.sealed, broken_at = null, created_at = now()`,
      [claim.a, tokens.email, calendar.vault.seal(tokens.refreshToken, linkContext(claim.a))],
    );
    await recordJournal(c, {
      accountId: claim.a,
      actor: tokens.email,
      kind: 'calendar.connected',
      subject: claim.a,
      data: {},
    });
  });
  access.set(claim.a, { token: tokens.accessToken, expiresAt: tokens.expiresAt });
  return { back: claim.b };
}

export async function calendarDisconnect(
  db: Database,
  calendar: Calendar,
  account: Account,
): Promise<void> {
  if (calendar.kind === 'none') return;
  const sealed = await withSystem(db, async (c) => {
    const row = (
      await c.query<{ sealed: string }>(
        'delete from calendar_links where account_id = $1 returning sealed',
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
    return row?.sealed;
  });
  access.delete(account.id);
  if (sealed)
    await calendar.client
      .revoke(calendar.vault.open(sealed, linkContext(account.id)))
      .catch(() => undefined);
}

async function markBroken(db: Database, accountId: string): Promise<void> {
  access.delete(accountId);
  await withSystem(db, (c) =>
    c.query('update calendar_links set broken_at = now() where account_id = $1', [accountId]),
  );
}

/**
 * The person's events for a period, read from their calendar now (nothing stored). An access
 * refused for good marks the link « to reconnect »; a passing failure says « unreachable ».
 */
export async function calendarEvents(
  db: Database,
  calendar: Calendar,
  account: Account,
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
    let token = access.get(account.id);
    if (!token || token.expiresAt < Date.now() + 60_000) {
      const fresh = await calendar.client.refresh(
        calendar.vault.open(link.sealed, linkContext(account.id)),
      );
      token = { token: fresh.accessToken, expiresAt: fresh.expiresAt };
      access.set(account.id, token);
    }
    const events = await calendar.client.events(token.token, parsed.data);
    return { state: 'connected', events: events.slice(0, MAX_EVENTS) };
  } catch (error) {
    // Any adapter's refusal carries `revoked` (the domain's CalendarRefused, or the provider's own).
    if (error instanceof CalendarRefused || (error as { revoked?: unknown }).revoked === true) {
      if (!(error as { revoked?: unknown }).revoked) return { state: 'unreachable', events: [] };
      await markBroken(db, account.id);
      return { state: 'broken', events: [] };
    }
    return { state: 'unreachable', events: [] };
  }
}

/** Forgets cached access (tests). */
export function forgetCalendarAccess(): void {
  access.clear();
}
