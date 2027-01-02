import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  createVault,
  PLATFORM_MIGRATIONS,
  runMigrations,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, accountById, signUp, type Account } from '@trame/accounts';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ENTRIES_MIGRATIONS, listEntries, submitChange } from '@trame/entries';
import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { runFollow, SYNC_MIGRATIONS, type Detail, type Item, type SyncDeps } from './index.ts';
import { fitPlace } from './fit.ts';
import { alike, meet } from './meet.ts';
import { listFollows, knownOf, originOf, placesOf, startFollow } from './follows.ts';
import { listSames, partOne, saySame } from './sames.ts';
import { beginSignIn, closeOne, endSignIn } from './signin.ts';
import { byKey } from './keys.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const HOW = {
  same: 'amount',
  near: { key: 'date', days: 4 },
  like: 'title',
  decides: ['amount', 'date'],
};

describe('two proofs of one thing (spec 130)', () => {
  const values = (title: string, amount: number, date: string) => ({ title, amount, date });
  const c = (entry: string, title: string, amount: number, date: string) => ({
    entry,
    values: values(title, amount, date),
  });
  it('knows a name through what a bank writes around it', () => {
    expect(alike('Carrefour', 'CARREFOUR CITY 7512 PARIS')).toBe(true);
    expect(alike('Épicerie du pont', 'EPICERIE PONT SARL')).toBe(true);
    expect(alike('Loyer', 'SNCF CONNECT')).toBe(false);
    expect(alike('12', '12')).toBe(false);
  });
  it('is sure of one alone with its name, asks for the rest, and says nothing of others', () => {
    const item = { values: values('CARREFOUR PARIS', 12.7, '2027-01-02') };
    const mine = c('a', 'Carrefour', 12.7, '2026-12-31');
    expect(meet(HOW, item, [mine, c('b', 'Loyer', 12.7, '2027-01-02')])).toEqual({ sure: mine });
    expect(meet(HOW, item, [c('b', 'Déjeuner', 12.7, '2027-01-02')])).toMatchObject({
      ask: [{ entry: 'b' }],
    });
    expect(meet(HOW, item, [c('b', 'Carrefour', 12.71, '2027-01-02')])).toBeNull();
    expect(meet(HOW, item, [c('b', 'Carrefour', 12.7, '2026-12-28')])).toBeNull();
    const two = [mine, c('d', 'Carrefour Market', 12.7, '2027-01-02')];
    expect(meet(HOW, item, two)).toHaveProperty('ask.length', 2);
    expect(meet(HOW, item, [mine, { ...mine, entry: 'e' }])).toEqual({ sure: mine });
  });
});

