import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mapFindings } from '@trame/contracts';
import { UNDERSTANDING_MIGRATIONS } from '@trame/understanding';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import { createDatabase, PLATFORM_MIGRATIONS, runMigrations, type Database } from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, signUp, type Account } from '@trame/accounts';
import { listSpaces, SPACES_MIGRATIONS } from '@trame/spaces';
import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { readStructure, STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ENTRIES_MIGRATIONS, gapsOf, listEntries, submitChange, undoChange } from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import { localFiles } from '@trame/adapter-local-files';
import { DEVICES_MIGRATIONS } from '@trame/devices';
import { ACCESS_MIGRATIONS } from '@trame/access';
import { CONNECTOR_MIGRATIONS } from './index.ts';
import { callTool } from './tools.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;

describe.skipIf(!adminUrl)('what a write changes elsewhere (spec 070)', () => {
  let test: TestDatabase;
  let db: Database;
  let dir: string;
  let ada: Account;
  let space = '';

  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r = await callTool(
      { db, originals: { kind: 'local', local: localFiles(dir) }, publicUrl: 'https://t.test' },
      { id: ada.id, email: ada.email, client: 'Claude', access: 'edit' },
      name,
      { space, ...args },
    );
    return { text: r.content.map((c) => c.text).join('\n'), error: Boolean(r.isError) };
  };
  const changeOf = (text: string) => /change ([0-9a-f-]{36})/.exec(text)![1]!;
  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      FILES_MIGRATIONS,
      ENTRIES_MIGRATIONS,
      ROUTINES_MIGRATIONS,
      ACCESS_MIGRATIONS,
      DEVICES_MIGRATIONS,
      CONNECTOR_MIGRATIONS,
      UNDERSTANDING_MIGRATIONS,
    ]);
    dir = await mkdtemp(join(tmpdir(), 'trame-impact-'));
    const joined = await signUp(
      db,
      {
        email: 'ada@example.com',
        password: 'un-mot-de-passe-long',
        confirm: 'un-mot-de-passe-long',
        terms: true,
        locale: 'fr',
      },
      { mailer: { send: async () => {} }, publicUrl: 'https://t.test' } as never,
    );
    ada = joined.account;
    // Every space starts with its collection for quick notes.
    const mine = (await listSpaces(db, ada))[0]!;
    space = mine.id;
  }, 40_000);
  afterAll(async () => {
    await db?.end();
    await test?.drop();
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  // The place where amounts live, what moves, and a limit per kind and month.
  const account = [
    { key: 'title', label: 'Nom', kind: 'text' },
    { key: 'start', label: 'Départ', kind: 'money', currency: 'EUR' },
  ];
  const link = { key: 'from', label: 'Compte', kind: 'link' };
  const total = {
    key: 'spent',
    label: 'Sorties',
    kind: 'rollup',
    from: { type: 'Mouvements', link: 'from' },
    op: 'sum',
    of: 'amount',
  };
  const left = { key: 'left', label: 'Solde', kind: 'formula', expr: 'start - spent' };
  const moves = [
    { key: 'title', label: 'Libellé', kind: 'text' },
    { key: 'amount', label: 'Montant', kind: 'money', currency: 'EUR' },
    { key: 'day', label: 'Jour', kind: 'date' },
    { key: 'kind', label: 'Genre', kind: 'link', target: 'Genres' },
  ];
  const names = (extra: object[]) => [
    {
      op: 'type.create',
      type: { name: 'Genres', fields: [{ key: 'title', label: 'Nom', kind: 'text' }] },
    },
    { op: 'type.create', type: { name: 'Comptes', fields: [...account, ...extra] } },
    {
      op: 'type.create',
      type: { name: 'Mouvements', fields: [...moves, { ...link, target: 'Comptes' }] },
    },
  ];
  const limits = {
    op: 'type.create',
    type: {
      name: 'Plafonds',
      fields: [
        { key: 'title', label: 'Nom', kind: 'text' },
        { key: 'kind', label: 'Genre', kind: 'link', target: 'Genres' },
        { key: 'month', label: 'Mois', kind: 'date' },
        { key: 'most', label: 'Plafond', kind: 'money', currency: 'EUR' },
        {
          key: 'used',
          label: 'Utilisé',
          kind: 'rollup',
          from: {
            type: 'Mouvements',
            link: 'kind',
            via: 'kind',
            during: { field: 'day', by: 'month', span: 'month' },
          },
          op: 'sum',
          of: 'amount',
        },
        { key: 'rest', label: 'Reste', kind: 'formula', expr: 'most - used' },
      ],
    },
  };
  const ids: Record<string, string> = {};
  const write = async (ops: unknown[]) =>
    submitChange(db, ada, space, { via: 'console', said: '', ops } as never);
  const make = async (type: string, values: object) => {
    const change = await write([{ op: 'entry.create', type: ids[type], values }]);
    return { change, id: (change.effects[0] as { id: string }).id };
  };
  const told = (change: {
    impact?: { title: string; field: string; before: unknown; after: unknown }[];
  }) =>
    (change.impact ?? []).map((i) => [
      i.title,
      i.field,
      (i.before as { amount?: string } | null)?.amount ?? i.before,
      (i.after as { amount?: string } | null)?.amount ?? i.after,
    ]);

  it('I8: amounts that point somewhere without a total are given back, once', async () => {
    const asked = await call('shape', { ops: names([]) });
    expect(asked.error).toBe(true);
    expect(asked.text).toContain('nothing adds it up');
    expect((await call('shape', { ops: names([]), untotalled: true })).text).toMatch(/^Proposed/);
    const whole = await call('shape', { ops: [...names([total, left]), limits] });
    expect(whole.text).toMatch(/^Proposed/);
    await call('decide', { change: changeOf(whole.text), answer: 'accept' });
    for (const t of (await readStructure(db, ada, space)).types) ids[t.name] = t.id;
    expect(ids).toHaveProperty('Plafonds');
  });

  it('I1, I2, I3: written, changed, moved away, deleted and undone, the balance is said', async () => {
    const quiet = await make('Comptes', { title: 'Courant', start: '100.00' });
    expect(quiet.change.impact).toEqual([]);
    const other = await make('Comptes', { title: 'Épargne', start: '50.00' });
    const spent = await make('Mouvements', { title: 'Pain', amount: '12.00', from: quiet.id });
    // The balance alone: the sum it uses says nothing more.
    expect(told(spent.change)).toEqual([['Courant', 'left', '100.00', '88.00']]);
    const turned = await write([
      { op: 'entry.update', entry: spent.id, values: { from: other.id } },
    ]);
    expect(told(turned).sort()).toEqual([
      ['Courant', 'left', '88.00', '100.00'],
      ['Épargne', 'left', '50.00', '38.00'],
    ]);
    const gone = await write([{ op: 'entry.delete', entry: spent.id }]);
    expect(told(gone)).toEqual([['Épargne', 'left', '38.00', '50.00']]);
    expect(told(await undoChange(db, ada, space, gone.id))).toEqual([
      ['Épargne', 'left', '50.00', '38.00'],
    ]);
    ids.current = quiet.id;
  });

  it('I4: an assistant is told in words', async () => {
    const wrote = await call('remember', {
      ops: [
        {
          op: 'entry.create',
          type: 'Mouvements',
          values: { title: 'Livre', amount: '8.00', from: ids.current },
        },
      ],
    });
    expect(wrote.text).toContain('Courant · Solde: 100.00 EUR → 92.00 EUR');
  });

  it('I5: a limit follows its kind and its month without a link to it', async () => {
    const food = await make('Genres', { title: 'Repas' });
    await make('Plafonds', { title: 'Mars', kind: food.id, month: '2026-03-01', most: '200.00' });
    await make('Plafonds', { title: 'Avril', kind: food.id, month: '2026-04-01', most: '200.00' });
    const eaten = await make('Mouvements', {
      title: 'Marché',
      amount: '30.00',
      day: '2026-03-31',
      kind: food.id,
    });
    expect(told(eaten.change)).toEqual([['Mars', 'rest', '200.00', '170.00']]);
  });

  it('I6, I7, I9: another currency needs its rate; the map says what is missing', async () => {
    const dollars = await make('Comptes', {
      title: 'Dollars',
      start: { amount: '500.00', currency: 'USD' },
    });
    const list = await listEntries(db, ada, space, { type: ids.Comptes! });
    expect(list.find((e) => e.id === dollars.id)!.values.left).toEqual({
      amount: '500.00',
      currency: 'USD',
    });
    await make('Mouvements', {
      title: 'Taxi',
      amount: { amount: '10.00', currency: 'USD' },
      from: ids.current,
    });
    const spent = async () =>
      (await listEntries(db, ada, space, { type: ids.Comptes! })).find((e) => e.id === ids.current)!
        .values.spent;
    expect(await spent()).toBeUndefined();
    const structure = await readStructure(db, ada, space);
    const gaps = await gapsOf(db, ada, space);
    expect(gaps.mixed).toEqual([{ type: ids.Comptes, field: 'spent' }]);
    expect(gaps.loose).toEqual([{ type: ids.Mouvements, links: ['from'], count: 1 }]);
    const found = mapFindings({ ...structure, counts: {}, routines: [], skills: 0, gaps });
    expect(found.map((f) => f.code)).toEqual(expect.arrayContaining(['loose', 'mixed']));
    expect((await call('find')).text).toContain('has no result');
    const comptes = structure.types.find((t) => t.id === ids.Comptes)!;
    await write([
      {
        op: 'type.update',
        type: comptes.id,
        values: {
          fields: comptes.fields.map((f) =>
            f.key === 'spent' ? { ...f, rates: { USD: 0.9 } } : f,
          ),
        },
      },
    ]);
    // 8 € and 10 $ at 0.90 €.
    expect(await spent()).toEqual({ amount: '17.00', currency: 'EUR' });
    expect((await gapsOf(db, ada, space)).mixed).toEqual([]);
  });
});
