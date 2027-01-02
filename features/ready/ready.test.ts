import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import { createDatabase, PLATFORM_MIGRATIONS, runMigrations, type Database } from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, signUp, type Account } from '@trame/accounts';
import { ACCESS_MIGRATIONS } from '@trame/access';
import { ENTRIES_MIGRATIONS, undoChange } from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import { PLANS_MIGRATIONS, sellPlans } from '@trame/plans';
import { listRoutines, ROUTINES_MIGRATIONS } from '@trame/routines';
import { listSpaces, SPACES_MIGRATIONS } from '@trame/spaces';
import { readStructure, STRUCTURE_MIGRATIONS } from '@trame/structure';
import { offeredApps, takeReady } from './index.ts';
import { Ready, withAnswers } from './domain.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const LOCALES = ['fr', 'en'] as const;

describe('ready apps, as data (spec 094)', () => {
  it('C2: both languages of an app make the same things', () => {
    const [fr, en] = LOCALES.map((l) => offeredApps(l));
    expect(fr!.length).toBeGreaterThan(1);
    expect(fr!.map((a) => [a.id, a.makes.map((x) => x.kind), a.starts.length])).toEqual(
      en!.map((a) => [a.id, a.makes.map((x) => x.kind), a.starts.length]),
    );
    const asked = (a: ReturnType<typeof offeredApps>[number]) =>
      a.asks.map((x) => [x.key, x.kind, 'type' in x && x.type]);
    expect(fr!.map(asked)).toEqual(en!.map(asked));
    // A list filled by a tool names its own fields: nothing is guessed from words of one language.
    for (const l of LOCALES)
      for (const a of offeredApps(l))
        for (const x of a.asks) if (x.kind === 'source') expect(x.fields?.amount).toBeTruthy();
  });

  const app = Ready.parse({
    order: 1,
    ...Object.fromEntries(
      LOCALES.map((l) => [
        l,
        {
          name: 'x',
          line: 'x',
          starts: ['x'],
          asks: [
            { key: 'most', kind: 'amount', label: 'x', value: 10, currency: 'EUR' },
            { key: 'kinds', kind: 'options', label: 'x', value: ['A', 'B', 'C'] },
            { key: 'who', kind: 'names', label: 'x' },
          ],
          ops: [
            {
              op: 'x',
              most: '#most',
              cur: '#most.currency',
              kinds: '#kinds',
              who: '#who',
              color: '#fff',
            },
          ],
        },
      ]),
    ),
  }).fr;
  it('A6: an answer takes its place; what was not proposed is never written', () => {
    expect(withAnswers(app, undefined)![0]).toEqual({ op: 'x', most: 10, cur: 'EUR', kinds: ['A', 'B', 'C'], who: [], color: '#fff' }); // prettier-ignore
    const said = { most: { value: 900, currency: 'XOF' }, kinds: ['C', 'A', 'Z'] };
    expect(withAnswers(app, said)![0]).toMatchObject({ most: 900, cur: 'XOF', kinds: ['A', 'C'] });
    expect(withAnswers(app, { who: [' Zoé  B ', 'zoé b', 'Tom'] })![0]).toMatchObject({ who: ['zoé b', 'Tom'] }); // prettier-ignore
    for (const wrong of [
      { who: [' '] },
      { most: { value: -1, currency: 'EUR' } },
      { most: ['A', 'B'] },
      { kinds: ['A', 'Z'] },
      { most: { value: 1, currency: '"' } },
    ])
      // prettier-ignore
      expect(withAnswers(app, wrong)).toBeNull();
  });
});

