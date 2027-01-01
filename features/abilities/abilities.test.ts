import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import { createDatabase, PLATFORM_MIGRATIONS, runMigrations, type Database } from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, signUp, type Account, type OutgoingMail } from '@trame/accounts';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { addTool, TOOLS_MIGRATIONS, type OfferedTool, type Tools } from '@trame/tools';
import { Ability, cardLines, nearest, Need, ofAction, ofOffer } from './domain.ts';
import { ownAbilities } from './own.ts';
import {
  ABILITIES_MIGRATIONS,
  describeAbilities,
  inventory,
  meetNeed,
  noteNeed,
  openNeeds,
} from './index.ts';

const action = (name: string, description: string, more: object = {}) => ({
  name,
  title: name.replace(/_/g, ' '),
  description,
  schema: { type: 'object' },
  reads: true,
  right: 'yes' as const,
  ...more,
});
const tool = (name: string, actions: ReturnType<typeof action>[], more: object = {}) => ({
  id: name.toLowerCase(),
  name,
  state: 'connected' as const,
  paused: false,
  actions,
  ...more,
});

describe('one card, whoever does it (spec 102)', () => {
  const table = tool('Tablee', [action('reserve_table', 'Books a table in a restaurant', { reads: false, right: 'ask' })]); // prettier-ignore
  const sky = tool('Ciel', [action('forecast', 'Weather forecast for a city over some days')]);
  const pay = tool('Caisse', [action('refund_order', 'Refunds an order', { reads: false, right: 'no' })]); // prettier-ignore
  const offer = { id: 'notes', name: 'Carnet', covers: 'Pages and notes of a notebook: search, read, write' }; // prettier-ignore
  const cards = [
    ...ownAbilities(),
    ...[table, sky, pay].flatMap((t) => t.actions.map((a) => ofAction(t, a, false, false))),
    ofOffer(offer),
  ];

  it('A1: every source gives the same shape', () => {
    for (const card of cards) expect(Ability.safeParse(card).error).toBeUndefined();
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
  });

  it('A2: a need finds its card, in three fields of life', () => {
    expect(nearest(cards, 'book a table at a restaurant')[0]?.by.name).toBe('Tablee');
    expect(nearest(cards, 'weather forecast this weekend')[0]?.by.name).toBe('Ciel');
    expect(nearest(cards, 'add up totals by month')[0]?.by.use).toBe('count');
    expect(nearest(cards, 'translate whale songs')).toEqual([]);
    expect(nearest(cards, 'the')).toEqual([]);
    // Named, it comes first, whatever else is said.
    expect(nearest(cards, 'search Carnet for what I wrote on holiday trip plans')[0]?.way).toBe('connect'); // prettier-ignore
  });

  it('A3: ready first, and a refusal is said as one', () => {
    const both = [ofOffer({ ...offer, covers: 'weather forecast' }), ...cards];
    expect(nearest(both, 'weather forecast').map((c) => c.way)).toEqual(['ready', 'connect']);
    const [refused] = nearest(cards, 'refund an order');
    expect(refused?.way).toBe('refused');
    expect(cardLines([refused!])[0]).toContain('never do it');
    const signedOut = { ...sky, state: 'sign_in' as const };
    expect(ofAction(signedOut, sky.actions[0]!, false, true).way).toBe('sign_in');
  });

  it('A9: only what reads may be asked again', () => {
    for (const c of cards) expect(c.again).toBe(c.effect === 'reads');
  });
});

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
describe.skipIf(!adminUrl)('the inventory of a person, and what is missing (spec 102)', () => {
  let test: TestDatabase;
  let db: Database;
  let ada: Account;
  let bob: Account;
  const mails: OutgoingMail[] = [];
  const mailer = { send: async (mail: OutgoingMail) => void mails.push(mail) };
  const offered = [
    { id: 'notes', name: 'Carnet', address: 'https://notes.test/mcp', auth: 'oauth', ready: true, covers: 'Pages and notes' }, // prettier-ignore
    { id: 'off', name: 'Éteint', address: 'https://off.test/mcp', auth: 'oauth', ready: false },
  ] as OfferedTool[];
  const tools = {
    offered,
    vault: { seal: (s: string) => s, open: (s: string) => s },
    door: {
      actions: async () => [
        { name: 'forecast', title: 'Forecast', description: 'Weather forecast for a city', schema: {}, reads: true }, // prettier-ignore
      ],
    },
  } as unknown as Tools;

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      TOOLS_MIGRATIONS,
      ABILITIES_MIGRATIONS,
    ]);
    const password = 'un-mot-de-passe-long';
    const join = async (email: string, locale: 'fr' | 'en') =>
      (
        await signUp(db, { email, password, confirm: password, terms: true, locale }, {
          mailer: { send: async () => {} },
          publicUrl: 'https://t.test',
        } as never)
      ).account;
    ada = await join('ada@example.com', 'fr');
    bob = await join('bob@example.com', 'en');
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('A4: what one adds is theirs, at once', async () => {
    await addTool(db, tools, ada, { name: 'Ciel', address: 'https://sky.test/mcp', auth: 'none' });
    const named = async (who: Account) =>
      (await inventory(db, who, offered)).filter((c) => c.by.name === 'Ciel').map((c) => c.trust);
    expect(await named(ada)).toEqual(['new']);
    expect(await named(bob)).toEqual([]);
  });

  it('A5: offers the card of what is not connected, never of what is closed here', async () => {
    const shown = await describeAbilities(db, bob, { connect: 'Carnet' }, { offered });
    expect(shown.connect).toEqual({ id: 'notes', name: 'Carnet' });
    expect(
      (await describeAbilities(db, bob, { connect: 'off' }, { offered })).connect,
    ).toBeUndefined();
    expect((await describeAbilities(db, bob, { words: 'notes pages' }, { offered })).text).toContain('{connect:"notes"}'); // prettier-ignore
  });

  it('A6: says that nothing does it', async () => {
    const { text, connect } = await describeAbilities(db, bob, { words: 'translate whale songs' }, { offered }); // prettier-ignore
    // What Trame does by itself is said first: words about a subject may have hidden it.
    expect(text).toMatch(/search_web.*No service here does this/s);
    expect(connect).toBeUndefined();
  });

  it('A7, A8: a need is counted once for each, without who; met, each is told once', async () => {
    for (const need of ['write to ada@example.com', 'call 0612345678', 'see https://x.test', 'x'])
      await expect(noteNeed(db, ada, { need })).rejects.toMatchObject({ code: 'invalid_need' });
    for (const need of ['06 12 34 56 78 back', 'pay 1.250 euros'])
      await expect(noteNeed(db, ada, { need })).rejects.toMatchObject({ code: 'invalid_need' });
    expect(Need.safeParse('3D printing').data).toBe('3d printing');
    await noteNeed(db, ada, { need: 'Translate  whale songs' });
    await noteNeed(db, ada, { need: 'translate whale songs' });
    await noteNeed(db, bob, { need: 'translate whale songs' });
    expect(await openNeeds(db)).toEqual([{ need: 'translate whale songs', people: 2 }]);
    const meet = () => meetNeed({ db, mailer, publicUrl: 'https://t.test' }, { need: 'translate whale songs' }); // prettier-ignore
    expect(await meet()).toBe(2);
    expect(await meet()).toBe(0);
    expect(mails.map((m) => m.to).sort()).toEqual(['ada@example.com', 'bob@example.com']);
    expect(mails.find((m) => m.to === 'bob@example.com')?.subject).toMatch(/can now do/);
    expect(await openNeeds(db)).toEqual([]);
  });
});
