import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, signUp, type Account } from '@trame/accounts';
import { listSpaces, SPACES_MIGRATIONS } from '@trame/spaces';
import { STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ENTRIES_MIGRATIONS, listEntries, submitChange } from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import { ROUTINES_MIGRATIONS, runDue, runRoutineNow, type RoutineDeps } from '@trame/routines';
import {
  callTool,
  describeTools,
  HOUSE,
  listTools,
  openHouse,
  TOOLS_MIGRATIONS,
  type Tools,
} from '@trame/tools';
import {
  giveIn,
  LIMITS,
  PLANS_MIGRATIONS,
  sellPlans,
  serviceMeter,
  servicesUsed,
} from '@trame/plans';
import { serve, SERVICES_MIGRATIONS, type ServicesDeps } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe.skipIf(!adminUrl)('the credit of Trame’s own services (spec 093)', () => {
  let test: TestDatabase;
  let db: Database;
  let ada: Account;
  let space = '';
  let list = '';
  let tool = '';
  let n = 0;
  let price: Json = { price: 50_000 };
  let end: Json = {};
  let asked: string[] = [];
  const mails: Json[] = [];
  const tools = { door: {}, vault: null, offered: [] } as unknown as Tools;
  const deps = { get db() { return db; }, tools, originals: {} } as unknown as ServicesDeps; // prettier-ignore
  const routineDeps = {
    mailer: { send: async (mail: Json) => void mails.push(mail) },
    publicUrl: 'https://t.test',
    serve: (work: never) => serve(deps, work),
  } as unknown as RoutineDeps;

  /** Opens it again, so that the actions are asked for again. */
  const open = () =>
    openHouse({
      actions: async () => [
        { name: 'look', title: 'Look', description: 'Looks.', schema: {}, reads: true, ...price },
        { name: 'find', title: 'Find', description: 'Free.', schema: {}, reads: true },
      ],
      call: async (_action, _input, key) => {
        asked.push(key);
        n += 1;
        return {
          text: JSON.stringify({ rows: [{ id: `r${n}`, title: `T${n}` }] }),
          failed: false,
          ...end,
        };
      },
      meter: serviceMeter(db, { margin: 2 }),
    });
  const call = (more: Json = {}) =>
    callTool(db, tools, ada, { tool, action: 'look', input: {}, ...more }, {
      via: 'console',
    } as never);
  const used = () => servicesUsed(db, ada.id);
  const bring = async (more: Json = {}) =>
    (
      (
        await submitChange(db, ada, space, {
          via: 'console',
          ops: [
            {
              op: 'routine.create',
              routine: {
                when: { kind: 'daily', hour: 8 },
                what: {
                  kind: 'bring',
                  name: 'Suivi',
                  tool,
                  action: 'look',
                  map: { title: 'title' },
                  type: list,
                  ...more,
                },
              },
            },
          ],
        } as never)
      ).effects[0] as Json
    ).id as string;

  beforeAll(async () => {
    // A small month, so that a few calls reach its end.
    LIMITS.free.creditMicro = 200_000;
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      ENTRIES_MIGRATIONS,
      FILES_MIGRATIONS,
      ROUTINES_MIGRATIONS,
      TOOLS_MIGRATIONS,
      PLANS_MIGRATIONS,
      SERVICES_MIGRATIONS,
    ]);
  }, 60_000);
  beforeEach(async () => {
    sellPlans(true);
    price = { price: 50_000 };
    end = {};
    asked = [];
    mails.length = 0;
    open();
    const password = 'un-mot-de-passe-long';
    ada = (
      await signUp(
        db,
        {
          email: `a${Math.random()}@example.com`,
          password,
          confirm: password,
          terms: true,
          locale: 'fr',
        },
        { mailer: { send: async () => {} }, publicUrl: 'https://t.test' } as never,
      )
    ).account;
    space = (await listSpaces(db, ada))[0]!.id;
    tool = (await listTools(db, ada)).find((t) => t.address === HOUSE)!.id;
    list = (
      (
        await submitChange(db, ada, space, {
          via: 'console',
          ops: [
            {
              op: 'type.create',
              type: { name: 'Fiches', fields: [{ key: 'title', label: 'Nom', kind: 'text' }] },
            },
          ],
        } as never)
      ).effects[0] as Json
    ).id;
  });
  afterAll(async () => {
    LIMITS.free.creditMicro = 500_000;
    openHouse(null);
    sellPlans(false);
    await db?.end?.();
    await test?.drop?.();
  });

  it('C6: every account has them, once, and keeps its rights when they change', async () => {
    await Promise.all([listTools(db, ada), listTools(db, ada)]);
    const mine = (await listTools(db, ada)).filter((t) => t.address === HOUSE);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ name: 'Trame', state: 'connected', preset: 'trame' });
    price = { price: 70_000 };
    open();
    const next = (await listTools(db, ada)).find((t) => t.address === HOUSE)!;
    expect(next.id).toBe(tool);
    expect(next.actions[0]).toMatchObject({ price: 70_000, right: 'yes' });
    openHouse(null);
    expect((await listTools(db, ada)).some((t) => t.address === HOUSE)).toBe(false);
  });

  it('C7: a call that works is counted, one that fails is not', async () => {
    expect(await call()).toMatchObject({ state: 'done' });
    expect(await used()).toMatchObject({ month: 200_000, used: 50_000, bought: 0 });
    end = { failed: true, text: 'page_not_found' };
    expect(await call()).toMatchObject({ state: 'failed', text: 'page_not_found' });
    expect((await used()).used).toBe(50_000);
    await call({ action: 'find' });
    expect((await used()).by).toEqual([
      { routine: null, name: null, service: 'look', runs: 1, price: 50_000 },
    ]);
  });

  it('C7: a price known only at the end is kept at its most, then settled with the margin', async () => {
    price = { upTo: 50_000 };
    open();
    await listTools(db, ada);
    end = { cost: 10_000 };
    await call();
    expect((await used()).used).toBe(20_000);
    end = { cost: 90_000 };
    await call();
    // Never more than what was said: 50 000 at most, with the margin.
    expect((await used()).used).toBe(120_000);
    const row = await withSystem(db, (c) =>
      c.query('select max(cost)::int as cost from service_uses where account_id = $1', [ada.id]),
    );
    expect(row.rows[0]).toEqual({ cost: 90_000 });
  });

  it('C7: ten calls at once never spend more than the credit', async () => {
    const all = await Promise.all(Array.from({ length: 10 }, () => call()));
    expect(all.filter((a) => a.state === 'done')).toHaveLength(4);
    expect(all.filter((a) => (a as Json).text === 'service_credit')).toHaveLength(6);
    expect(asked).toHaveLength(4);
    expect((await used()).used).toBe(200_000);
  });

  it('C8: the month first, then what was bought, which stays', async () => {
    await withSystem(db, (c) => giveIn(c, ada.id, { micro: 100_000 }));
    for (let i = 0; i < 4; i += 1) await call();
    expect(await used()).toMatchObject({ used: 200_000, bought: 100_000 });
    await call();
    expect(await used()).toMatchObject({ used: 200_000, bought: 50_000 });
    end = { failed: true };
    await call();
    expect(await used()).toMatchObject({ used: 200_000, bought: 50_000 });
    // A new month: what it gives is whole again, what was bought is still there.
    await withSystem(db, (c) =>
      c.query(
        `update service_uses set created_at = created_at - interval '40 days' where account_id = $1`,
        [ada.id],
      ),
    );
    expect(await used()).toMatchObject({ used: 0, bought: 50_000 });
  });

  it('C8: what a stopped server kept is given back', async () => {
    await withSystem(db, (c) => giveIn(c, ada.id, { micro: 50_000 }));
    for (let i = 0; i < 5; i += 1) await call();
    await withSystem(db, (c) =>
      c.query(
        `update service_uses set state = 'held', created_at = now() - interval '20 minutes'
         where call = (select call from service_uses where account_id = $1 and bought > 0)`,
        [ada.id],
      ),
    );
    expect(await call()).toMatchObject({ state: 'done' });
    expect((await used()).bought).toBe(0);
  });

  it('C9: without credit nothing leaves; it is told once, and it goes on by itself', async () => {
    for (let i = 0; i < 4; i += 1) await call();
    asked = [];
    const id = await bring();
    const run = () => runRoutineNow(db, routineDeps, ada, space, id);
    await run();
    await run();
    expect(asked).toHaveLength(0);
    expect(mails).toHaveLength(1);
    expect(mails[0]!.subject).toContain('En pause');
    expect(mails[0]!.text).toContain('settings?tab=plan');
    await withSystem(db, (c) => giveIn(c, ada.id, { micro: 100_000 }));
    await run();
    expect(asked).toHaveLength(1);
    expect(await listEntries(db, ada, space, { type: list })).toHaveLength(1);
    expect((await used()).by[0]).toMatchObject({ service: 'look', runs: 4 });
    expect((await used()).by).toContainEqual({
      routine: id,
      name: 'Suivi',
      service: 'look',
      runs: 1,
      price: 50_000,
    });
  });

  it('C10: a routine stops at its own limit, the others go on', async () => {
    const [low, free] = [await bring({ monthly: 0.07 }), await bring({ name: 'Autre' })];
    await runRoutineNow(db, routineDeps, ada, space, low);
    await runRoutineNow(db, routineDeps, ada, space, low);
    expect(asked).toHaveLength(1);
    expect(mails[0]!.text).toContain('limite');
    await runRoutineNow(db, routineDeps, ada, space, free);
    expect(asked).toHaveLength(2);
  });

  it('C10: works at its hour too, by the clock', async () => {
    const id = await bring();
    await withSystem(db, (c) =>
      c.query(`update routines set next_run_at = now() - interval '1 minute' where id = $1`, [id]),
    );
    await runDue(db, routineDeps, new Date());
    expect((await used()).by).toEqual([
      { routine: id, name: 'Suivi', service: 'look', runs: 1, price: 50_000 },
    ]);
  });

  it('nothing sold: nobody is stopped, and what it costs is still written', async () => {
    sellPlans(false);
    for (let i = 0; i < 6; i += 1) expect(await call()).toMatchObject({ state: 'done' });
    expect(await used()).toMatchObject({ month: null, used: 300_000 });
  });

  it('nobody sees what another used, and an AI reads the price', async () => {
    await call();
    const other = (
      await signUp(
        db,
        {
          email: `b${Math.random()}@example.com`,
          password: 'un-mot-de-passe-long',
          confirm: 'un-mot-de-passe-long',
          terms: true,
          locale: 'fr',
        },
        { mailer: { send: async () => {} }, publicUrl: 'https://t.test' } as never,
      )
    ).account;
    expect((await servicesUsed(db, other.id)).used).toBe(0);
    expect(await describeTools(db, ada, { tool: 'Trame' })).toContain('costs 0.05 €');
  });
});
