import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  AppError,
  createDatabase,
  createVault,
  PLATFORM_MIGRATIONS,
  runMigrations,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, signUp, type Account } from '@trame/accounts';
import { createSpace, SPACES_MIGRATIONS } from '@trame/spaces';
import {
  compute,
  followOpen,
  heardFrom,
  madeFor,
  readRun,
  runsIdle,
  stopRun,
  takeFile,
  type ComputerDeps,
} from './application.ts';
import { eraseComputer, sweepComputers } from './box.ts';
import { namesFor, owed, READS_IN, type BoxRun, type Run } from './domain.ts';
import { COMPUTER_MIGRATIONS } from './index.ts';

it('sees that a program opens the files it was given', () => {
  for (const code of ["open('in/a.csv')", "Path('/mnt/data/in')", 'os.listdir("in")', "'./in/a'"])
    expect(READS_IN.test(code), code).toBe(true);
  for (const code of ["open('out/a.csv')", "'km/h in Lyon'", "'https://a.example/in/awa'"])
    expect(READS_IN.test(code), code).toBe(false);
});

it('counts a stretch awake once, and names two files of one name apart', () => {
  expect(owed(0, 1000, 5000)).toBe(4000);
  expect(owed(3000, 1000, 5000)).toBe(2000);
  expect(owed(9000, 1000, 5000)).toBe(0);
  expect(namesFor([{ name: 'a.csv' }, { name: 'A.csv' }, { name: 'x', as: 'a.csv' }])).toEqual([
    'a.csv',
    'A (2).csv',
    'a (3).csv',
  ]);
});

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
describe.skipIf(!adminUrl)('a computer for each person (spec 113)', { timeout: 60_000 }, () => {
  let test: TestDatabase;
  let db: Database;
  let ada: Account;
  let bob: Account;
  let space: string;
  let other: string;
  let deps: ComputerDeps;
  const told: [string, string][] = [];
  const spent: [string, number][] = [];
  const slept: string[] = [];
  const erased: string[] = [];
  const secrets = new Map<string, string>();
  /** What each machine was sent, and where each run stands on it. */
  const sent: { id: string; machine: string; files: { name: string }[]; tell: string }[] = [];
  const runs = new Map<string, BoxRun>();
  let holds = false;
  let full = false;
  let made = 0;
  const done: BoxRun = {
    state: 'done',
    why: null,
    said: 'total 42\n',
    files: [{ name: 'total.xlsx', size: 9, ok: true, words: 'Total | 42', wrong: '' }],
    seconds: 3,
  };
  const ask = { name: 'Réunir les budgets', code: 'print(42)', gives: ['total.xlsx'] };
  const ends = (id: string, state: Partial<BoxRun> = {}) => {
    runs.set(id, { ...done, ...state });
    const { tell } = sent.find((s) => s.id === id)!;
    return heardFrom(id, new URL(tell).searchParams.get('pass')!);
  };
  const reached = (n: number) => expect.poll(() => sent.length, { timeout: 10_000 }).toBe(n);

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      COMPUTER_MIGRATIONS,
    ]);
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
    space = (await createSpace(db, ada, 'Ada')).id;
    other = (await createSpace(db, bob, 'Bob')).id;
    deps = {
      db,
      vault: createVault(randomBytes(32).toString('base64')),
      hourly: 15_500,
      lingerMs: 150,
      lookMs: 60_000,
      publicUrl: 'https://t.test',
      check: async () => {
        if (full) throw new AppError('service_credit', 402);
      },
      spend: async (id, cost) => void spent.push([id, cost]),
      file: async (account, _space, id) => {
        if (account.id !== ada.id) throw new AppError('file_not_found', 404);
        return { name: 'budget.csv', bytes: new TextEncoder().encode(id) };
      },
      told: async (run: Run, talk) => void told.push([talk, run.state]),
      machines: {
        make: async ({ secret }) => {
          secrets.set(`c${++made}`, secret);
          return `c${made}`;
        },
        async speak(machine, secret, path, body) {
          if (erased.includes(machine)) return { status: 404, body: null };
          expect(secret).toBe(secrets.get(machine));
          const url = new URL(path, 'http://x');
          const id = url.searchParams.get('id') ?? (body as { id: string }).id;
          if (url.pathname === '/file')
            return { status: 200, body: { base64: Buffer.from('xlsx').toString('base64') } };
          if (url.pathname === '/stop') runs.set(id, { ...done, state: 'stopped', files: [] });
          else if (body) {
            runs.set(id, holds ? { ...done, state: 'running', files: [] } : done);
            sent.push({ ...(body as (typeof sent)[number]), machine });
            if (!holds) setTimeout(() => ends(id), 20);
          }
          const state = runs.get(id);
          return state ? { status: 200, body: state } : { status: 404, body: null };
        },
        state: async (id) => (erased.includes(id) ? 'gone' : 'awake'),
        sleep: async (id) => void slept.push(id),
        erase: async (id) => void erased.push(id),
      },
    };
  });
  afterAll(async () => {
    await runsIdle();
    await db?.end();
    await test?.drop();
  });
  beforeEach(async () => {
    holds = false;
    full = false;
    await runsIdle();
    for (const list of [told, spent, slept, sent]) list.length = 0;
  });

  it('C1 C2 C6: one computer each, its files in, what it made read back', async () => {
    const file = randomUUID();
    const [one, two] = await Promise.all([
      compute(deps, ada, { ...ask, files: [{ id: file }, { id: randomUUID() }] }, { spaceId: space }),
      compute(deps, ada, ask, { spaceId: space }),
    ]); // prettier-ignore
    expect(made).toBe(1);
    expect(one.run).toMatchObject({ state: 'done', line: 'total 42' });
    expect(one.text).toContain('Total | 42');
    expect(two.run!.state).toBe('done');
    expect(sent.find((s) => s.files.length)!.files.map((f) => f.name)).toEqual([
      'budget.csv',
      'budget (2).csv',
    ]);
    await compute(deps, bob, ask, { spaceId: other });
    expect(made).toBe(2);
    // What a step of a work made is found by it, by its owner alone.
    const work = randomUUID();
    const step = await compute(deps, ada, ask, { spaceId: space, work });
    expect(await madeFor(db, ada, work)).toEqual([step.run!.id]);
    expect(await madeFor(db, bob, work)).toEqual([]);
    expect(sent.some((s) => s.machine === 'c2')).toBe(true);
  });
  it('C4: refuses a file that is not theirs, and a space they are not in', async () => {
    const files = [{ id: randomUUID() }];
    await expect(compute(deps, bob, { ...ask, files }, { spaceId: other })).rejects.toMatchObject({ code: 'file_not_found' }); // prettier-ignore
    await expect(compute(deps, bob, ask, { spaceId: space })).rejects.toThrow();
    expect((await compute(deps, ada, { name: 'x' }, { spaceId: space })).text).toMatch(/^Refused/);
    const code = "open('in/a.csv')";
    expect((await compute(deps, ada, { ...ask, code }, { spaceId: space })).text).toMatch(/in\/, which would be empty/); // prettier-ignore
    expect(sent).toHaveLength(0);
  });
  it('C5: what is not right is never called done', async () => {
    holds = true;
    const going = compute(deps, ada, ask, { spaceId: space });
    await reached(1);
    const files = [{ ...done.files[0]!, ok: false, wrong: 'is empty' }];
    expect(ends(sent[0]!.id, { state: 'failed', why: 'files', files })).toBe(true);
    const { run, text } = await going;
    expect(run).toMatchObject({ state: 'failed', why: 'files' });
    expect(text).toMatch(/^FAILED/);
    expect(text).toContain('is empty');
    // Nor can it be taken.
    expect(await takeFile(deps, ada, run!.files[0]!.id)).toBeNull();
  });
  it('C8 C7: the next waits its turn; stopped before or during, it makes nothing', async () => {
    holds = true;
    const first = compute(deps, ada, ask, { spaceId: space });
    await reached(1);
    const second = await compute(deps, ada, ask, { spaceId: space, patienceMs: 50 });
    const third = compute(deps, ada, ask, { spaceId: space });
    expect(second.run!.state).toBe('next');
    expect(sent).toHaveLength(1);
    await expect(stopRun(deps, bob, second.run!.id)).rejects.toMatchObject({ code: 'run_not_found' }); // prettier-ignore
    expect((await stopRun(deps, ada, second.run!.id)).state).toBe('stopped');
    await stopRun(deps, ada, sent[0]!.id);
    expect((await first).text).toMatch(/^Stopped/);
    await reached(2);
    ends(sent[1]!.id);
    expect((await third).run!.state).toBe('done');
    await expect(stopRun(deps, ada, sent[1]!.id)).rejects.toMatchObject({ code: 'run_over' });
  });
  it('C9 C11: wakes by an address that serves for it alone, then tells the conversation', async () => {
    holds = true;
    const talk = randomUUID();
    const { run, text } = await compute(deps, ada, ask, { spaceId: space, talk, patienceMs: 400 });
    expect(text).toMatch(/^Still at work/);
    const { id, tell } = sent[0]!;
    expect(new URL(tell).pathname).toBe(`/v1/computer/told/${id}`);
    expect(heardFrom(id, 'x'.repeat(32))).toBe(false);
    const seen = await readRun(db, ada, run!.id);
    const watched = readRun(db, ada, run!.id, seen.version);
    expect(ends(id)).toBe(true);
    // It tells the first thing that moves; the end may come just after.
    expect((await watched).version).toBeGreaterThan(seen.version);
    await expect.poll(async () => (await readRun(db, ada, run!.id)).state).toBe('done');
    await runsIdle();
    expect(told).toEqual([[talk, 'done']]);
    expect(ends(id)).toBe(false);
  });
  it('C10: found on its way after a restart, it is followed to its end', async () => {
    const [id, lost, talk] = [randomUUID(), randomUUID(), randomUUID()];
    await withSystem(db, async (c) => {
      for (const [run, state] of [
        [id, 'running'],
        [lost, 'next'],
      ])
        await c.query(
          `insert into computer_runs (id, account_id, space_id, talk_id, name, code, state, started_at)
           values ($1, $2, $3, $4, 'x', 'x', $5, now())`,
          [run, ada.id, space, talk, state],
        );
    });
    runs.set(id, done);
    await followOpen({ ...deps, lookMs: 10 });
    await runsIdle();
    expect((await readRun(db, ada, id)).state).toBe('done');
    expect(await readRun(db, ada, lost)).toMatchObject({ state: 'failed', why: 'lost' });
    expect(told).toEqual([[talk, 'done']]);
  });
  it('C13: counts its time once, sleeps when nobody asks, starts nothing without credit', async () => {
    await compute(deps, ada, ask, { spaceId: space });
    await expect.poll(() => slept).toEqual(['c1']);
    const cost = spent.reduce((n, [, c]) => n + c, 0);
    expect(cost).toBeGreaterThan(0);
    expect(cost).toBeLessThan(40);
    full = true;
    await expect(compute(deps, ada, ask, { spaceId: space })).rejects.toMatchObject({ code: 'service_credit' }); // prettier-ignore
    expect(sent).toHaveLength(1);
  });
  it('C14 C15: gives its files to their owner alone, and is erased with them', async () => {
    const { run } = await compute(deps, ada, ask, { spaceId: space });
    const file = run!.files[0]!.id;
    expect(await takeFile(deps, ada, file)).toMatchObject({ name: 'total.xlsx' });
    expect(await takeFile(deps, bob, file)).toBeNull();
    await expect(readRun(db, bob, run!.id)).rejects.toMatchObject({ code: 'run_not_found' });
    await eraseComputer(deps, ada.id);
    expect(erased).toEqual(['c1']);
    await expect(takeFile(deps, ada, file)).rejects.toMatchObject({ code: 'computer_file_gone' });
    await withSystem(db, (c) =>
      c.query(`update computers set used_at = now() - interval '31 days'`),
    );
    expect(await sweepComputers(deps)).toBe(1);
    expect(erased).toEqual(['c1', 'c2']);
  });
});
