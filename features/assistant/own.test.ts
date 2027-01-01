import { PLANS_MIGRATIONS } from '@trame/plans';
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SKILLS_MIGRATIONS } from '@trame/skills';
import { UNDERSTANDING_MIGRATIONS } from '@trame/understanding';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  createVault,
  PLATFORM_MIGRATIONS,
  runMigrations,
  withAccount,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, signUp, type Account } from '@trame/accounts';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ENTRIES_MIGRATIONS } from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { TOOLS_MIGRATIONS } from '@trame/tools';
import { ACCESS_MIGRATIONS } from '@trame/access';
import { CONNECTOR_MIGRATIONS } from '@trame/connector';
import { ASSISTANT_MIGRATIONS } from './index.ts';
import type { AssistantDeps } from './application.ts';
import type { Brain } from './domain.ts';
import { seeFile } from './give.ts';
import { aiOf, chooseOwnAi, forgetOwnAi, listOwnModels, readOwnAi } from './own.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const KEY = 'sk-a-real-looking-key-WXYZ';
const picture = { bytes: new Uint8Array([1]), mime: 'image/png', name: 'a.png' };

describe.skipIf(!adminUrl)('a person’s own AI (spec 089)', () => {
  let test: TestDatabase;
  let db: Database;
  let ada: Account;
  let ben: Account;
  let deps: AssistantDeps;
  /** How the maker refuses, when it does. */
  let refuses: number | null = null;
  let listDown = false;
  const used: string[] = [];
  const errors: unknown[] = [];
  const brain = (who: string, cost: number): Brain => {
    const answer = async () => {
      if (refuses && who !== 'trame')
        throw Object.assign(new Error(`bad key ${KEY}`), { status: refuses });
      used.push(who);
      return { text: 'OK', calls: [], kept: [], cost };
    };
    return { think: answer, look: answer };
  };
  const mine = { maker: 'one', model: 'big', key: KEY, limit: 1 };
  const day = async (account: Account) =>
    withSystem(
      db,
      async (c) =>
        (
          await c.query<{ cost: string; own_cost: string }>(
            'select cost, own_cost from assistant_days where account_id = $1',
            [account.id],
          )
        ).rows[0],
    );

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      SKILLS_MIGRATIONS,
      FILES_MIGRATIONS,
      ENTRIES_MIGRATIONS,
      ROUTINES_MIGRATIONS,
      ACCESS_MIGRATIONS,
      TOOLS_MIGRATIONS,
      CONNECTOR_MIGRATIONS,
      UNDERSTANDING_MIGRATIONS,
      PLANS_MIGRATIONS,
      ASSISTANT_MIGRATIONS,
    ]);
    const join = async (email: string) =>
      (
        await signUp(
          db,
          {
            email,
            password: 'un-mot-de-passe-long',
            confirm: 'un-mot-de-passe-long',
            terms: true,
            locale: 'fr',
          },
          { mailer: { send: async () => {} }, publicUrl: 'https://t.test' } as never,
        )
      ).account;
    ada = await join('ada@example.com');
    ben = await join('ben@example.com');
    const model = (id: string) => ({ id, name: id, input: 1, output: 2 });
    deps = {
      db,
      brain: brain('trame', 10),
      own: {
        vault: createVault(randomBytes(32).toString('base64')),
        makers: [
          {
            id: 'one',
            name: 'One',
            keys: 'https://one.test/keys',
            models: [model('big'), model('small')],
            brain: (key, m) => brain(`one:${m.id}:${key}`, 300_000),
          },
          {
            id: 'many',
            name: 'Many',
            router: true,
            money: 'XOF',
            models: async () => {
              if (listDown) throw new Error('down');
              return [{ ...model('lab/big'), by: 'Lab' }];
            },
            brain: (key, m) => brain(`many:${m.id}:${m.input}:${key}`, 7_000_000),
          },
          {
            id: 'other',
            name: '',
            open: true,
            models: [],
            brain: (key, m, address) => brain(`${address}:${m.id}:${key}`, 500),
          },
        ],
      },
      voice: null,
      connector: {} as never,
      tools: {} as never,
      dailyLimit: 1_000,
      onError: (e) => errors.push(e),
    };
  }, 40_000);
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });
  beforeEach(async () => {
    refuses = null;
    listDown = false;
    used.length = 0;
    errors.length = 0;
    await withSystem(db, (c) => c.query('delete from own_ai'));
    await withSystem(db, (c) => c.query('delete from assistant_days'));
  });

  it('O1: without a key, Trame’s AI answers within its day', async () => {
    expect((await readOwnAi(deps, ada)).mine).toBeNull();
    await seeFile(deps, ada, picture);
    expect(used).toEqual(['trame']);
    expect(await day(ada)).toMatchObject({ cost: '10', own_cost: '0' });
  });

  it('O2, O3: tried before it is kept, sealed, and never given back', async () => {
    refuses = 401;
    await expect(chooseOwnAi(deps, ada, mine)).rejects.toMatchObject({ code: 'own_ai_refused' });
    expect((await readOwnAi(deps, ada)).mine).toBeNull();
    refuses = 500;
    await expect(chooseOwnAi(deps, ada, mine)).rejects.toMatchObject({ code: 'own_ai_failed' });
    // The maker's words quoted the key: they are not written down.
    expect(errors.map(String).join()).not.toContain(KEY);
    refuses = null;
    const told = await chooseOwnAi(deps, ada, mine);
    expect(told.mine).toMatchObject({ maker: 'one', model: 'big', ends: 'WXYZ', limit: 1 });
    expect(JSON.stringify(told)).not.toContain(KEY);
    const kept = await withSystem(db, (c) =>
      c.query(`select o::text as own, (select string_agg(j::text, '') from journal j) as journal
               from own_ai o`),
    );
    expect(JSON.stringify(kept.rows)).not.toContain(KEY);
    expect(kept.rows[0].journal).toContain('ai.own_chosen');
  });

  it('O4, O5: it answers in place of Trame’s, on its own count, up to the limit set', async () => {
    await chooseOwnAi(deps, ada, mine);
    used.length = 0;
    await seeFile(deps, ada, picture);
    await seeFile(deps, ada, picture);
    await seeFile(deps, ada, picture);
    expect(new Set(used)).toEqual(new Set([`one:big:${KEY}`]));
    expect(await day(ada)).toMatchObject({ cost: '0', own_cost: '1200000' });
    await expect(seeFile(deps, ada, picture)).rejects.toMatchObject({ code: 'own_ai_day_spent' });
    // A higher limit, without typing the key again.
    await chooseOwnAi(deps, ada, { maker: 'one', model: 'big', limit: 5 });
    await seeFile(deps, ada, picture);
    // Trame's day being spent does not stop it.
    await withSystem(db, (c) => c.query('update assistant_days set cost = 999999'));
    await seeFile(deps, ada, picture);
    expect(used).not.toContain('trame');
  });

  it('O6: what goes wrong is said and shown, and Trame’s AI never answers instead', async () => {
    await chooseOwnAi(deps, ada, mine);
    used.length = 0;
    for (const [status, code, broken] of [
      [402, 'own_ai_empty', 'own_ai_empty'],
      [404, 'own_ai_model', 'own_ai_model'],
      [401, 'own_ai_refused', 'own_ai_refused'],
      [429, 'own_ai_busy', 'own_ai_refused'],
    ] as const) {
      refuses = status;
      await expect(seeFile(deps, ada, picture)).rejects.toMatchObject({ code });
      expect((await readOwnAi(deps, ada)).mine?.broken).toBe(broken);
    }
    expect(used).toEqual([]);
    refuses = null;
    await seeFile(deps, ada, picture);
    expect((await readOwnAi(deps, ada)).mine?.broken).toBeNull();
  });

  it('O7: nobody reads or uses another’s', async () => {
    await chooseOwnAi(deps, ada, mine);
    used.length = 0;
    expect((await readOwnAi(deps, ben)).mine).toBeNull();
    await seeFile(deps, ben, picture);
    expect(used).toEqual(['trame']);
    const seen = await withAccount(db, ben.id, (c) => c.query('select * from own_ai'));
    expect(seen.rowCount).toBe(0);
    // Sealed for one person: moved to another, it does not open.
    await withSystem(db, (c) => c.query('update own_ai set account_id = $1', [ben.id]));
    await expect(aiOf(deps, ben.id)).rejects.toThrow();
  });

  it('O8: going back erases the key, and so does closing the account', async () => {
    await chooseOwnAi(deps, ada, mine);
    await forgetOwnAi(deps, ada);
    used.length = 0;
    await seeFile(deps, ada, picture);
    expect(used).toEqual(['trame']);
    await expect(
      chooseOwnAi(deps, ada, { maker: 'one', model: 'big', limit: 1 }),
    ).rejects.toMatchObject({ code: 'own_ai_key_needed' });
    const gone = await withSystem(
      db,
      async (c) =>
        (
          await c.query<{ rule: string }>(
            `select confdeltype as rule from pg_constraint
             where conrelid = 'own_ai'::regclass and contype = 'f'`,
          )
        ).rows,
    );
    expect(gone).toEqual([{ rule: 'c' }]);
  });

  it('R6, R10: a router is limited in its own money, and goes on when its list is down', async () => {
    await chooseOwnAi(deps, ada, mine);
    const many = { maker: 'many', model: 'lab/big', key: KEY, limit: 60 };
    await expect(chooseOwnAi(deps, ada, { ...many, limit: 1 })).rejects.toMatchObject({
      code: 'invalid_own_ai',
    });
    const told = await chooseOwnAi(deps, ada, many);
    // The dollars of the first one are not added to its francs.
    expect(told.mine).toMatchObject({ name: 'lab/big', limit: 60, spent: 7 });
    expect(told.makers.find((m) => m.id === 'many')).toMatchObject({
      kind: 'router',
      money: 'XOF',
    });
    listDown = true;
    used.length = 0;
    await seeFile(deps, ada, picture);
    expect(used).toEqual([`many:lab/big:1:${KEY}`]);
    await expect(listOwnModels(deps, 'many')).rejects.toMatchObject({ code: 'own_ai_list' });
  });

  it('R8, R9: any service, at a public address; its key never goes to another', async () => {
    const service = {
      name: 'Mine',
      address: 'https://ai.test/v1/chat/completions',
      input: 1,
      output: 2,
    };
    const other = { maker: 'other', model: 'some-model', key: KEY, limit: 1, service };
    for (const address of ['http://ai.test/v1', 'ai.test', 'https://me:secret@ai.test/v1'])
      await expect(
        chooseOwnAi(deps, ada, { ...other, service: { ...service, address } }),
      ).rejects.toMatchObject({ code: 'own_ai_address' });
    const told = await chooseOwnAi(deps, ada, other);
    expect(told.mine?.service).toEqual({ ...service, address: 'https://ai.test/v1' });
    used.length = 0;
    await seeFile(deps, ada, picture);
    expect(used).toEqual([`https://ai.test/v1:some-model:${KEY}`]);
    const again = { ...other, key: undefined };
    await chooseOwnAi(deps, ada, { ...again, limit: 3 });
    await expect(
      chooseOwnAi(deps, ada, { ...again, service: { ...service, address: 'https://b.test/v1' } }),
    ).rejects.toMatchObject({ code: 'own_ai_key_needed' });
    refuses = 404;
    await expect(chooseOwnAi(deps, ada, other)).rejects.toMatchObject({ code: 'own_ai_address' });
  });

  it('R11: a key kept before the routers still answers', async () => {
    await chooseOwnAi(deps, ada, mine);
    await withSystem(db, (c) => c.query('update own_ai set about = null'));
    used.length = 0;
    await seeFile(deps, ada, picture);
    expect(used).toEqual([`one:big:${KEY}`]);
    expect((await readOwnAi(deps, ada)).mine).toMatchObject({ name: 'big', service: null });
  });

  it('refuses a maker, a model or a limit that does not exist', async () => {
    for (const wrong of [{ maker: 'two' }, { model: 'huge' }, { limit: 0 }, { limit: 1000 }])
      await expect(chooseOwnAi(deps, ada, { ...mine, ...wrong })).rejects.toMatchObject({
        code: 'invalid_own_ai',
      });
    await expect(chooseOwnAi(deps, ada, { ...mine, key: 'é' })).rejects.toMatchObject({
      code: 'own_ai_refused',
    });
  });
});
