import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { UNDERSTANDING_MIGRATIONS } from '@trame/understanding';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  createVault,
  PLATFORM_MIGRATIONS,
  runMigrations,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, signUp, type Account } from '@trame/accounts';
import { listSpaces, SPACES_MIGRATIONS } from '@trame/spaces';
import { listRoutines, ROUTINES_MIGRATIONS } from '@trame/routines';
import { STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ENTRIES_MIGRATIONS, submitChange } from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import { DEVICES_MIGRATIONS } from '@trame/devices';
import { ACCESS_MIGRATIONS } from '@trame/access';
import { addTool, openHouse, TOOLS_MIGRATIONS, type Tools } from '@trame/tools';
import { CONNECTOR_MIGRATIONS } from './index.ts';
import { callTool } from './tools.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;

describe.skipIf(!adminUrl)('an assistant sets a service at work (spec 092)', () => {
  let test: TestDatabase;
  let db: Database;
  let ada: Account;
  let space = '';
  let tools: Tools;
  const sent: string[] = [];
  const call = async (args: Record<string, unknown>, outside = true) => {
    const r = await callTool(
      { db, originals: { kind: 'none' }, publicUrl: 'https://t.test', tools } as never,
      { id: ada.id, email: ada.email, client: 'Claude', access: 'edit', outside } as never,
      'schedule',
      { space, when: { kind: 'daily', hour: 8 }, ...args },
    );
    return { text: r.content.map((c) => c.text).join('\n'), error: Boolean(r.isError) };
  };
  const bring = (map: Record<string, string>) => ({
    what: {
      kind: 'bring',
      name: 'Annonces',
      tool: 'Mon site',
      action: 'look',
      type: 'Annonces',
      map,
    },
  });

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
      TOOLS_MIGRATIONS,
      CONNECTOR_MIGRATIONS,
      UNDERSTANDING_MIGRATIONS,
    ]);
    const password = 'un-mot-de-passe-long';
    ada = (
      await signUp(
        db,
        { email: 'ada@example.com', password, confirm: password, terms: true, locale: 'fr' },
        { mailer: { send: async () => {} }, publicUrl: 'https://t.test' } as never,
      )
    ).account;
    space = (await listSpaces(db, ada))[0]!.id;
    const action = (name: string, reads: boolean) => ({
      name,
      title: name,
      description: '',
      schema: { type: 'object' },
      reads,
    });
    tools = {
      door: {
        actions: async () => [action('look', true), action('send', false)],
        call: async (_link: unknown, name: string) => {
          sent.push(name);
          return { text: '{"ads":[{"id":1,"name":"Vélo","at":{"city":"Lyon"}}]}', failed: false };
        },
      } as never,
      vault: createVault(randomBytes(32).toString('base64')),
      offered: [],
    };
    await addTool(db, tools, ada, {
      name: 'Mon site',
      address: 'https://service.test/mcp',
      auth: 'none',
    } as never);
    await submitChange(db, ada, space, {
      via: 'console',
      ops: [
        {
          op: 'type.create',
          type: { name: 'Annonces', fields: [{ key: 'title', label: 'Nom', kind: 'text' }] },
        },
      ],
    } as never);
  }, 60_000);
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('C14: parts that are not in the real answer are refused, with those that are', async () => {
    const wrong = await call(bring({ title: 'headline' }));
    expect(wrong).toMatchObject({ error: true });
    expect(wrong.text).toContain('headline');
    expect(wrong.text).toContain('at.city = "Lyon"');
    expect(await listRoutines(db, ada, space)).toHaveLength(0);
  });

  it('C12, C14: proved, it waits for the person; the collection and the service go by their names', async () => {
    const right = await call(bring({ title: 'name' }));
    expect(right.text).toMatch(/^Proposed/);
    expect(right.text).toContain('Tried for real: 1 row(s)');
    expect(await listRoutines(db, ada, space)).toHaveLength(0);
  });

  it('C12: a sending waits too, and nothing leaves meanwhile', async () => {
    sent.length = 0;
    const asked = await call({
      when: { kind: 'moments', moments: [{ at: '2030-01-10T09:00' }] },
      what: { kind: 'act', name: 'Écrire', tool: 'mon site', action: 'send', input: { to: 'x' } },
    });
    expect(asked.text).toMatch(/^Proposed/);
    expect(sent).toEqual([]);
  });

  it('C11: an assistant kept out of the services sets none at work', async () => {
    const out = await call(bring({ title: 'name' }), false);
    expect(out).toMatchObject({ error: true });
    expect(out.text).toContain('Settings › Access');
  });

  it('an id that is none is refused in words; the conversation goes on', async () => {
    const r = await callTool(
      { db, originals: { kind: 'none' }, publicUrl: 'https://t.test', tools } as never,
      { id: ada.id, email: ada.email, client: 'Claude', access: 'edit', outside: true } as never,
      'decide',
      { change: '?', answer: 'refuse' },
    );
    expect(r.isError).toBe(true);
    expect(r.content.map((c) => c.text).join()).toContain('is not an id');
  });

  it('spec 093: with Trame’s own services, it tells the cost and a limit is set by itself', async () => {
    openHouse({
      actions: async () => [
        { name: 'watch', title: 'Watch', description: '', schema: {}, reads: true, price: 1000 },
      ],
      call: async () => ({ text: '{"rows":[{"id":"1","title":"Un"}]}', failed: false }),
      meter: { hold: async () => {}, settle: async () => {} },
    });
    const what = { ...bring({ title: 'title' }).what, tool: 'Trame', action: 'watch' };
    const { text, error } = await call({ what });
    openHouse(null);
    expect(error).toBe(false);
    expect(text).toContain('about 0.031 € a month');
    expect(text).toContain('stops at 0.05 €');
    const waiting = await withSystem(db, (c) =>
      c.query<{ ops: unknown }>('select ops from changes order by created_at desc limit 1'),
    );
    expect(JSON.stringify(waiting.rows[0]!.ops)).toContain('"monthly":0.05');
  });
});
