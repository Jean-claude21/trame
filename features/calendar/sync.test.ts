import { randomBytes } from 'node:crypto';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, accountsRoutes, signUp } from '@trame/accounts';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { SYNC_MIGRATIONS } from '@trame/sync';
import { STRUCTURE_MIGRATIONS, structureRoutes } from '@trame/structure';
import { ENTRIES_MIGRATIONS, entriesRoutes } from '@trame/entries';
import { ROUTINES_MIGRATIONS } from '@trame/routines';
import {
  CALENDAR_MIGRATIONS,
  calendarRoutes,
  forgetCalendarAccess,
  localCalendar,
  spanOfWhen,
  whenOfSpan,
  type Calendar,
} from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe('an entry’s date and an event say the same thing (spec 050)', () => {
  const full = { time: true, end: true };
  it('goes there and back without moving', () => {
    for (const when of [
      '2027-01-12T09:00',
      '2027-01-12T09:00/2027-01-12T09:30',
      '2027-01-12T00:00',
      '2027-01-12T00:00/2027-01-14T00:00',
      '2027-01-12T23:30',
    ])
      expect(whenOfSpan(spanOfWhen(when), full)).toBe(when);
    for (const when of ['2027-02-28', '2027-02-28/2027-03-02'])
      expect(whenOfSpan(spanOfWhen(when), { end: true })).toBe(when);
  });
  it('counts whole days as calendars do, and one hour without an end', () => {
    expect(spanOfWhen('2027-02-28')).toEqual({
      start: '2027-02-28',
      end: '2027-03-01',
      allDay: true,
    });
    expect(spanOfWhen('2027-01-12T23:30').end).toBe('2027-01-13T00:30');
  });
  it('fits an event to a field that only holds a day', () => {
    const span = { start: '2027-01-12T09:00', end: '2027-01-12T09:30', allDay: false };
    expect(whenOfSpan(span, {})).toBe('2027-01-12');
  });
});