describe.skipIf(!adminUrl)('ready apps, added to a space (spec 094)', () => {
  let test: TestDatabase;
  let db: Database;
  const who = {} as Record<'fr' | 'en', { account: Account; space: string }>;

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
      PLANS_MIGRATIONS,
    ]);
    for (const locale of LOCALES) {
      const { account } = await signUp(
        db,
        {
          email: `${locale}@example.com`,
          password: 'un-mot-de-passe-long',
          confirm: 'un-mot-de-passe-long',
          terms: true,
          locale,
        },
        { mailer: { send: async () => {} }, publicUrl: 'https://t.test' } as never,
      );
      who[locale] = { account, space: (await listSpaces(db, account))[0]!.id };
    }
  });
  afterAll(async () => {
    sellPlans(false);
    await db.end();
    await test.drop();
  });

  it.each(LOCALES)(
    'C1, C4: every app in %s is whole, twice, and undone at once',
    async (locale) => {
      const { account, space } = who[locale];
      const before = await readStructure(db, account, space);
      for (const app of offeredApps(locale)) {
        const took = [];
        for (let i = 0; i < 2; i++)
          took.push(await takeReady(db, account, space, app.id, { timeZone: 'Asia/Tokyo' }));
        expect(took.map((c) => c.state)).toEqual(['applied', 'applied']);
        const now = await readStructure(db, account, space);
        const ids = took.map((c) => c.effects.find((e) => e.kind === 'app.created')!.id!);
        expect(new Set(ids).size).toBe(2);
        const names = now.apps.filter((a) => ids.includes(a.id!)).map((a) => a.name);
        expect(names.sort()).toEqual([names[0], `${names[0]} 2`]);
        for (const id of ids) {
          const count = (kind: string) => app.makes.filter((x) => x.kind === kind).length;
          expect(now.types.filter((t) => t.appId === id)).toHaveLength(count('type'));
          expect(now.views.filter((v) => v.appId === id)).toHaveLength(count('view'));
        }
        for (const r of await listRoutines(db, account, space))
          expect(r.timeZone).toBe('Asia/Tokyo');
        for (const c of took.reverse()) await undoChange(db, account, space, c.id);
      }
      const after = await readStructure(db, account, space);
      expect(after.apps).toHaveLength(before.apps.length);
      expect(await listRoutines(db, account, space)).toHaveLength(0);
    },
  );

  it('A6: what was answered is in the topic made; a wrong answer makes nothing', async () => {
    const { account, space } = who.fr;
    const asks = offeredApps('fr').find((a) => a.asks.length)!;
    const before = await readStructure(db, account, space);
    const [most, kinds] = ['amount', 'options'].map((k) => asks.asks.find((x) => x.kind === k)!);
    const wrong = { [most!.key]: { value: 0, currency: 'XOF' } };
    await expect(takeReady(db, account, space, asks.id, { answers: wrong })).rejects.toMatchObject({
      code: 'invalid_input',
    });
    const keep = (kinds as { value: string[] }).value.slice(0, 2);
    const answers = { [most!.key]: { value: 250000, currency: 'XOF' }, [kinds!.key]: keep };
    const made = await takeReady(db, account, space, asks.id, { answers });
    const now = await readStructure(db, account, space);
    const mine = now.types.filter((t) => !before.types.some((b) => b.id === t.id));
    const fields = mine.flatMap((t) => t.fields);
    expect(fields.filter((f) => f.kind === 'money').map((f) => f.currency)).toEqual([
      'XOF',
      'XOF',
      'XOF',
    ]);
    expect(fields.find((f) => f.kind === 'choice')?.options).toEqual(keep);
    expect(JSON.stringify(now.views)).toContain('"target":250000');
    await undoChange(db, account, space, made.id);
    const after = await readStructure(db, account, space);
    expect(after.types).toHaveLength(before.types.length);
    expect(after.views).toHaveLength(before.views.length);
  });

  it('C4: the free plan keeps its limit; an app that is none is not found', async () => {
    const { account, space } = who.fr;
    await expect(takeReady(db, account, space, 'nothing')).rejects.toMatchObject({ status: 404 });
    // The language on screen wins over the account's.
    const said = await takeReady(db, account, space, offeredApps('en')[0]!.id, { locale: 'en' });
    expect(said.said).toBe(offeredApps('en')[0]!.name);
    await undoChange(db, account, space, said.id);
    sellPlans(true);
    const [app] = offeredApps('fr');
    const take = () => takeReady(db, account, space, app!.id);
    for (let i = 0; i < 3; i++) await take();
    await expect(take()).rejects.toMatchObject({ code: 'plan_apps' });
  });
});