describe.skipIf(!adminUrl)('a source opened on its own page fills any list (spec 130)', () => {
  let test: TestDatabase;
  let db: Database;
  let deps: SyncDeps;
  let ada: Account;
  let leo: Account;
  const vault = createVault(randomBytes(32).toString('base64'));
  const spaceOf = (who: Account) =>
    withSystem(db, async (c) => {
      const { id } = (
        await c.query<{ id: string }>(
          "insert into spaces (name, kind, created_by) values ('Maison', 'shared', $1) returning id",
          [who.id],
        )
      ).rows[0]!;
      await c.query("insert into members (space_id, account_id, role) values ($1, $2, 'owner')", [
        id,
        who.id,
      ]);
      return id;
    });
  let space = '';
  let failures: unknown[] = [];
  let items: Item[] = [];
  let asked: { since?: string | null; asker?: object | undefined }[] = [];
  let fails: number | null = null;
  const DETAILS: Detail[] = [
    { key: 'title', label: 'Libellé', kind: 'text' },
    { key: 'date', label: 'Date', kind: 'date' },
    { key: 'amount', label: 'Montant', kind: 'money', settings: { currency: 'EUR' } },
  ];
  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      SYNC_MIGRATIONS,
      ENTRIES_MIGRATIONS,
      ROUTINES_MIGRATIONS,
    ]);
    const made: Account[] = [];
    for (const name of ['ada', 'leo']) {
      await signUp(
        db,
        {
          email: `${name}@example.com`,
          password: 'un-mot-de-passe-long',
          confirm: 'un-mot-de-passe-long',
          terms: true,
          locale: 'fr',
        },
        { mailer: { send: async () => {} }, publicUrl: 'https://t.test' } as never,
      );
      const id = await withSystem(
        db,
        async (c) =>
          (
            await c.query<{ id: string }>('select id from accounts where email = $1', [
              `${name}@example.com`,
            ])
          ).rows[0]!.id,
      );
      made.push((await accountById(db, id))!);
    }
    [ada, leo] = made as [Account, Account];
    space = await spaceOf(ada);
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });
  const moved = (id: string, title: string, amount: number, date: string): Item => ({
    id,
    values: { title, amount, date },
    link: null,
    gone: false,
  });
  let list = '';
  beforeEach(async () => {
    await withSystem(db, async (c) => {
      await c.query('delete from follows');
      await c.query('delete from follow_keys');
    });
    failures = [];
    items = [];
    asked = [];
    fails = null;
    list = randomUUID();
    await change([
      { op: 'app.create', app: { name: `Sorties ${list.slice(0, 8)}` } },
      {
        op: 'type.create',
        id: list,
        appOp: 0,
        type: {
          name: `Ce que je paie ${list.slice(0, 8)}`,
          fields: [
            { key: 'title', label: 'Quoi', kind: 'text' },
            { key: 'when', label: 'Quand', kind: 'date' },
            { key: 'cost', label: 'Combien', kind: 'money', currency: 'EUR' },
            { key: 'mood', label: 'Avec qui', kind: 'text' },
          ],
        },
        decision: { keepBoth: 'test' },
      },
    ]);
    deps = {
      db,
      vault,
      publicUrl: 'https://t.test',
      onError: (error) => failures.push(error),
      tools: [
        {
          id: 'purse',
          name: 'Bourse',
          dated: true,
          rests: true,
          access: byKey(db, vault, 'purse'),
          signIn: {
            back: '/v1/back',
            regions: async () => ['FR'],
            choices: async () => [{ id: 'one', name: 'Une' }],
            begin: async ({ choice, state, back }) =>
              `https://p.test/?c=${choice}&s=${state}&b=${back}`,
            finish: async (code, access) => {
              if (code === 'bad') throw new Error('no');
              return JSON.stringify([...(JSON.parse(access ?? '[]') as string[]), code]);
            },
            opened: (access) =>
              (JSON.parse(access) as string[]).map((id) => ({ id, name: id, until: '2027-06-30' })),
            close: async (access, id) => {
              const left = (JSON.parse(access) as string[]).filter((x) => x !== id);
              return left.length ? JSON.stringify(left) : null;
            },
          },
          translation: {
            meets: HOW,
            places: async () => [
              {
                id: 'p',
                name: 'Compte',
                figure: { value: 10, unit: 'EUR' },
                parts: [{ id: 'p:out', name: 'Compte, ce qui sort' }],
              },
            ],
            details: async () => DETAILS,
            changes: async (_access, ask) => {
              if (fails) throw Object.assign(new Error('no'), { status: fails });
              asked.push({ since: ask.since ?? null, asker: ask.asker });
              return { items, cursor: '2027-01-02', whole: false };
            },
          },
        },
      ],
    };
  });
  const change = (ops: unknown[]) => submitChange(db, ada, space, { ops });
  const note = async (title: string, cost: number, when: string, mood?: string) => {
    const id = randomUUID();
    await change([
      {
        op: 'entry.create',
        id,
        type: list,
        values: { title, cost, when, ...(mood ? { mood } : {}) },
      },
    ]);
    return id;
  };
  const entries = () => listEntries(db, ada, space, { type: list, limit: 100 });
  const open = async () => {
    const { address } = await beginSignIn(deps, ada, 'purse', { choice: 'one', space });
    const state = new URL(address).searchParams.get('s')!;
    return { state, end: await endSignIn(deps, ada, { state, code: 'k1' }) };
  };
  const FIELDS = { title: 'title', date: 'when', amount: 'cost' };
  const start = (more: object = {}) =>
    startFollow(deps, ada, {
      space,
      tool: 'purse',
      place: 'p:out',
      way: 'follow',
      type: list,
      fields: FIELDS,
      since: '2026-12-01',
      ...more,
    });
  const says = async () =>
    (await entries())
      .map((e) => [e.values.title, (e.values.cost as { amount: string }).amount, e.values.when])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0])));

  it('B1 B2: opened there, kept sealed for one person, closed; refused, late or another’s: nothing', async () => {
    const { state, end } = await open();
    expect(end).toEqual({ tool: 'purse', space, problem: null });
    const kept = await withSystem(db, (c) =>
      c.query<{ sealed: string }>('select sealed from follow_keys'),
    );
    expect(kept.rows).toHaveLength(1);
    expect(kept.rows[0]!.sealed).not.toContain('k1');
    expect(await placesOf(deps, ada, 'purse')).toHaveLength(1);
    await expect(placesOf(deps, leo, 'purse')).rejects.toMatchObject({ code: 'follow_closed' });
    expect((await endSignIn(deps, leo, { state, code: 'k2' })).problem).toBe('source_late');
    expect((await endSignIn(deps, ada, { state })).problem).toBe('source_declined');
    expect((await endSignIn(deps, ada, { state, code: 'bad' })).problem).toBe('source_refused');
    expect((await endSignIn(deps, ada, { state: 'x', code: 'k2' })).problem).toBe('source_late');
    const later = { ...deps, now: () => Date.now() + 3_600_000 };
    expect((await endSignIn(later, ada, { state, code: 'k2' })).problem).toBe('source_late');
    await closeOne(deps, ada, 'purse', 'k1');
    await expect(placesOf(deps, ada, 'purse')).rejects.toMatchObject({ code: 'follow_closed' });
  });

  it('B4 B11: proposes the fields by rule, asks the AI for the rest, and refuses another currency', async () => {
    await open();
    const fit = () => fitPlace(deps, ada, 'purse', { space, place: 'p:out', type: list });
    expect(await fit()).toMatchObject({ fields: FIELDS, missing: [] });
    await change([
      {
        op: 'type.update',
        type: list,
        values: {
          fields: [
            { key: 'title', label: 'Quoi', kind: 'text' },
            { key: 'when', label: 'Payé le', kind: 'date' },
            { key: 'due', label: 'Échéance', kind: 'date' },
            { key: 'cost', label: 'Combien', kind: 'money', currency: 'EUR' },
            { key: 'usd', label: 'Dollars', kind: 'money', currency: 'USD' },
            { key: 'who', label: 'Qui', kind: 'choice', options: ['A'], required: true },
          ],
        },
      },
    ]);
    expect(await fit()).toMatchObject({
      fields: { title: 'title', amount: 'cost' },
      missing: ['Qui'],
    });
    let told: string[] = [];
    deps.fit = async (_who, ask) => {
      told = ask.details.map((d) => d.key);
      return { date: 'when', amount: 'usd' };
    };
    expect((await fit()).fields).toEqual({ title: 'title', amount: 'cost', date: 'when' });
    expect(told).toEqual(['date']);
    await expect(start({ fields: { ...FIELDS, amount: 'usd' } })).rejects.toMatchObject({
      code: 'invalid_sync',
    });
  });

  it('B6 B8 B9: what was noted before is joined, its amount and day corrected, and the rest is new', async () => {
    await open();
    const mine = await note('Carrefour', 12.7, '2027-01-01', 'Paul');
    items = [
      moved('1', 'CARREFOUR CITY PARIS', 12.7, '2027-01-02'),
      moved('2', 'SNCF CONNECT', 40, '2027-01-02'),
    ];
    const f = await start();
    expect(failures).toEqual([]);
    expect(f).toMatchObject({ problem: null, placeName: 'Compte, ce qui sort', toSay: 0 });
    expect(asked[0]!.since).toBe('2026-12-01');
    expect(await says()).toEqual([
      ['Carrefour', '12.70', '2027-01-02'],
      ['SNCF CONNECT', '40.00', '2027-01-02'],
    ]);
    await runFollow(deps, f.id);
    expect(await entries()).toHaveLength(2);
    expect((await entries()).find((e) => e.id === mine)!.values.mood).toBe('Paul');
    // The person's own share stays theirs.
    await change([{ op: 'entry.update', entry: mine, values: { cost: 6.35 } }]);
    await runFollow(deps, f.id);
    expect((await says())[0]![1]).toBe('6.35');
    const [origin] = await originOf(deps, ada, mine);
    expect(origin).toMatchObject({ joined: true, name: 'Bourse' });
    const known = await knownOf(deps, ada, list);
    expect(known?.entries).toContain(mine);
    await partOne(deps, ada, f.id, mine);
    await runFollow(deps, f.id);
    expect((await says()).map((x) => x[0])).toEqual([
      'Carrefour',
      'CARREFOUR CITY PARIS',
      'SNCF CONNECT',
    ]);
    expect(await listSames(deps, ada)).toEqual([]);
  });

  it('B6: noted after the tool said it, the person’s entry stays and the copy leaves', async () => {
    await open();
    items = [moved('1', 'EPICERIE DU PONT', 12.7, '2027-01-02')];
    const f = await start();
    const mine = await note('Épicerie', 12.7, '2027-01-01', 'Léa');
    items = [];
    await runFollow(deps, f.id);
    expect((await entries()).map((e) => [e.id, e.values.mood])).toEqual([[mine, 'Léa']]);
    await runFollow(deps, f.id);
    expect(await entries()).toHaveLength(1);
    // Taken apart, what had gone to the trash comes back under its own name.
    await partOne(deps, ada, f.id, mine);
    expect((await says()).map((x) => x[0])).toEqual(['Épicerie', 'EPICERIE DU PONT']);
    // And the day the person had written is theirs again.
    expect((await entries()).find((e) => e.id === mine)!.values.when).toBe('2027-01-01');
  });

  it('B7: in doubt it asks, once, and applies the answer on both sides', async () => {
    await open();
    const lunch = await note('Déjeuner', 12.7, '2027-01-02');
    await note('Cadeau', 30, '2027-01-02');
    items = [
      moved('1', 'EPICERIE DU PONT', 12.7, '2027-01-02'),
      moved('2', 'FNAC', 30, '2027-01-02'),
    ];
    const f = await start();
    expect(f.toSay).toBe(2);
    expect(await entries()).toHaveLength(2);
    const sames = await listSames(deps, ada);
    expect(sames.map((s) => [s.item, s.entries[0]!.title])).toEqual([
      ['1', 'Déjeuner'],
      ['2', 'Cadeau'],
    ]);
    expect(await listSames(deps, leo)).toEqual([]);
    await expect(saySame(deps, leo, f.id, { item: '1', answer: 'new' })).rejects.toMatchObject({
      code: 'sync_not_found',
    });
    await expect(
      saySame(deps, ada, f.id, { item: '1', answer: randomUUID() }),
    ).rejects.toMatchObject({ code: 'sync_settled' });
    items = [];
    await saySame(deps, ada, f.id, { item: '1', answer: lunch });
    await saySame(deps, ada, f.id, { item: '2', answer: 'new' });
    expect((await says()).map((x) => x[0])).toEqual(['Cadeau', 'Déjeuner', 'FNAC']);
    await runFollow(deps, f.id);
    await runFollow(deps, f.id);
    expect((await listFollows(deps, ada))[0]!.toSay).toBe(0);
    expect(await entries()).toHaveLength(3);
  });

  it('B10: too many reads is not a fault; an agreement that ended says so', async () => {
    await open();
    const f = await start();
    fails = 429;
    await runFollow(deps, f.id, { address: '192.0.2.1' });
    expect((await listFollows(deps, ada))[0]!.problem).toBeNull();
    fails = 401;
    await runFollow(deps, f.id);
    expect((await listFollows(deps, ada))[0]!.problem).toBe('follow_closed');
  });
});
