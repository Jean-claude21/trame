import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  createLogger,
  createVault,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withAccount,
  withSystem,
  type Database,
} from '@trame/platform';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { SYNC_MIGRATIONS } from '@trame/sync';
import { STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ACCOUNTS_MIGRATIONS, accountsRoutes } from '@trame/accounts';
import {
  CALENDAR_MIGRATIONS,
  calendarRoutes,
  CalendarRefused,
  forgetCalendarAccess,
  localCalendar,
  type Calendar,
  type CalendarClient,
} from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe.skipIf(!adminUrl)('calendar: the person’s events beside the agenda (spec 017)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const cookies: Record<string, string> = {};
  const revoked: string[] = [];
  let refusal: CalendarRefused | null = null;
  let lists = false;
  let silent = '';
  let shared = false;
  const client: CalendarClient = {
    ...localCalendar({ callbackUrl: '' }),
    authUrl: (state) => `https://provider.test/consent?state=${encodeURIComponent(state)}`,
    exchange: async (code) => ({
      refreshToken: `refresh-${code}`,
      accessToken: 'access',
      expiresAt: Date.now() + 3600_000,
      email: `${code}@agenda.test`,
      writes: true,
      lists,
    }),
    refresh: async () => {
      if (refusal) throw refusal;
      return { accessToken: 'access', expiresAt: Date.now() + 3600_000 };
    },
    revoke: async (token) => void revoked.push(token),
    events: async (_a, range, of) => {
      if (of && of === silent) throw new CalendarRefused(500, false);
      const own = {
        id: of === 'local-work' ? 'e2' : 'e1',
        title: `Réunion ${range.from}`,
        start: `${range.from}T09:00:00`,
        end: `${range.from}T10:00:00`,
        allDay: false,
        link: null,
      };
      return [own];
    },
  };
  const calendar: Calendar = {
    kind: 'linked',
    client,
    vault: createVault(randomBytes(32).toString('base64')),
    shared: async () => shared,
  };

  const req = (method: string, path: string, who?: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(who ? { cookie: cookies[who]!, origin: PUBLIC } : { origin: PUBLIC }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const json = async (r: Response) => (await r.json()) as Json;
  /** Consent through the provider: the state from the connect URL comes back with a code. */
  const connect = async (who: string) => {
    const { url } = await json(
      await req('POST', '/v1/me/calendar/connect', who, { back: '/s/x/agenda' }),
    );
    const state = new URL(url).searchParams.get('state')!;
    return req(
      'GET',
      `/auth/calendar/callback?code=${who}&state=${encodeURIComponent(state)}`,
      who,
    );
  };
  const week = '?from=2027-01-11&to=2027-01-17&tz=Europe/Paris';

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      SYNC_MIGRATIONS,
      CALENDAR_MIGRATIONS,
    ]);
    app = new Hono();
    app.route(
      '/',
      accountsRoutes({
        db,
        mailer: { send: async () => {} },
        admins: [],
        publicUrl: PUBLIC,
        log: createLogger('error'),
      }),
    );
    app.route('/', calendarRoutes({ db, calendar, publicUrl: PUBLIC }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    for (const name of ['ada', 'bob']) {
      const r = await req('POST', '/auth/sign-up', undefined, {
        email: `${name}@example.com`,
        password: PASSWORD,
        confirm: PASSWORD,
        terms: true,
        locale: 'fr',
      });
      cookies[name] =
        `trame_session=${/trame_session=([^;]+)/.exec(r.headers.get('set-cookie')!)![1]}`;
    }
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('C4: off at first; consent comes back to the page it left, connected', async () => {
    expect(await json(await req('GET', '/v1/me/calendar', 'ada'))).toEqual({
      state: 'off',
      email: '',
      writes: false,
      lists: false,
    });
    expect(await json(await req('GET', `/v1/me/calendar/events${week}`, 'ada'))).toEqual({
      state: 'off',
      events: [],
    });
    const back = await connect('ada');
    expect(back.status).toBe(302);
    expect(back.headers.get('location')).toBe(`${PUBLIC}/s/x/agenda?calendar=connected`);
    expect(await json(await req('GET', '/v1/me/calendar', 'ada'))).toEqual({
      state: 'connected',
      email: 'ada@agenda.test',
      writes: true,
      lists: false,
    });
  });

  it('C5: events are read for the period; only the sealed link is stored', async () => {
    const read = await json(await req('GET', `/v1/me/calendar/events${week}`, 'ada'));
    expect(read.state).toBe('connected');
    expect(read.events[0].title).toBe('Réunion 2027-01-11');
    const rows = await withSystem(
      db,
      async (c) => (await c.query('select * from calendar_links')).rows,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].sealed).not.toContain('refresh-ada');
    const tables = await withSystem(
      db,
      async (c) =>
        (
          await c.query(
            "select table_name from information_schema.tables where table_name like 'calendar%'",
          )
        ).rows,
    );
    expect(tables.map((t) => t.table_name).sort()).toEqual(['calendar_links']);
  });

  it('C8: one person’s link is invisible to another; a forged or old state is refused', async () => {
    expect((await json(await req('GET', '/v1/me/calendar', 'bob'))).state).toBe('off');
    const bobId = await withSystem(
      db,
      async (c) =>
        (await c.query("select id from accounts where email = 'bob@example.com'")).rows[0]
          .id as string,
    );
    const seen = await withAccount(db, bobId, async (c) => {
      await c.query(`set local role ${test.restrictedRole}`);
      return c.query('select 1 from calendar_links');
    });
    expect(seen.rowCount).toBe(0);
    const forged = await req('GET', '/auth/calendar/callback?code=bob&state=forged', 'bob');
    // Ada's own way back, sent to Bob: nothing of Bob's is tied to Ada, nor the other way.
    const { url } = await json(await req('POST', '/v1/me/calendar/connect', 'ada', {}));
    const hers = encodeURIComponent(new URL(url).searchParams.get('state')!);
    const lent = await req('GET', `/auth/calendar/callback?code=bob&state=${hers}`, 'bob');
    expect(lent.headers.get('location')).toBe(`${PUBLIC}/?calendar=failed`);
    expect((await json(await req('GET', '/v1/me/calendar', 'ada'))).email).toBe('ada@agenda.test');
    expect(forged.headers.get('location')).toBe(`${PUBLIC}/?calendar=failed`);
    expect((await json(await req('GET', '/v1/me/calendar', 'bob'))).state).toBe('off');
  });

  it('C6: an access refused for good says « to reconnect »; a passing failure does not', async () => {
    forgetCalendarAccess();
    refusal = new CalendarRefused(503, false);
    expect((await json(await req('GET', `/v1/me/calendar/events${week}`, 'ada'))).state).toBe(
      'unreachable',
    );
    expect((await json(await req('GET', '/v1/me/calendar', 'ada'))).state).toBe('connected');
    refusal = new CalendarRefused(400, true);
    expect(await json(await req('GET', `/v1/me/calendar/events${week}`, 'ada'))).toEqual({
      state: 'broken',
      events: [],
    });
    expect((await json(await req('GET', '/v1/me/calendar', 'ada'))).state).toBe('broken');
    refusal = null;
    await connect('ada');
    expect((await json(await req('GET', '/v1/me/calendar', 'ada'))).state).toBe('connected');
  });

  it('076 C1 to C4: the person ticks their calendars, and each keeps its own', async () => {
    const list = async (who: string) =>
      (await json(await req('GET', '/v1/me/calendar/list', who))).calendars as Json[];
    const read = async (who: string) =>
      json(await req('GET', `/v1/me/calendar/events${week}`, who));
    const choose = async (calendars: string[]) =>
      json(await req('PUT', '/v1/me/calendar/list', 'ada', { calendars }));
    // Linked before: Trame may not list them, the main one still shows.
    expect(await list('ada')).toEqual([]);
    expect((await choose([])).error.code).toBe('calendar_list_missing');
    expect((await read('ada')).events).toHaveLength(1);
    lists = true;
    await connect('ada');
    await connect('bob');
    expect((await list('ada')).map((c) => [c.name, c.chosen])).toEqual([
      ['agenda.local@exemple.com', true],
      ['Famille', false],
      ['Équipe', false],
    ]);
    await choose(['local', 'local-home', 'local-work', 'someone-else']);
    expect((await list('ada')).every((c) => c.chosen)).toBe(true);
    expect((await list('bob')).filter((c) => c.chosen)).toHaveLength(1);
    // The same event in two calendars shows once, in the first.
    expect((await read('ada')).events.map((e: Json) => [e.id, e.calendar])).toEqual([
      ['e1', 'local'],
      ['e2', 'local-work'],
    ]);
    silent = 'local-work';
    const partly = await read('ada');
    expect(partly).toMatchObject({ state: 'connected', missing: ['Équipe'] });
    expect(partly.events).toHaveLength(1);
    silent = '';
    // The same account linked again keeps its choice; none ticked shows none.
    await connect('ada');
    expect((await list('ada')).every((c) => c.chosen)).toBe(true);
    await choose([]);
    expect((await read('ada')).events).toEqual([]);
  });

  it('076 D1: unlinked while another link rests on the same consent, nothing is withdrawn', async () => {
    shared = true;
    expect((await req('DELETE', '/v1/me/calendar', 'ada')).status).toBe(204);
    expect(revoked).toEqual([]);
    shared = false;
    await connect('ada');
  });

  it('C6: disconnecting removes the link and revokes it with the provider', async () => {
    expect((await req('DELETE', '/v1/me/calendar', 'ada')).status).toBe(204);
    expect(revoked).toEqual(['refresh-ada']);
    expect((await json(await req('GET', '/v1/me/calendar', 'ada'))).state).toBe('off');
  });

  it('C8: a period over 62 days or reversed is refused; no session, no calendar', async () => {
    expect(
      (await req('GET', '/v1/me/calendar/events?from=2027-01-01&to=2027-04-01', 'ada')).status,
    ).toBe(400);
    expect(
      (await req('GET', '/v1/me/calendar/events?from=2027-01-10&to=2027-01-01', 'ada')).status,
    ).toBe(400);
    expect((await req('GET', `/v1/me/calendar/events${week}`)).status).toBe(401);
  });

  it('C7: without a client the calendar says unavailable and refuses to connect', async () => {
    const none = new Hono();
    none.route('/', calendarRoutes({ db, calendar: { kind: 'none' }, publicUrl: PUBLIC }));
    none.onError((error, c) => c.json(toErrorBody(error).body, toErrorBody(error).status as 400));
    const h = { cookie: cookies.ada!, origin: PUBLIC, 'content-type': 'application/json' };
    expect(await (await none.request('/v1/me/calendar', { headers: h })).json()).toEqual({
      state: 'unavailable',
      email: '',
      writes: false,
      lists: false,
    });
    expect(
      (await none.request('/v1/me/calendar/connect', { method: 'POST', headers: h, body: '{}' }))
        .status,
    ).toBe(409);
  });
});
