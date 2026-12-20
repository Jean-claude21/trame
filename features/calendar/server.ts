import { Hono } from 'hono';
import type { Database } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import {
  calendarCallback,
  calendarConnectUrl,
  calendarDisconnect,
  calendarEvents,
  calendarStatus,
  type Calendar,
} from './application.ts';

export interface CalendarRoutesOptions {
  db: Database;
  calendar: Calendar;
  publicUrl: string;
}

/**
 * The person's calendar (`/v1/me/calendar`, `/auth/calendar/callback`) and its events for a period
 * (`GET /v1/me/calendar/events?from&to&tz`), read on display.
 */
export function calendarRoutes(options: CalendarRoutesOptions): Hono<AccountEnv> {
  const { db, calendar, publicUrl } = options;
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
    await calendarDisconnect(db, calendar, c.get('account'));
    return c.body(null, 204);
  });

  app.get('/v1/me/calendar/events', member, async (c) =>
    c.json(
      await calendarEvents(db, calendar, c.get('account'), {
        from: c.req.query('from'),
        to: c.req.query('to'),
        tz: c.req.query('tz') ?? undefined,
      }),
    ),
  );

  // The provider sends the person back here; any failure returns them with a word to show.
  app.get('/auth/calendar/callback', async (c) => {
    const code = c.req.query('code');
    const state = c.req.query('state');
    if (!code || !state) return c.redirect(`${publicUrl}/?calendar=refused`);
    try {
      const { back } = await calendarCallback(db, calendar, code, state);
      return c.redirect(`${publicUrl}${back}${back.includes('?') ? '&' : '?'}calendar=connected`);
    } catch {
      return c.redirect(`${publicUrl}/?calendar=failed`);
    }
  });

  return app;
}
