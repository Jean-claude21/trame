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
import { listFollows, lookAt, startFollow } from './follows.ts';
import { listSames, say } from './sames.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;

/** One line there, as an adapter reads it before the person's word. */
interface Line {
  id: string;
  title: string;
  amount: number;
  like: string;
  sort?: string;
  unclear?: true;
}

describe.skipIf(!adminUrl)('what each line is, and where it goes (spec 135)', () => {
  let test: TestDatabase;
  let db: Database;
  let deps: SyncDeps;
  let ada: Account;
  let leo: Account;
  let list = '';
  let lines: Line[] = [];
  let asked: { label: string; options: string[]; names: string[] }[] = [];
  let failures: unknown[] = [];
  const spaces = new Map<string, string>();
  const DETAILS: Detail[] = [
    { key: 'title', label: 'Libellé', kind: 'text' },
    { key: 'amount', label: 'Montant', kind: 'number' },
    { key: 'date', label: 'Date', kind: 'date' },
    {
      key: 'group',
      label: 'Rayon',
      kind: 'choice',
      settings: { options: ['Un', 'Deux'] },
      guessed: true,
    },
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
      const email = `${name}@example.com`;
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
      );
      const id = await withSystem(db, async (c) => {
        const account = (
          await c.query<{ id: string }>('select id from accounts where email = $1', [email])
        ).rows[0]!.id;
        const space = (
          await c.query<{ id: string }>(
            "insert into spaces (name, kind, created_by) values ('Maison', 'shared', $1) returning id",
            [account],
          )
        ).rows[0]!.id;
        await c.query("insert into members (space_id, account_id, role) values ($1, $2, 'owner')", [
          space,
          account,
        ]);
        spaces.set(account, space);
        return account;
      });
      made.push((await accountById(db, id))!);
    }
    [ada, leo] = made as [Account, Account];
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });
  const change = (ops: unknown[]) => submitChange(db, ada, spaces.get(ada.id)!, { ops });
  beforeEach(async () => {
    await withSystem(db, async (c) => {
      await c.query('delete from follows');
      await c.query('delete from sayings');
    });
    lines = [];
    asked = [];
    failures = [];
    list = randomUUID();
    await change([
      { op: 'app.create', app: { name: `L ${list.slice(0, 8)}` } },
      {
        op: 'type.create',
        id: list,
        appOp: 0,
        type: {
          name: `Liste ${list.slice(0, 8)}`,
          fields: [
            { key: 'title', label: 'Quoi', kind: 'text' },
            { key: 'cost', label: 'Combien', kind: 'number' },
            { key: 'when', label: 'Quand', kind: 'date' },
            { key: 'shelf', label: 'Coin', kind: 'choice', options: ['Manger', 'Bouger', 'Autre'] },
          ],
        },
        decision: { keepBoth: 'test' },
      },
    ]);
    deps = {
      db,
      vault: createVault(randomBytes(32).toString('base64')),
      publicUrl: 'https://t.test',
      onError: (error) => failures.push(error),
      guess: async (_who, ask) => {
        asked.push(ask);
        return Object.fromEntries(
          ask.names.map((n) => [
            n,
            /gare/i.test(n) ? 'Bouger' : /x/i.test(n) ? 'Nulle part' : 'Manger',
          ]),
        );
      },
      tools: [
        {
          id: 'purse',
          name: 'Bourse',
          access: async () => 'k',
          linkless: true,
          translation: {
            meets: {
              same: 'amount',
              near: { key: 'date', days: 4 },
              like: 'title',
              decides: ['amount', 'date'],
            },
            sorts: () => [
              { id: 'spent', name: 'Dépense', side: -1 },
              { id: 'between', name: 'Entre moi' },
              { id: 'received', name: 'Reçu', side: 1 },
            ],
            places: async () => [{ id: 'p', name: 'Compte' }],
            details: async () => DETAILS,
            changes: async (_access, ask) => ({
              cursor: '1',
              whole: false,
              items: lines.map(({ id, title, amount, like, sort = 'spent', unclear }): Item => {
                const said = ask.said?.get(like);
                const is = said?.sort ?? sort;
                return {
                  id,
                  values: { title: said?.name ?? title, amount, date: '2027-01-02' },
                  link: null,
                  gone: is !== 'spent',
                  like,
                  sort: is,
                  side: -1,
                  ...(said ? { said } : unclear ? { unclear } : {}),
                };
              }),
            }),
          },
        },
      ],
    };
  });
  const FIELDS = { title: 'title', amount: 'cost', date: 'when', group: 'shelf' };
  const start = (fields: Record<string, string> = FIELDS) =>
    startFollow(deps, ada, {
      space: spaces.get(ada.id)!,
      tool: 'purse',
      place: 'p',
      way: 'follow',
      type: list,
      fields,
    });
  const entries = () => listEntries(db, ada, spaces.get(ada.id)!, { type: list, limit: 100 });
  const says = async () =>
    (await entries()).map((e) => [e.values.title, e.values.shelf ?? null]).sort();
  const code = (id: string, amount: number): Line => ({
    id,
    title: 'To MB',
    amount,
    like: 'mb',
    unclear: true,
  });

  it('L3: nobody can read it: one question for all, then filed under the name given', async () => {
    lines = [code('1', 5), code('2', 7), { id: '3', title: 'Marché', amount: 9, like: 'm' }];
    const f = await start();
    expect(failures).toEqual([]);
    expect(f.toSay).toBe(1);
    expect(await says()).toEqual([['Marché', 'Manger']]);
    const waiting = await listSames(deps, ada);
    expect(waiting).toHaveLength(1);
    expect(waiting[0]).toMatchObject({ entries: [], what: { like: 'mb', count: 2 } });
    // Money that goes out is never « received ».
    expect(waiting[0]!.what!.sorts.map((s) => s.id)).toEqual(['spent', 'between']);
    expect(await listSames(deps, leo)).toEqual([]);
    await runFollow(deps, f.id);
    expect((await listFollows(deps, ada))[0]!.toSay).toBe(1);
    await say(deps, ada, 'purse', { like: 'mb', name: 'Cantine', sort: 'spent' });
    expect(await says()).toEqual([
      ['Cantine', 'Manger'],
      ['Cantine', 'Manger'],
      ['Marché', 'Manger'],
    ]);
    lines.push(code('4', 8));
    await runFollow(deps, f.id);
    expect(await entries()).toHaveLength(4);
    expect(await listSames(deps, ada)).toEqual([]);
  });

  it('L3: answered « between my accounts », it asks no more and files nothing', async () => {
    lines = [code('1', 5)];
    const f = await start();
    await say(deps, ada, 'purse', { like: 'mb', sort: 'between' });
    expect(await entries()).toEqual([]);
    expect(await listSames(deps, ada)).toEqual([]);
    await runFollow(deps, f.id);
    expect((await listFollows(deps, ada))[0]!.toSay).toBe(0);
  });

  it('L1 L4: said otherwise, the copies leave and come back; what was worked on stays', async () => {
    lines = [
      { id: '1', title: 'Livret', amount: 50, like: 'l' },
      { id: '2', title: 'Livret', amount: 60, like: 'l' },
    ];
    await start();
    const [mine] = (await entries()).filter((e) => e.values.cost === 60);
    await change([{ op: 'entry.update', entry: mine!.id, values: { title: 'Cadeau' } }]);
    await say(deps, ada, 'purse', { like: 'l', sort: 'between' });
    expect((await entries()).map((e) => e.values.title)).toEqual(['Cadeau']);
    await say(deps, ada, 'purse', { like: 'l' });
    expect((await says()).map((x) => x[0])).toEqual(['Cadeau', 'Livret']);
    await say(deps, ada, 'purse', { like: 'l', name: 'Épargne' });
    expect((await says()).map((x) => x[0])).toEqual(['Cadeau', 'Épargne']);
    expect(failures).toEqual([]);
  });

  it('L7 L8: the person’s own filing decides; the AI reads each new name once, and no amount', async () => {
    lines = [
      { id: '1', title: 'GARE 12', amount: 40, like: 'g' },
      { id: '2', title: 'Épicerie 7', amount: 3, like: 'e' },
      { id: '3', title: 'EPICERIE 9', amount: 4, like: 'e' },
      { id: '4', title: 'Xyz Corp', amount: 6, like: 'x' },
    ];
    const f = await start();
    expect(asked).toEqual([
      {
        label: 'Coin',
        options: ['Manger', 'Bouger', 'Autre'],
        names: ['GARE 12', 'Épicerie 7', 'Xyz Corp'],
      },
    ]);
    // An option the list does not have is no answer, and is not asked again.
    expect(await says()).toEqual([
      ['EPICERIE 9', 'Manger'],
      ['GARE 12', 'Bouger'],
      ['Xyz Corp', null],
      ['Épicerie 7', 'Manger'],
    ]);
    await runFollow(deps, f.id);
    expect(asked).toHaveLength(1);
    const shop = (await entries()).find((e) => e.values.cost === 3)!;
    await change([{ op: 'entry.update', entry: shop.id, values: { shelf: 'Autre' } }]);
    lines.push({ id: '5', title: 'Épicerie 11', amount: 8, like: 'e' });
    await runFollow(deps, f.id);
    expect((await entries()).find((e) => e.values.cost === 8)!.values.shelf).toBe('Autre');
    // What is already filed is never changed behind the person's back.
    expect((await entries()).find((e) => e.values.cost === 4)!.values.shelf).toBe('Manger');
    expect(asked).toHaveLength(1);
  });

  it('L9 L11: without the AI all enters; linked again, the same list receives the category', async () => {
    const ai = deps.guess!;
    deps.guess = async () => {
      throw new Error('down');
    };
    lines = [{ id: '1', title: 'Marché', amount: 9, like: 'm' }];
    const f = await start();
    expect(f.problem).toBeNull();
    expect(await says()).toEqual([['Marché', null]]);
    await start({ title: 'title', amount: 'cost', date: 'when' });
    deps.guess = ai;
    const again = await start();
    expect(again.id).toBe(f.id);
    expect(await says()).toEqual([['Marché', 'Manger']]);
  });

  it('L10: a new list comes with its categories', async () => {
    lines = [{ id: '1', title: 'Marché', amount: 9, like: 'm' }];
    deps.guess = async (_who, ask) => ({ Marché: ask.options[1]! });
    const f = await startFollow(deps, ada, {
      space: spaces.get(ada.id)!,
      tool: 'purse',
      place: 'p',
      way: 'follow',
      name: `Neuve ${list.slice(0, 8)}`,
    });
    const made = await listEntries(db, ada, spaces.get(ada.id)!, { type: f.typeId, limit: 10 });
    expect(Object.values(made[0]!.values)).toContain('Deux');
  });

  it('L12: an entry joined keeps the name the person gave it, whatever is said of the line', async () => {
    const id = randomUUID();
    await change([
      {
        op: 'entry.create',
        id,
        type: list,
        values: { title: 'Marché du samedi', cost: 9, when: '2027-01-01' },
      },
    ]);
    lines = [{ id: '1', title: 'MARCHE 12', amount: 9, like: 'm' }];
    await start();
    expect(await says()).toEqual([['Marché du samedi', 'Manger']]);
    await say(deps, ada, 'purse', { like: 'm', name: 'Halles' });
    expect(await says()).toEqual([['Marché du samedi', 'Manger']]);
  });

  it('L13: one person’s word is never another’s, and only what exists can be said', async () => {
    lines = [{ id: '1', title: 'Livret', amount: 50, like: 'l' }];
    await say(deps, ada, 'purse', { like: 'l', name: 'Épargne', sort: 'between' });
    const see = async (who: Account) => (await lookAt(deps, who, 'purse', 'p')).items;
    expect((await see(leo))[0]!.values.title).toBe('Livret');
    expect(await see(ada)).toEqual([]);
    await expect(say(deps, ada, 'purse', { like: 'l', sort: 'other' })).rejects.toMatchObject({
      code: 'invalid_sync',
    });
  });
});
