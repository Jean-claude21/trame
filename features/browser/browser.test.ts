import { randomBytes } from 'node:crypto';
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
import { ACCOUNTS_MIGRATIONS, signUp, type Account } from '@trame/accounts';
import {
  browse,
  eraseBrowser,
  forgetSite,
  letGo,
  openView,
  patchSite,
  readBrowser,
  setHand,
  sweepBrowsers,
  type BrowserDeps,
} from './application.ts';
import type { Machines } from './domain.ts';
import { BROWSER_MIGRATIONS } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
describe.skipIf(!adminUrl)('a browser for each person (spec 109)', { timeout: 60_000 }, () => {
  let test: TestDatabase;
  let db: Database;
  let ada: Account;
  let bob: Account;
  let deps: BrowserDeps;
  const said: { id: string; path: string; body: unknown; secret: string }[] = [];
  const spent: [string, number][] = [];
  const erased: string[] = [];
  let signed: string[] = [];
  let at = 'https://shop.example/';
  let full = false;
  /** What the machine answers first, before it reads pages. */
  let first: object[] = [];
  let made = 0;
  const machines: Machines = {
    make: async () => `m${++made}`,
    async speak(id, secret, path, body) {
      said.push({ id, path, body, secret });
      if (erased.includes(id)) return { status: 404, body: null };
      return {
        status: 200,
        body:
          path === '/do'
            ? (first.shift() ?? { ok: true, at, title: 'Shop', page: '- button "Add" [ref=e2]' })
            : { who: 'trame', at, title: 'Shop', signed },
      };
    },
    viewAddress: async (id) => `wss://${id}.example/live`,
    state: async (id) => (erased.includes(id) ? 'gone' : 'awake'),
    sleep: async () => undefined,
    erase: async (id) => void erased.push(id),
  };
  const by = { by: 'talk-1' };

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS, BROWSER_MIGRATIONS]);
    [ada, bob] = (await Promise.all(
      ['ada', 'bob'].map((n) =>
        signUp(
          db,
          {
            email: `${n}@example.com`,
            password: 'une-longue-phrase',
            confirm: 'une-longue-phrase',
            locale: 'fr',
            terms: true,
          },
          { mailer: { send: async () => {} }, publicUrl: 'https://t.test' } as never,
        ).then((r) => r.account),
      ),
    )) as [Account, Account];
    deps = {
      db,
      machines,
      vault: createVault(randomBytes(32).toString('base64')),
      hourly: 15_500,
      check: async () => {
        if (full) throw new Error('service_credit');
      },
      spend: async (id, cost) => void spent.push([id, cost]),
      pass: ({ until }) => `pass-${until}`,
    };
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });
  beforeEach(() => {
    said.length = 0;
    spent.length = 0;
    signed = [];
    at = 'https://shop.example/';
  });

  it('says that no machine could be made, and lets the rest of the answer go on (spec 125)', async () => {
    const errors: unknown[] = [];
    const down = {
      ...deps,
      machines: { ...machines, make: () => Promise.reject(new Error('machines: 402')) },
      onError: (error: unknown) => void errors.push(error),
    };
    const answer = await browse(down, bob, { do: 'open', url: 'shop.example' }, { by: 'talk-9' });
    expect(answer).toMatchObject({ text: expect.stringContaining('browser_down'), seen: null });
    expect(errors).toHaveLength(1);
  });

  it('B9 B10: makes one machine for each, once, and counts its time', async () => {
    const two = await Promise.all([
      browse(deps, ada, { do: 'open', url: 'shop.example' }, by),
      browse(deps, ada, { do: 'read' }, by),
    ]);
    expect(two[0].seen).toEqual({ at, title: 'Shop', wait: null });
    expect(made).toBe(1);
    // Five minutes ahead, once for both.
    expect(spent.reduce((n, [, c]) => n + c, 0)).toBeLessThanOrEqual(1294);
    await browse(deps, bob, { do: 'read' }, by);
    expect(made).toBe(2);
    expect(new Set(said.map((s) => s.secret)).size).toBe(2);
    expect(said.at(-1)!.id).toBe('m2');
  });
  it('refuses what is not a gesture, and a second work at the same time', async () => {
    expect((await browse(deps, ada, { do: 'run', text: 'x' }, by)).text).toMatch(/^Refused/);
    expect((await browse(deps, ada, { do: 'read' }, { by: 'talk-2' })).text).toMatch(
      /browser_busy/,
    );
    expect(said).toHaveLength(0);
    await letGo(db, ada, 'talk-2');
    expect((await browse(deps, ada, { do: 'read' }, { by: 'talk-2' })).text).toMatch(/busy/);
    await letGo(db, ada, by.by);
    expect((await browse(deps, ada, { do: 'read' }, { by: 'talk-2' })).text).not.toMatch(/busy/);
    // Left open for her hand: what runs alone waits, what she asks herself does not.
    await letGo(db, ada, 'talk-2', true);
    const unit = { by: 'routine-1', alone: true };
    expect((await browse(deps, ada, { do: 'read' }, unit)).text).toMatch(/busy/);
    expect((await browse(deps, ada, { do: 'read' }, by)).text).not.toMatch(/busy/);
    await letGo(db, ada, by.by);
  });
  it('B4 B6: while the person has the hand nothing is asked of the machine', async () => {
    const view = await openView(deps, ada);
    expect(view.address).toMatch(/^wss:\/\/m1\.example\/live\?pass=pass-/);
    await setHand(deps, ada, 'person');
    said.length = 0;
    const held = await browse(deps, ada, { do: 'read' }, by);
    expect(held.seen).toEqual({ at: '', title: '', wait: 'hand' });
    expect(said).toHaveLength(0);
    signed = ['www.shop.example'];
    await setHand(deps, ada, 'trame');
    expect((await readBrowser(db, ada)).sites).toMatchObject([
      { host: 'shop.example', paused: false, asked: false },
    ]);
    expect((await readBrowser(db, bob)).sites).toEqual([]);
  });
  it('a site paused, or only on request, is not opened, even by a detour', async () => {
    await patchSite(db, ada, 'shop.example', { asked: true });
    const alone = { ...by, alone: true };
    const open = { do: 'open', url: 'https://my.shop.example/a' };
    expect((await browse(deps, ada, open, alone)).text).toMatch(/site_asked/);
    expect((await browse(deps, ada, open, by)).seen?.wait).toBeNull();
    await patchSite(db, ada, 'shop.example', { paused: true });
    expect((await browse(deps, ada, open, by)).text).toMatch(/site_paused/);
    const detour = await browse(deps, ada, { do: 'open', url: 'other.example' }, by);
    expect(detour.text).toMatch(/site_paused/);
    expect(detour.text).not.toContain('Add');
    await expect(patchSite(db, bob, 'shop.example', { paused: false })).rejects.toThrow();
  });
  it('B12: forgets a site in the browser first, then here', async () => {
    await forgetSite(deps, ada, 'shop.example');
    expect(said.at(-1)).toMatchObject({ path: '/forget', body: { host: 'shop.example' } });
    expect((await readBrowser(db, ada)).sites).toEqual([]);
  });
  it('B10: stops when the credit has no more', async () => {
    full = true;
    await expect(browse(deps, ada, { do: 'read' }, by)).rejects.toThrow('service_credit');
    full = false;
    expect(said).toHaveLength(0);
  });
  it('erases what nobody used for a month, and the machine of who leaves', async () => {
    await withSystem(db, (c) =>
      c.query("update browsers set used_at = now() - interval '31 days' where account_id = $1", [
        bob.id,
      ]),
    );
    expect(await sweepBrowsers(deps)).toBe(1);
    expect(erased).toEqual(['m2']);
    await eraseBrowser(deps, ada.id);
    expect(erased).toEqual(['m2', 'm1']);
    expect((await readBrowser(db, ada)).made).toBe(false);
  });

  it('R5 (spec 127): a page that did not come is opened again, one that refuses is not', async () => {
    const off = { ok: false, need: null, wrong: 'page.goto: net::ERR_NAME_NOT_RESOLVED' };
    first = [off, { ok: true, at, title: '', page: '' }];
    expect((await browse(deps, ada, { do: 'open', url: at }, by)).text).toContain('button "Add"');
    first = [{ ok: false, need: null, wrong: 'not an address of the web' }];
    expect((await browse(deps, ada, { do: 'open', url: at }, by)).text).toContain('Refused');
    first = [off, off, off, off];
    expect((await browse(deps, ada, { do: 'open', url: at }, by)).text).toContain('Refused');
    expect(first).toHaveLength(1);
    first = [];
  });
});
