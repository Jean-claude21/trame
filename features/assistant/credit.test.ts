import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, signUp, type Account } from '@trame/accounts';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import {
  causeNow,
  knowRoutinesBy,
  PLANS_MIGRATIONS,
  sellPlans,
  serviceMeter,
  servicesUsed,
  spendingFor,
} from '@trame/plans';
import { checkLimit, spend } from './money.ts';
import { readAlone } from './one-reading.ts';
import type { AssistantDeps } from './turn.ts';
import { ASSISTANT_MIGRATIONS } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const ROUTINE = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const WORK = '33333333-3333-4333-8333-333333333333';
const PASSWORD = 'un-mot-de-passe-long';
const code = (work: Promise<unknown>) =>
  work.then(
    () => 'ok',
    (error: { code: string }) => error.code,
  );

describe.skipIf(!adminUrl)('one credit, three limits (spec 105)', () => {
  let test: TestDatabase;
  let db: Database;
  let ada: Account;
  const check = () => checkLimit({ db, dailyLimit: 1e12 }, ada.id);
  const hold = (price: number) =>
    serviceMeter(db).hold({
      call: crypto.randomUUID(),
      accountId: ada.id,
      service: 'look',
      price,
      known: true,
    });

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      PLANS_MIGRATIONS,
      ASSISTANT_MIGRATIONS,
    ]);
    ada = (
      await signUp(
        db,
        { email: 'ada@example.com', password: PASSWORD, confirm: PASSWORD, terms: true },
        { mailer: { send: async () => {} }, publicUrl: 'https://t.test' } as never,
      )
    ).account;
    knowRoutinesBy(async (_c, id) => ({ name: 'Veille', most: id === ROUTINE ? 100_000 : null }));
  });
  beforeEach(async () => {
    sellPlans(true);
    await withSystem(db, (c) =>
      c.query('truncate ai_uses, service_uses, assistant_days; update plans set extra_micro = 0'),
    );
  });
  afterAll(async () => {
    sellPlans(false);
    knowRoutinesBy(async () => ({ name: null, most: null }));
    await db?.end();
    await test?.drop();
  });

  it('L1: the AI and the services share it, what was bought comes last', async () => {
    await spend(db, ada.id, 300_000);
    await hold(150_000);
    expect(await servicesUsed(db, ada.id)).toMatchObject({ month: 500_000, used: 450_000 });
    expect(await code(hold(100_000))).toBe('service_credit');
    await withSystem(db, (c) => c.query('update plans set extra_micro = 200000'));
    await spend(db, ada.id, 80_000);
    // Fifty from the month, thirty from what was bought.
    expect(await servicesUsed(db, ada.id)).toMatchObject({ used: 500_000, bought: 170_000 });
  });

  it('L2: the minutes of a call are counted apart', async () => {
    await spend(db, ada.id, 400_000, { seconds: 60, counted: true });
    expect((await servicesUsed(db, ada.id)).used).toBe(0);
  });

  it('L3: what runs by itself stops first; the conversation has a reserve, then stops', async () => {
    await spend(db, ada.id, 500_000);
    expect(await code(spendingFor({ behind: true }, check))).toBe('service_credit');
    expect(await code(check())).toBe('ok');
    await spend(db, ada.id, 50_000);
    expect(await code(check())).toBe('service_credit');
    sellPlans(false);
    expect(await code(check())).toBe('ok');
  });

  it('L4: a routine stops at its own limit, AI and services together; the others go on', async () => {
    const mine = { routine: { id: ROUTINE }, behind: true };
    await spendingFor(mine, () => spend(db, ada.id, 60_000));
    const service = (price: number) =>
      serviceMeter(db).hold({
        call: crypto.randomUUID(),
        accountId: ada.id,
        service: 'look',
        routineId: ROUTINE,
        price,
        known: true,
      });
    expect(await code(service(50_000))).toBe('service_limit');
    await service(40_000);
    expect(await code(spendingFor(mine, check))).toBe('service_limit');
    expect(await code(spendingFor({ routine: { id: OTHER }, behind: true }, check))).toBe('ok');
    const { by } = await servicesUsed(db, ada.id);
    expect(by).toMatchObject([
      { routine: ROUTINE, name: 'Veille', service: 'ai', price: 60_000 },
      { routine: ROUTINE, name: 'Veille', service: 'look', price: 40_000 },
    ]);
  });

  it('L5: a work is held at its limit, whatever it spends', async () => {
    const mine = { work: { id: WORK, most: 100_000 } };
    await spendingFor(mine, () => spend(db, ada.id, 70_000));
    expect(await code(spendingFor(mine, () => hold(40_000)))).toBe('work_limit');
    await spendingFor(mine, () => hold(30_000));
    expect(await code(spendingFor(mine, check))).toBe('work_limit');
    expect(await code(spendingFor({ work: { id: WORK, most: 200_000 } }, check))).toBe('ok');
  });

  it('L6: two at once never spend the same credit twice', async () => {
    await withSystem(db, (c) => c.query('update plans set extra_micro = 300000'));
    await Promise.all(Array.from({ length: 10 }, () => spend(db, ada.id, 70_000)));
    expect(await servicesUsed(db, ada.id)).toMatchObject({ used: 500_000, bought: 100_000 });
    const all = await Promise.all([1, 2, 3].map(() => code(hold(60_000))));
    expect(all.sort()).toEqual(['ok', 'service_credit', 'service_credit']);
  });

  it('L8: an answer that does not fit climbs once; what is hard starts there', async () => {
    const asked: string[] = [];
    const brain = (name: string, args: Record<string, unknown> | null) => ({
      think: async () => {
        asked.push(name);
        return {
          text: '',
          calls: args ? [{ id: '1', name: 'give', args }] : [],
          kept: [],
          cost: 10,
        };
      },
    });
    const read = (small: object | null, strong: object | null, hard = false) => {
      asked.length = 0;
      return readAlone(
        {
          db,
          dailyLimit: 1e12,
          brain: brain('small', small as never),
          strong: brain('strong', strong as never),
        } as unknown as AssistantDeps,
        {
          accountId: ada.id,
          instructions: '',
          text: '',
          hard,
          tool: { name: 'give', description: '', schema: { type: 'object', required: ['answer'] } },
        },
      );
    };
    expect(await read({ answer: 1 }, { answer: 2 })).toEqual({ answer: 1 });
    expect(asked).toEqual(['small']);
    expect(await read({ other: 1 }, { answer: 2 })).toEqual({ answer: 2 });
    expect(asked).toEqual(['small', 'strong']);
    expect(await read(null, null)).toBeNull();
    expect(asked).toEqual(['small', 'strong']);
    expect(await read({ answer: 1 }, { answer: 2 }, true)).toEqual({ answer: 2 });
    expect(asked).toEqual(['strong']);
    expect(causeNow()).toEqual({});
  });
});
