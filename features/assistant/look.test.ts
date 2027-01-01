import { PLANS_MIGRATIONS } from '@trame/plans';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SKILLS_MIGRATIONS } from '@trame/skills';
import { UNDERSTANDING_MIGRATIONS } from '@trame/understanding';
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
import { ENTRIES_MIGRATIONS } from '@trame/entries';
import { FILES_MIGRATIONS, type LocalStore } from '@trame/files';
import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { ACCESS_MIGRATIONS } from '@trame/access';
import { callTool, CONNECTOR_MIGRATIONS, type ConnectorDeps } from '@trame/connector';
import {
  ASSISTANT_MIGRATIONS,
  doTool,
  privateIn,
  seeFile,
  usageOf,
  type AssistantDeps,
} from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;

describe('what may leave in a question (spec 071)', () => {
  it('R7: nothing that says who the person is', () => {
    const names = ['Ada Lovelace'];
    for (const q of [
      'Que fait ada@example.com ?',
      'À qui est le 06 12 34 56 78 ?',
      'Le compte FR76 3000 6000 0112 3456 7890 189 est-il bon ?',
      'Où habite Ada LOVELACE ?',
    ])
      expect(privateIn(q, names), q).not.toBeNull();
    for (const q of [
      'Quel est le SMIC horaire en 2026 ?',
      'Prix d’un vol Paris Lisbonne en mars 2027',
      'Une loi de 1978 à 2026, 12 000 euros',
    ])
      expect(privateIn(q, names), q).toBeNull();
  });
});

describe.skipIf(!adminUrl)('reading what is filed, searching outside (spec 071)', () => {
  let test: TestDatabase;
  let db: Database;
  let ada: Account;
  let space = '';
  const looked: string[] = [];
  const searched: string[] = [];
  const drive = new Map<string, Uint8Array>();
  const local: LocalStore = {
    put: async ({ name, bytes }) => (drive.set(name, bytes), { ref: name, link: '' }),
    get: async (ref) => drive.get(ref) ?? null,
  };
  let deps: AssistantDeps;
  let connector: ConnectorDeps;
  const from = async (
    name: string,
    args: Record<string, unknown>,
    who: Record<string, unknown> = {},
  ) => {
    const r = await callTool(
      connector,
      { id: ada.id, email: ada.email, client: 'Claude', access: 'edit', ...who } as never,
      name,
      { space, ...args },
    );
    return r.content.map((c) => c.text).join('\n');
  };
  const drop = async (name: string, more: object = {}) =>
    /file\.added ([0-9a-f-]{36})/.exec(
      await from('upload', {
        name,
        mime: 'image/png',
        base64: Buffer.from(name).toString('base64'),
        ...more,
      }),
    )![1]!;
  const turn = () => ({
    account: ada,
    space: { id: space, name: 'Personnel' },
    via: 'chat' as const,
    timeZone: 'UTC',
  });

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
      CONNECTOR_MIGRATIONS,
      UNDERSTANDING_MIGRATIONS,
      PLANS_MIGRATIONS,
      ASSISTANT_MIGRATIONS,
    ]);
    ada = (
      await signUp(
        db,
        {
          email: 'ada@example.com',
          password: 'un-mot-de-passe-long',
          confirm: 'un-mot-de-passe-long',
          terms: true,
          locale: 'fr',
        },
        { mailer: { send: async () => {} }, publicUrl: 'https://t.test' } as never,
      )
    ).account;
    space = (await listSpaces(db, ada))[0]!.id;
    connector = {
      db,
      originals: { kind: 'local', local },
      publicUrl: 'https://t.test',
      see: (account, file) => seeFile(deps, account, file),
    };
    deps = {
      db,
      brain: {
        think: async () => ({ text: '', calls: [], kept: [], cost: 0 }),
        look: async (ask) => {
          looked.push(ask.name);
          return { text: 'Contrat de location signé, 650 euros par mois', cost: 2000 };
        },
        search: async (ask) => {
          searched.push(ask.question);
          return {
            text: 'Il pleut à Lisbonne.',
            sources: [{ url: 'https://meteo.test/lisbonne', title: 'Météo' }],
            cost: 12_000,
          };
        },
      },
      voice: null,
      connector,
      tools: {} as never,
      dailyLimit: 1_000_000,
    };
  }, 40_000);
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('R1, R2: a scan is read once for the person’s assistant, then found by its words', async () => {
    const file = await drop('scan.png');
    expect(looked).toEqual([]);
    expect(await from('show', { file })).toContain('650 euros par mois');
    expect(await from('show', { file })).toContain('650 euros par mois');
    expect(looked).toEqual(['scan.png']);
    expect((await usageOf(db, ada.id)).cost).toBe(2000);
    expect(await from('find', { query: 'location signé' })).toContain('scan.png');
    // One word too many hides nothing.
    expect(await from('find', { query: 'location signé introuvable' })).toContain('scan.png');
  });

  it('R4: words already read come with the file, never read again', async () => {
    const file = await drop('photo.png', { words: 'Ticket de caisse du marché, 12 euros' });
    expect(await from('show', { file })).toContain('Ticket de caisse');
    expect(looked).toEqual(['scan.png']);
  });

  it('R3, R5: the day spent or no right, it says so and reads nothing', async () => {
    const file = await drop('autre.png');
    deps.dailyLimit = 1;
    expect(await from('show', { file })).toContain('No text could be read');
    deps.dailyLimit = 1_000_000;
    const closed = await from('show', { file }, { access: 'none', rights: {} }).catch(
      () => 'refused',
    );
    expect(closed).not.toContain('650');
    expect(looked).toEqual(['scan.png']);
  });

  it('R6 to R9: a question leaves alone, its pages show, in writing and aloud; it counts', async () => {
    const before = (await usageOf(db, ada.id)).cost;
    const question = 'Quel temps fait-il à Lisbonne ?';
    for (const via of ['chat', 'voice'] as const) {
      const r = await doTool(deps, { ...turn(), via }, 'search_web', { question });
      expect(r.shown).toMatchObject([
        { kind: 'sources', pages: [{ url: 'https://meteo.test/lisbonne', title: 'Météo' }] },
      ]);
      expect(r.text).toContain('[Météo](https://meteo.test/lisbonne)');
    }
    expect(searched).toEqual([question, question]);
    expect((await usageOf(db, ada.id)).cost).toBe(before + 24_000);
    await withSystem(db, (c) => c.query("update accounts set name = 'Ada Lovelace'"));
    const held = await doTool(deps, turn(), 'search_web', { question: 'Qui est Ada Lovelace ?' });
    expect(held).toMatchObject({ shown: [] });
    expect(held.text).toContain('Nothing was sent');
    deps.dailyLimit = 1;
    expect((await doTool(deps, turn(), 'search_web', { question })).text).toContain('Refused');
    expect(searched).toHaveLength(2);
  });
});