describe.skipIf(!adminUrl)('a collection and a calendar follow each other (spec 050)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const cookies: Record<string, string> = {};
  let space = '';
  let type = '';
  let sync = '';
  let writes = true;
  const local = localCalendar({ callbackUrl: '' });
  const calendar: Calendar = {
    kind: 'linked',
    client: {
      ...local,
      authUrl: (state) => `https://provider.test/consent?state=${encodeURIComponent(state)}`,
      exchange: async (code) => ({
        refreshToken: `refresh-${code}`,
        accessToken: 'access',
        expiresAt: Date.now() + 3600_000,
        email: `${code}@agenda.test`,
        writes,
        lists: true,
      }),
    },
    vault: createVault(randomBytes(32).toString('base64')),
  };
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

  const req = (method: string, path: string, body?: unknown, who = 'ada', extra = {}) =>
    app.request(path, {
      method,
      headers: {
        'content-type': 'application/json',
        origin: PUBLIC,
        ...(cookies[who] ? { cookie: cookies[who] } : {}),
        ...extra,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const json = async (method: string, path: string, body?: unknown, who?: string) =>
    (await (await req(method, path, body, who)).json()) as Json;
  const connect = async (who: string) => {
    const { url } = await json('POST', '/v1/me/calendar/connect', {}, who);
    const state = encodeURIComponent(new URL(url).searchParams.get('state')!);
    return req('GET', `/auth/calendar/callback?code=${who}&state=${state}`, undefined, who);
  };
  const change = async (ops: unknown[]) => {
    const made = await json('POST', `/v1/spaces/${space}/changes`, { ops });
    expect(made).toMatchObject({ state: 'applied' });
    return made;
  };
  const follow = () => json('POST', `/v1/me/calendar/syncs/${sync}/run`);
  const entries = async (): Promise<Json[]> =>
    (await json('GET', `/v1/spaces/${space}/entries?type=${type}`)).entries;
  const named = async (title: string) => (await entries()).find((e) => e.values.title === title);
  const event = (title: string) => [...local.store.values()].find((e) => e.title === title);
  const start = (imports: boolean, who = 'ada') =>
    req(
      'POST',
      '/v1/me/calendar/syncs',
      { space, type, field: 'when', imports, timeZone: 'Europe/Paris' },
      who,
    );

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
      ENTRIES_MIGRATIONS,
      ROUTINES_MIGRATIONS,
    ]);
    app = new Hono();
    const mailer = { send: async () => {} };
    const log = createLogger('error');
    app.route('/', accountsRoutes({ db, mailer, admins: [], publicUrl: PUBLIC, log }));
    app.route('/', structureRoutes({ db }));
    app.route('/', entriesRoutes({ db }));
    app.route('/', calendarRoutes({ db, calendar, publicUrl: PUBLIC }));
    app.onError((e, c) => c.json(toErrorBody(e).body, toErrorBody(e).status as 400));
    const ids: string[] = [];
    for (const name of ['ada', 'leo']) {
      const r = await req('POST', '/auth/sign-up', {
        email: `${name}@example.com`,
        password: PASSWORD,
        confirm: PASSWORD,
        terms: true,
        locale: 'fr',
      });
      cookies[name] =
        `trame_session=${/trame_session=([^;]+)/.exec(r.headers.get('set-cookie')!)![1]}`;
      ids.push(((await r.json()) as Json).id);
    }
    space = await withSystem(db, async (c) => {
      const { id } = (
        await c.query<{ id: string }>(
          "insert into spaces (name, kind, created_by) values ('Maison', 'shared', $1) returning id",
          [ids[0]],
        )
      ).rows[0]!;
      await c.query(
        "insert into members (space_id, account_id, role) values ($1, $2, 'owner'), ($1, $3, 'read')",
        [id, ...ids],
      );
      return id;
    });
    const fields = [
      { key: 'title', label: 'Titre', kind: 'text' },
      { key: 'when', label: 'Quand', kind: 'date', time: true, end: true },
    ];
    const made = await change([
      { op: 'app.create', app: { name: 'Vie' } },
      { op: 'type.create', appOp: 0, type: { name: 'Moment', fields } },
      { op: 'entry.create', typeOp: 1, values: { title: 'Dentiste', when: `${day(2)}T09:00` } },
      {
        op: 'entry.create',
        typeOp: 1,
        values: { title: 'Voyage', when: `${day(5)}T00:00/${day(7)}T00:00` },
      },
      { op: 'entry.create', typeOp: 1, values: { title: 'Passé', when: `${day(-30)}T09:00` } },
      { op: 'entry.create', typeOp: 1, values: { title: 'Un jour' } },
    ]);
    type = made.effects[1].id;
    local.touch({ id: 'own1', title: 'Yoga', start: `${day(3)}T18:00`, end: `${day(3)}T19:30` });
    local.touch({
      id: 'weekly',
      title: 'Réunion du lundi',
      start: `${day(3)}T10:00`,
      end: `${day(3)}T11:00`,
      recurring: true,
    });
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('S1: needs a calendar that lets Trame write, a dated field, and the right to write', async () => {
    expect((await json('POST', '/v1/me/calendar/syncs', {})).error.code).toBe('invalid_sync');
    expect(((await (await start(true)).json()) as Json).error.code).toBe('calendar_off');
    writes = false;
    await connect('ada');
    expect(((await (await start(true)).json()) as Json).error.code).toBe('calendar_read_only');
    writes = true;
    await connect('ada');
    await connect('leo');
    expect((await start(true, 'leo')).status).toBe(403);
  });

  it('S2: what is ahead goes to the calendar, the person’s own events come in, once', async () => {
    const made = await start(true);
    expect(made.status).toBe(201);
    const row = (await made.json()) as Json;
    expect(row).toMatchObject({ problem: null, imports: true });
    expect(row.lastAt).toBeTruthy();
    sync = row.id;
    expect(event('Dentiste')).toMatchObject({
      start: `${day(2)}T09:00`,
      end: `${day(2)}T10:00`,
      allDay: false,
    });
    expect(event('Voyage')).toMatchObject({ start: day(5), end: day(8), allDay: true });
    expect(event('Passé')).toBeUndefined();
    expect(event('Un jour')).toBeUndefined();
    expect((await named('Yoga'))!.values.when).toBe(`${day(3)}T18:00/${day(3)}T19:30`);
    expect(await named('Réunion du lundi')).toBeUndefined();
    const size = local.store.size;
    const { changes } = await json('GET', `/v1/spaces/${space}/changes`);
    expect(changes[0]).toMatchObject({ via: 'calendar' });
    await follow();
    await follow();
    expect(local.store.size).toBe(size);
    expect((await entries()).length).toBe(5);
    expect(((await (await start(true)).json()) as Json).error.code).toBe('sync_exists');
  });

  it('S3: moved here, it moves there; moved there, it moves here, undoable', async () => {
    const dentist = (await named('Dentiste'))!;
    await change([{ op: 'entry.update', entry: dentist.id, values: { when: `${day(4)}T11:00` } }]);
    await follow();
    expect(event('Dentiste')!.start).toBe(`${day(4)}T11:00`);
    local.touch({ id: event('Dentiste')!.id, start: `${day(6)}T08:00`, end: `${day(6)}T08:30` });
    await follow();
    expect((await named('Dentiste'))!.values.when).toBe(`${day(6)}T08:00/${day(6)}T08:30`);
    // Undone here, the calendar takes it back too.
    const { changes } = await json('GET', `/v1/spaces/${space}/changes`);
    expect((await req('POST', `/v1/spaces/${space}/changes/${changes[0].id}/undo`)).status).toBe(
      200,
    );
    await follow();
    expect(event('Dentiste')!.start).toBe(`${day(4)}T11:00`);
    // An event Google already shows as an entry is not shown twice.
    const seen = await json(
      'GET',
      `/v1/me/calendar/events?from=${day(1)}&to=${day(9)}&tz=Europe/Paris`,
    );
    const titles = seen.events.map((e: Json) => e.title);
    expect(titles).not.toContain('Dentiste');
    expect(titles).toContain('Réunion du lundi');
  });

  it('S4: removed on one side, it leaves the other without losing what was written here', async () => {
    local.touch({ id: event('Dentiste')!.id, cancelled: true });
    local.touch({ id: 'own1', cancelled: true });
    await follow();
    expect((await named('Dentiste'))!.values.when ?? null).toBeNull();
    expect(await named('Yoga')).toBeUndefined();
    const trip = (await named('Voyage'))!;
    const its = event('Voyage')!.id;
    await change([{ op: 'entry.delete', entry: trip.id }]);
    await follow();
    expect(local.store.get(its)!.cancelled).toBe(true);
    // A new date brings it back.
    const dentist = (await named('Dentiste'))!;
    await change([{ op: 'entry.update', entry: dentist.id, values: { when: `${day(9)}T09:00` } }]);
    await follow();
    expect(event('Dentiste')).toMatchObject({ start: `${day(9)}T09:00`, cancelled: false });
  });

  it('S5: a knock runs the sync only with the seal Trame gave; one person’s sync is theirs', async () => {
    const seal = (id: string) =>
      (calendar as { vault: { seal: (a: string, b: string) => string } }).vault.seal(
        id,
        'follow-hook',
      );
    local.touch({ id: event('Dentiste')!.id, title: 'Dentiste, contrôle' });
    await req('POST', '/v1/calendar/hook', undefined, '-', { 'x-local-hook': 'forged' });
    await new Promise((r) => setTimeout(r, 200));
    expect(await named('Dentiste, contrôle')).toBeUndefined();
    const knock = await req('POST', '/v1/calendar/hook', undefined, '-', {
      'x-local-hook': seal(sync),
    });
    expect(knock.status).toBe(204);
    await expect.poll(async () => Boolean(await named('Dentiste, contrôle'))).toBe(true);
    expect((await json('GET', '/v1/me/calendar/syncs', undefined, 'leo')).syncs).toEqual([]);
    expect((await req('DELETE', `/v1/me/calendar/syncs/${sync}`, undefined, 'leo')).status).toBe(
      404,
    );
  });

  it('S6: stopped, both sides keep what they have and nothing follows', async () => {
    forgetCalendarAccess();
    const count = (await entries()).length;
    expect((await req('DELETE', `/v1/me/calendar/syncs/${sync}`)).status).toBe(204);
    expect((await entries()).length).toBe(count);
    expect(event('Dentiste, contrôle')!.cancelled).toBe(false);
  });
});

