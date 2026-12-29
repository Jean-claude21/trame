import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  createLogger,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, accountsRoutes, type OutgoingMail } from '@trame/accounts';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { PLANS_MIGRATIONS, sellPlans } from '@trame/plans';
import { STRUCTURE_MIGRATIONS, structureRoutes } from '@trame/structure';
import {
  ROUTINES_MIGRATIONS,
  routinesRoutes,
  runDue,
  startRoutineClock,
  takeChatMessages,
  tidiedAt,
} from '@trame/routines';
import { ENTRIES_MIGRATIONS, entriesRoutes } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe.skipIf(!adminUrl)('routines through the single pipe (spec 014)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const outbox: OutgoingMail[] = [];
  const deps = {
    mailer: { send: async (m: OutgoingMail) => void outbox.push(m) },
    publicUrl: PUBLIC,
  };
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  let space = '';
  let projectType = '';
  let skill = '';

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      ENTRIES_MIGRATIONS,
      ROUTINES_MIGRATIONS,
      PLANS_MIGRATIONS,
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
    app.route('/', structureRoutes({ db }));
    app.route('/', entriesRoutes({ db }));
    app.route('/', routinesRoutes({ db, deps }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    for (const [name, locale] of [
      ['ada', 'fr'],
      ['pia', 'en'],
      ['leo', 'fr'],
    ] as const) {
      const r = await call('POST', '/auth/sign-up', {
        email: `${name}@example.com`,
        password: PASSWORD,
        confirm: PASSWORD,
        terms: true,
        locale,
      });
      cookies[name] =
        `trame_session=${/trame_session=([^;]+)/.exec(r.headers.get('set-cookie')!)![1]}`;
      ids[name] = ((await r.json()) as Json).id;
    }
    space = await withSystem(db, async (c) => {
      const id = (
        await c.query(
          "insert into spaces (name, kind, created_by) values ('Maison', 'shared', $1) returning id",
          [ids.ada],
        )
      ).rows[0].id;
      await c.query(
        "insert into members (space_id, account_id, role) values ($1, $2, 'owner'), ($1, $3, 'propose'), ($1, $4, 'read')",
        [id, ids.ada, ids.pia, ids.leo],
      );
      return id as string;
    });
    const made = await json(
      await change({
        ops: [
          { op: 'app.create', app: { name: 'Projets' } },
          {
            op: 'type.create',
            appOp: 0,
            type: {
              name: 'Projet',
              fields: [
                { key: 'title', label: 'Titre', kind: 'text' },
                { key: 'due', label: 'Échéance', kind: 'date' },
              ],
            },
          },
          {
            op: 'entry.create',
            type: null,
            typeOp: 1,
            values: { title: 'Toiture', due: '2027-01-19' },
          },
          {
            op: 'entry.create',
            type: null,
            typeOp: 1,
            values: { title: 'Peinture', due: '2026-12-22' },
          },
          { op: 'entry.create', type: null, values: { text: 'appeler le plombier' } },
        ],
      }),
    );
    if (!made.effects) throw new Error(JSON.stringify(made));
    projectType = made.effects[1].id;
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  function call(method: string, path: string, body?: unknown, who?: string) {
    return app.request(path, {
      method,
      headers: {
        'content-type': 'application/json',
        origin: PUBLIC,
        cookie: who ? cookies[who]! : '',
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }
  const change = (body: unknown, who = 'ada') =>
    call('POST', `/v1/spaces/${space}/changes`, body, who);
  const json = async (r: Response) => (await r.json()) as Json;
  const routines = async (who = 'ada') =>
    (await json(await call('GET', `/v1/spaces/${space}/routines`, undefined, who)))
      .routines as Json[];

  it('C1 C2: a routine is a Change: proposed, accepted, undone; its wake-up is computed', async () => {
    const daily = {
      when: { kind: 'daily', hour: 7 },
      what: { kind: 'remind', text: 'Arroser les tomates' },
      where: 'email',
      timeZone: 'Europe/Paris',
    };
    // Read access cannot even propose.
    expect((await change({ ops: [{ op: 'routine.create', routine: daily }] }, 'leo')).status).toBe(
      403,
    );
    // An hour is a whole number; the minute says the rest (spec 025).
    const half = await change({
      ops: [{ op: 'routine.create', routine: { ...daily, when: { kind: 'daily', hour: 7.5 } } }],
    });
    expect(half.status).toBe(400);
    const sixty = await change({
      ops: [
        {
          op: 'routine.create',
          routine: { ...daily, when: { kind: 'daily', hour: 7, minute: 60 } },
        },
      ],
    });
    expect(sixty.status).toBe(400);

    const created = await json(await change({ ops: [{ op: 'routine.create', routine: daily }] }));
    expect(created.state).toBe('applied');
    const [mine] = await routines();
    expect(mine).toMatchObject({ accountId: ids.ada, where: 'email', paused: false });
    expect(new Date(mine!.nextRunAt).getUTCMinutes()).toBe(0);

    // A skill of the space (spec 024): Pia's routine will point to it.
    const skilled = await json(
      await change({
        ops: [
          {
            op: 'skill.create',
            skill: {
              name: 'Point de la semaine',
              description: 'Ce qui arrive, ce qui attend.',
              body: '1. Les dates des 7 prochains jours',
            },
          },
        ],
      }),
    );
    skill = skilled.effects[0].id;
    // A skill is followed by an assistant: never sent as an e-mail.
    const mailed = await change({
      ops: [
        {
          op: 'routine.create',
          routine: {
            when: { kind: 'daily', hour: 8 },
            what: { kind: 'skill', skill },
            where: 'email',
          },
        },
      ],
    });
    expect(mailed.status).toBe(400);
    expect((await json(mailed)).error.code).toBe('skill_needs_assistant');

    // Pia proposes a skill routine for herself; once Ada accepts, it speaks to Pia.
    const proposed = await json(
      await change(
        {
          ops: [
            {
              op: 'routine.create',
              routine: {
                when: { kind: 'weekly', day: 6, hour: 20 },
                what: { kind: 'skill', skill },
                where: 'chat',
                timeZone: 'Europe/Paris',
              },
            },
          ],
        },
        'pia',
      ),
    );
    expect(proposed.state).toBe('proposed');
    expect(await routines()).toHaveLength(1);
    await call('POST', `/v1/spaces/${space}/changes/${proposed.id}/accept`, {}, 'ada');
    const pias = (await routines()).find((r) => r.what.kind === 'skill')!;
    expect(pias.accountId).toBe(ids.pia);

    // Pause: no wake-up; undo the pause: it comes back.
    const paused = await json(
      await change({
        ops: [{ op: 'routine.update', routine: mine!.id, values: { paused: true } }],
      }),
    );
    expect((await routines()).find((r) => r.id === mine!.id)!.nextRunAt).toBeNull();
    expect(
      (await call('POST', `/v1/spaces/${space}/changes/${paused.id}/undo`, {}, 'ada')).status,
    ).toBe(200);
    expect((await routines()).find((r) => r.id === mine!.id)!.nextRunAt).not.toBeNull();

    // A pause keeps the time zone; a new text keeps the pause.
    const far = await json(
      await change({
        ops: [
          {
            op: 'routine.create',
            routine: {
              ...daily,
              timeZone: 'Pacific/Kiritimati',
              what: { kind: 'remind', text: 'a' },
            },
          },
        ],
      }),
    );
    const farId = far.effects[0].id as string;
    await change({ ops: [{ op: 'routine.update', routine: farId, values: { paused: true } }] });
    await change({
      ops: [
        { op: 'routine.update', routine: farId, values: { what: { kind: 'remind', text: 'b' } } },
      ],
    });
    expect((await routines()).find((r) => r.id === farId)).toMatchObject({
      timeZone: 'Pacific/Kiritimati',
      paused: true,
      what: { text: 'b' },
    });
    await change({ ops: [{ op: 'routine.delete', routine: farId }] });

    // Removal is undone with the same id.
    const removed = await json(await change({ ops: [{ op: 'routine.delete', routine: pias.id }] }));
    expect(await routines()).toHaveLength(1);
    await call('POST', `/v1/spaces/${space}/changes/${removed.id}/undo`, {}, 'ada');
    expect((await routines()).map((r) => r.id)).toContain(pias.id);

    // Undoing a creation removes the routine.
    const extra = await json(
      await change({
        ops: [
          {
            op: 'routine.create',
            routine: { ...daily, what: { kind: 'remind', text: 'essai' } },
          },
        ],
      }),
    );
    expect(await routines()).toHaveLength(3);
    await call('POST', `/v1/spaces/${space}/changes/${extra.id}/undo`, {}, 'ada');
    expect(await routines()).toHaveLength(2);
  });

  it('C3 C4 C5: due routines are sent by e-mail or in the chat, then wake again', async () => {
    // A deadline routine: Projet.due, 30 days ahead and on the day, at 09:00.
    await change({
      ops: [
        {
          op: 'routine.create',
          routine: {
            when: { kind: 'deadline', type: projectType, field: 'due', days: [30, 0], hour: 9 },
            what: { kind: 'remind', text: 'Échéances des projets' },
            where: 'email',
            timeZone: 'Europe/Paris',
          },
        },
      ],
    });
    // A deadline on a text field is refused.
    expect(
      (
        await change({
          ops: [
            {
              op: 'routine.create',
              routine: {
                when: { kind: 'deadline', type: projectType, field: 'title', days: [1], hour: 9 },
                what: { kind: 'remind', text: 'x' },
                where: 'email',
              },
            },
          ],
        })
      ).status,
    ).toBe(400);

    // Nothing is due an hour before the earliest wake-up.
    const first = Math.min(...(await routines()).map((r) => new Date(r.nextRunAt).getTime()));
    const before = new Date(first - 3600000);
    expect(await runDue(db, deps, before)).toBe(0);

    // 20 Dec 2026 at 10:00 Paris: everything set for that day is due.
    await withSystem(db, (c) =>
      c.query("update routines set next_run_at = '2026-12-20T06:00:00Z'"),
    );
    outbox.length = 0;
    const now = new Date('2026-12-20T09:00:00Z');
    expect(await runDue(db, deps, now)).toBe(3);

    const toAda = outbox.filter((m) => m.to === 'ada@example.com');
    expect(toAda.map((m) => m.subject).sort()).toEqual(['Trame : rappel', 'Trame : échéances']);
    expect(toAda.find((m) => m.subject === 'Trame : rappel')!.text).toContain(
      'Arroser les tomates',
    );
    const deadline = toAda.find((m) => m.subject === 'Trame : échéances')!;
    expect(deadline.text).toContain('Toiture: Échéance 2027-01-19 (dans 30 jours)');
    expect(deadline.text).not.toContain('Peinture');
    expect(deadline.html).toContain(`${PUBLIC}/s/${space}`);

    // Pia's skill routine went to her chat, in English: her assistant reads the skill. Shown once.
    const chat = await takeChatMessages(db, ids.pia!);
    expect(chat).toHaveLength(1);
    expect(chat[0]!.text).toContain(`Time for the skill “Point de la semaine” (skill ${skill})`);
    expect(await takeChatMessages(db, ids.pia!)).toHaveLength(0);

    // Each one wakes again later, on the hour.
    for (const r of await routines()) {
      expect(new Date(r.nextRunAt).getTime()).toBeGreaterThan(now.getTime());
      expect(new Date(r.nextRunAt).getUTCMinutes()).toBe(0);
      expect(r.lastState).toBe('sent');
    }
    expect(await runDue(db, deps, now)).toBe(0);

    // No deadline that day: nothing is sent, and it says so.
    outbox.length = 0;
    await withSystem(db, (c) =>
      c.query(
        "update routines set next_run_at = case when schedule->>'kind' = 'deadline' then '2026-12-21T08:00:00Z'::timestamptz else '2030-01-01T00:00:00Z' end",
      ),
    );
    expect(await runDue(db, deps, new Date('2026-12-21T08:00:00Z'))).toBe(1);
    expect(outbox).toHaveLength(0);
    expect((await routines()).find((r) => r.when.kind === 'deadline')!.lastState).toBe('nothing');
  });

  it('C6 C7: the clock knows its next wake-up; a failure is shown and can be retried', async () => {
    const clock = await startRoutineClock(db, deps, {
      now: () => new Date('2026-12-21T10:30:00Z'),
    });
    const earliest = clock.next();
    expect(earliest).not.toBeNull();
    // A new routine, earlier than all others, is known without asking the database.
    await change({
      ops: [
        {
          op: 'routine.create',
          routine: {
            when: { kind: 'daily', hour: 0 },
            what: { kind: 'remind', text: 'minuit' },
            where: 'email',
            timeZone: 'Pacific/Kiritimati',
          },
        },
      ],
    });
    expect(clock.next()!.getTime()).toBeLessThanOrEqual(earliest!.getTime());
    clock.stop();

    // Pia leaves the space: her skill routine fails and says why.
    await withSystem(db, (c) =>
      c.query('delete from members where space_id = $1 and account_id = $2', [space, ids.pia]),
    );
    const brief = (await routines()).find((r) => r.what.kind === 'skill')!;
    const ran = await json(
      await call('POST', `/v1/spaces/${space}/routines/${brief.id}/run`, {}, 'ada'),
    );
    expect(ran).toEqual({ state: 'failed', detail: 'not_a_member' });
    expect((await routines()).find((r) => r.id === brief.id)!.lastDetail).toBe('not_a_member');
    // Leo (read) sees the routines but cannot run one.
    expect(await routines('leo')).toHaveLength(4);
    expect(
      (await call('POST', `/v1/spaces/${space}/routines/${brief.id}/run`, {}, 'leo')).status,
    ).toBe(403);
  });

  it('062: the notes are filed at their hour, once a space, silent unless a way is given', async () => {
    const tidy = (values = {}) => ({
      ops: [
        {
          op: 'routine.create',
          routine: { when: { kind: 'daily', hour: 21 }, what: { kind: 'tidy' }, ...values },
        },
      ],
    });
    const made = await json(await change(tidy()));
    const id = made.effects[0].id as string;
    const mine = async () => (await routines()).find((r) => r.id === id)!;
    expect(await mine()).toMatchObject({ where: 'space', lastRunAt: null });
    expect((await json(await change(tidy()))).error.code).toBe('routine_exists');
    const next = await tidiedAt(db, space);
    expect(next!.at.toISOString()).toBe(new Date((await mine()).nextRunAt).toISOString());

    const asked: Json[] = [];
    let said: { text: string; talk: string } | null = { text: 'Trois notes rangées.', talk: 't' };
    const working = { ...deps, tidy: async (ask: Json) => (asked.push(ask), said) };
    const day = async (n: number) => {
      const at = new Date(Date.UTC(2031, 0, n, 21));
      await withSystem(db, (c) =>
        c.query('update routines set next_run_at = $2 where id = $1', [id, at]),
      );
      const before = outbox.length;
      await runDue(db, working, at);
      return outbox.length - before;
    };
    const quiet = outbox.length;
    await day(1);
    expect((await mine()).lastState).toBe('sent');
    expect(outbox.slice(quiet).some((mail) => mail.text.includes('notes rangées'))).toBe(false);
    expect(asked[0]).toMatchObject({ spaceId: space, since: null });
    // The next time, it knows what was already looked at; asked for a word, it gives it.
    await change({ ops: [{ op: 'routine.update', routine: id, values: { where: 'email' } }] });
    await day(2);
    expect(asked[1]!.since).not.toBeNull();
    expect(outbox.some((mail) => mail.text.includes('Trois notes rangées.'))).toBe(true);
    said = null;
    await day(3);
    expect((await mine()).lastState).toBe('nothing');
  });

  it('064: the free plan holds three apps and no filing by Trame; Plus opens both', async () => {
    const app = (name: string) => change({ ops: [{ op: 'app.create', app: { name } }] });
    const { rows } = await withSystem(db, (c) =>
      c.query<{ n: string }>('select count(*) as n from apps where space_id = $1', [space]),
    );
    sellPlans(true);
    try {
      for (let n = Number(rows[0]!.n); n < 3; n++) expect((await app(`App ${n}`)).status).toBe(201);
      const refused = await json(await app('De trop'));
      expect(refused.error).toMatchObject({ code: 'plan_apps', details: { max: 3 } });
      // What was filed until now stops, and says why.
      const tidy = (await routines()).find((r) => r.what.kind === 'tidy')!;
      const at = new Date(Date.UTC(2031, 0, 9, 21));
      await withSystem(db, (c) =>
        c.query('update routines set next_run_at = $2 where id = $1', [tidy.id, at]),
      );
      await runDue(db, { ...deps, tidy: async () => ({ text: 'non', talk: 't' }) }, at);
      expect((await routines()).find((r) => r.id === tidy.id)).toMatchObject({
        lastState: 'failed',
        lastDetail: 'plan_plus',
      });
      await withSystem(db, (c) =>
        c.query(
          `insert into plans (account_id, paid_until)
           select created_by, now() + interval '1 day' from spaces where id = $1`,
          [space],
        ),
      );
      expect((await app('Quatrième')).status).toBe(201);
    } finally {
      sellPlans(false);
    }
  });
});
