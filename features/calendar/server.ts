import { Hono } from 'hono';
import { AppError, type Database } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import {
  calendarCallback,
  calendarConnectUrl,
  calendarDisconnect,
  calendarEvents,
  calendarStatus,
  chooseCalendars,
  listCalendars,
  removeEvent,
  writeEvent,
  type Calendar,
} from './application.ts';
import { followOfHook, runFollow, stopFollow, type SyncDeps } from '@trame/sync';
import {
  calendarTool,
  CALENDAR_TOOL,
  listSyncs,
  mirroredEvents,
  startSync,
  stopAll,
} from './sync.ts';

export interface CalendarRoutesOptions {
  db: Database;
  calendar: Calendar;
  publicUrl: string;
  onError?: ((error: unknown) => void) | undefined;
}

/**
 * The person's calendar (`/v1/me/calendar`, `/auth/calendar/callback`) and its events for a period
 * (`GET /v1/me/calendar/events?from&to&tz`), read on display.
 */
export function calendarRoutes(options: CalendarRoutesOptions): Hono<AccountEnv> {
  const { db, calendar, publicUrl } = options;
  const deps: SyncDeps = {
    db,
    tools: calendarTool(db, calendar),
    vault: calendar.kind === 'none' ? null : calendar.vault,
    publicUrl,
    onError: options.onError,
  };
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });

  app.get('/v1/me/calendar', member, async (c) =>
    c.json(await calendarStatus(db, calendar, c.get('account'))),
  );

  app.post('/v1/me/calendar/connect', member, async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { back?: unknown };
    const back = typeof body.back === 'string' ? body.back : '/';
    return c.json({ url: calendarConnectUrl(calendar, c.get('account'), back) });
  });

  app.delete('/v1/me/calendar', member, async (c) => {
    await stopAll(deps, c.get('account'));
    await calendarDisconnect(db, calendar, c.get('account'));
    return c.body(null, 204);
  });

  // Which of their calendars the person sees in Trame (spec 076).
  app.get('/v1/me/calendar/list', member, async (c) =>
    c.json(await listCalendars(db, calendar, c.get('account'))),
  );
  app.put('/v1/me/calendar/list', member, async (c) =>
    c.json(
      await chooseCalendars(db, calendar, c.get('account'), await c.req.json().catch(() => ({}))),
    ),
  );

  app.get('/v1/me/calendar/events', member, async (c) => {
    const read = await calendarEvents(db, calendar, c.get('account'), {
      from: c.req.query('from'),
      to: c.req.query('to'),
      tz: c.req.query('tz') ?? undefined,
    });
    if (read.state !== 'connected') return c.json(read);
    // An event that is an entry already shows once, as the entry.
    const mirrored = await mirroredEvents(db, c.get('account').id);
    return c.json({ ...read, events: read.events.filter((e) => !mirrored.has(e.id)) });
  });

  // One event at a time, in the main calendar (spec 081).
  app.post('/v1/me/calendar/events', member, async (c) => {
    const body: unknown = await c.req.json().catch(() => ({}));
    return c.json(await writeEvent(db, calendar, c.get('account'), body, publicUrl), 201);
  });
  app.patch('/v1/me/calendar/events/:event', member, async (c) => {
    const body: unknown = await c.req.json().catch(() => ({}));
    return c.json(
      await writeEvent(db, calendar, c.get('account'), body, publicUrl, c.req.param('event')),
    );
  });
  app.delete('/v1/me/calendar/events/:event', member, async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as {
      day?: unknown;
      timeZone?: unknown;
      tell?: unknown;
    };
    await removeEvent(db, calendar, c.get('account'), c.req.param('event'), {
      day: String(body.day ?? ''),
      tz: typeof body.timeZone === 'string' ? body.timeZone : 'UTC',
      tell: body.tell === true,
    });
    return c.body(null, 204);
  });

  // The collections that follow the calendar, both ways (spec 050).
  app.get('/v1/me/calendar/syncs', member, async (c) =>
    c.json({ syncs: await listSyncs(db, c.get('account')) }),
  );
  app.post('/v1/me/calendar/syncs', member, async (c) => {
    const id = await startSync(deps, c.get('account'), await c.req.json().catch(() => ({})));
    await runFollow(deps, id);
    return c.json(
      (await listSyncs(db, c.get('account'))).find((s) => s.id === id),
      201,
    );
  });
  app.post('/v1/me/calendar/syncs/:id{[0-9a-f-]{36}}/run', member, async (c) => {
    const mine = await listSyncs(db, c.get('account'));
    if (!mine.some((s) => s.id === c.req.param('id'))) throw new AppError('sync_not_found', 404);
    await runFollow(deps, c.req.param('id'));
    return c.json({ syncs: await listSyncs(db, c.get('account')) });
  });
  app.delete('/v1/me/calendar/syncs/:id{[0-9a-f-]{36}}', member, async (c) => {
    await stopFollow(deps, c.get('account'), c.req.param('id'));
    return c.body(null, 204);
  });
  // The calendar's service knocks here when something changed; it says what to read, never what is in it.
  app.post('/v1/calendar/hook', (c) => {
    const id = followOfHook(deps, CALENDAR_TOOL, c.req.raw.headers);
    if (id) runFollow(deps, id).catch((error: unknown) => options.onError?.(error));
    return c.body(null, 204);
  });

  // The provider sends the person back here; any failure returns them with a word to show.
  app.get('/auth/calendar/callback', member, async (c) => {
    const code = c.req.query('code');
    const state = c.req.query('state');
    if (!code || !state) return c.redirect(`${publicUrl}/?calendar=refused`);
    try {
      const { back } = await calendarCallback(db, calendar, c.get('account'), code, state);
      return c.redirect(`${publicUrl}${back}${back.includes('?') ? '&' : '?'}calendar=connected`);
    } catch {
      return c.redirect(`${publicUrl}/?calendar=failed`);
    }
  });

  return app;
}