describe.skipIf(!adminUrl)('what was followed before the common engine still is (spec 110)', () => {
  it('Y1: takes back each follow, what both sides agreed on, and where the last read left off', async () => {
    const test = await createTestDatabase(adminUrl!);
    const db = createDatabase(test.url);
    const before = mkdtempSync(join(tmpdir(), 'trame-calendar-'));
    try {
      cpSync(CALENDAR_MIGRATIONS.dir, before, {
        recursive: true,
        filter: (path) => !path.includes('0005_'),
      });
      const base = [
        PLATFORM_MIGRATIONS,
        ACCOUNTS_MIGRATIONS,
        SPACES_MIGRATIONS,
        STRUCTURE_MIGRATIONS,
      ];
      await runMigrations(db, [...base, { scope: 'calendar', dir: before }]);
      await signUp(
        db,
        {
          email: 'ada@example.com',
          password: PASSWORD,
          confirm: PASSWORD,
          terms: true,
          locale: 'fr',
        },
        { mailer: { send: async () => {} }, publicUrl: PUBLIC } as never,
      );
      const entry = '6f1f5b1e-1111-4111-8111-111111111111';
      const sync = await withSystem(db, async (c) => {
        const one = async (sql: string, values: unknown[] = []) =>
          (await c.query<{ id: string }>(`${sql} returning id`, values)).rows[0]!.id;
        const account = (await c.query<{ id: string }>('select id from accounts')).rows[0]!.id;
        const space = await one(
          "insert into spaces (name, kind, created_by) values ('Maison', 'shared', $1)",
          [account],
        );
        const type = await one(
          "insert into types (space_id, name, fields) values ($1, 'Moment', '[]')",
          [space],
        );
        const id = await one(
          `insert into calendar_syncs (account_id, space_id, type_id, field, imports, time_zone, cursor)
           values ($1, $2, $3, 'when', true, 'Europe/Paris', 'mark-7')`,
          [account, space, type],
        );
        await c.query(
          `insert into calendar_mirrors (sync_id, entry_id, event_id, entry_stamp, event_stamp, imported)
           values ($1, $2, 'ev1', '2027-01-12T09:00|Dentiste | contrôle', 'x', true)`,
          [id, entry],
        );
        return id;
      });
      await runMigrations(db, [...base, SYNC_MIGRATIONS, CALENDAR_MIGRATIONS]);
      const [follow, original] = await withSystem(db, async (c) => [
        (await c.query<Json>('select * from follows')).rows[0]!,
        (await c.query<Json>('select * from originals')).rows[0]!,
      ]);
      expect(follow).toMatchObject({
        id: sync,
        tool: 'calendar',
        sends: true,
        brings: true,
        cursor: 'mark-7',
        fields: { title: 'title', when: 'when' },
      });
      expect(original).toMatchObject({
        follow_id: sync,
        entry_id: entry,
        item: 'ev1',
        born: 'there',
        here: { when: '2027-01-12T09:00', title: 'Dentiste | contrôle' },
      });
    } finally {
      await db.end();
      await test.drop();
      rmSync(before, { recursive: true, force: true });
    }
  });
});
