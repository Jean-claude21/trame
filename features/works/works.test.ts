import { randomUUID } from 'node:crypto';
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
import { listSpaces, SPACES_MIGRATIONS } from '@trame/spaces';
import {
  addTool,
  callTool,
  decideCall,
  patchTool,
  TOOLS_MIGRATIONS,
  type Tools,
} from '@trame/tools';
import { afterStop, filled, Missing, stateOf, wantedOf, wrongStep, type Step } from './domain.ts';
import {
  decideWork,
  listWorks,
  readWork,
  startWork,
  startWorks,
  watchWork,
  WORKS_MIGRATIONS,
  worksIdle,
  type Hands,
  type WorksDeps,
  type WorkView,
} from './index.ts';

const think = (name: string, ask: string, more: object = {}): Step => ({ use: 'think', name, ask, asks: false, ...more }); // prettier-ignore
const use = (name: string, action: string, input: object = {}, more: object = {}): Step =>
  ({ use: 'tool', name, tool: 'Atelier', action, input, asks: false, ...more }) as Step;

describe('the rules of a work (spec 103)', () => {
  it('W2: what a step gave keeps its kind, and nothing leaves with a hole', () => {
    const given = { 1: { rows: [{ name: 'A', n: 3 }], who: 'Léa' }, item: { id: 7 } };
    expect(filled({ n: '{1.rows.0.n}', to: 'Pour {1.who}, n°{item.id}' }, given)).toEqual({ n: 3, to: 'Pour Léa, n°7' }); // prettier-ignore
    expect(() => filled('{1.rows.4.n}', given)).toThrow(Missing);
    expect(() => filled('{1.constructor}', given)).toThrow(Missing);
    // Braces of their own are left as they are.
    expect(filled('a {b} {"c":1}', given)).toBe('a {b} {"c":1}');
  });
  it('a step reads only the ones before it', () => {
    expect(wrongStep([think('a', 'x'), use('b', 'go', { to: '{1}' })])).toBeNull();
    expect(wrongStep([use('b', 'go', { to: '{2}' }), think('a', 'x')])?.step).toBe(1);
    expect(wrongStep([use('b', 'go', { to: '{item.x}' })])?.step).toBe(1);
    // A part nobody gives is said before anything starts.
    expect(wrongStep([think('a', 'x'), use('b', 'go', { to: '{1.who}' })])?.step).toBe(2);
    const gives = [think('a', 'x', { gives: { rows: 'list' } }), use('b', 'go', { to: '{item.who} {item.when}' }, { each: '{1.rows}' })]; // prettier-ignore
    expect(wrongStep(gives)).toBeNull();
    expect(wantedOf(gives, 0)).toEqual({ rows: ['who', 'when'] });
  });
  it('W4, W8: after a stop, and the state of a step', () => {
    expect(afterStop(true, null, true)).toBe('next');
    expect(afterStop(false, null, true)).toBe('next');
    expect(afterStop(false, { id: 'x', state: 'running' }, true)).toBe('unsure');
    expect(afterStop(false, { id: 'x', state: 'done' }, true)).toBe('done');
    expect(afterStop(false, null, false)).toBe('unsure');
    expect(stateOf([{ state: 'done' }, { state: 'failed' }])).toBe('partly');
    expect(stateOf([])).toBe('next');
  });
});

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
describe.skipIf(!adminUrl)('works, on a real database (spec 103)', () => {
  let test: TestDatabase;
  let db: Database;
  let ada: Account;
  let ben: Account;
  let space = '';
  let tool = '';
  let acted: { action: string; input: Record<string, unknown> }[] = [];
  let told: WorkView[] = [];
  /** What each action answers; an error is a failure. */
  let answers: Record<string, (input: Record<string, unknown>) => string | Error> = {};
  const reads = (action: string) => /^(read|list)/.test(action);
  const tools = {
    offered: [],
    vault: { seal: (s: string) => s, open: (s: string) => s },
    door: {
      actions: async () =>
        ['read_all', 'list_rows', 'send_one', 'ask_one'].map((name) => ({ name, title: name, description: name, schema: {}, reads: reads(name) })), // prettier-ignore
      call: async (_: unknown, action: string, input: Record<string, unknown>) => {
        acted.push({ action, input });
        const answer = answers[action]?.(input) ?? 'ok';
        return answer instanceof Error
          ? { text: answer.message, failed: true }
          : { text: answer, failed: false };
      },
    },
  } as unknown as Tools;
  const hands: Hands = {
    check: async (_, step) => ({ reads: step.use === 'think' || (step.use === 'tool' && reads(step.action)), asks: step.use === 'tool' && step.action === 'ask_one' }), // prettier-ignore
    act: async ({ account, spaceId, step, input, unit }) => {
      if (step.use !== 'tool') {
        acted.push({ action: 'think', input });
        return { state: 'done', result: answers.think?.(input)?.toString() ?? `vu : ${String(input.ask)}` }; // prettier-ignore
      }
      const answer = await callTool(
        db,
        tools,
        account,
        { tool, action: step.action, input },
        { via: 'routine', spaceId, unit },
      );
      return answer.state === 'done'
        ? { state: 'done', result: answer.text }
        : answer.state === 'waiting'
          ? { state: 'waiting', callId: answer.id }
          : { state: 'failed', detail: answer.text };
    },
  };
  const deps = (): WorksDeps => ({ db, hands, told: async (w) => void told.push(w) });
  const go = async (name: string, steps: Step[], who = ada) => {
    const { id } = await startWork(deps(), who, space, { name, steps });
    await worksIdle();
    return readWork(db, who, id);
  };
  const names = () => acted.map((a) => a.action);

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS, SPACES_MIGRATIONS, TOOLS_MIGRATIONS, WORKS_MIGRATIONS]); // prettier-ignore
    const password = 'un-mot-de-passe-long';
    const join = async (email: string) =>
      (
        await signUp(db, { email, password, confirm: password, terms: true, locale: 'fr' }, {
          mailer: { send: async () => {} },
          publicUrl: 'https://t.test',
        } as never)
      ).account;
    ada = await join('ada@example.com');
    ben = await join('ben@example.com');
    space = (await listSpaces(db, ada))[0]!.id;
    tool = (await addTool(db, tools, ada, { name: 'Atelier', address: 'https://a.test', auth: 'none' })).id; // prettier-ignore
    await patchTool(db, tools, ada, tool, {
      actions: { send_one: { right: 'yes' }, ask_one: { right: 'ask' } },
    });
  });
  afterAll(async () => {
    // The last one still writes its end.
    await worksIdle();
    await db?.end();
    await test?.drop();
  });
  beforeEach(async () => {
    acted = [];
    told = [];
    answers = {};
    await withSystem(db, (c) => c.query('delete from works'));
  });

  describe('what a routine sends alone (spec 115)', () => {
    const steps = [use('Lire', 'list_rows'), use('Écrire', 'send_one', { text: 'Bonjour' })];
    const alone = async (spareMs: number, more = steps, spare = true) => {
      const from = { origin: 'routine' as const, spare };
      const { id } = await startWork({ ...deps(), spareMs }, ada, space, { name: 'Seule', steps: more }, from); // prettier-ignore
      await worksIdle();
      return readWork(db, ada, id);
    };
    const until = async (id: string, state: string) => {
      for (let i = 0; i < 100 && (await readWork(db, ada, id)).state !== state; i++)
        await new Promise((r) => setTimeout(r, 30));
      return readWork(db, ada, id);
    };

    it('D1 D2: shows what leaves and when, then sends it by itself, once', async () => {
      const work = await alone(400);
      expect(names()).toEqual(['list_rows']);
      expect(work).toMatchObject({ state: 'waiting', detail: 'soon', leaves: { what: [{ text: 'Bonjour' }] } }); // prettier-ignore
      expect(work.leaves!.at.getTime()).toBeGreaterThan(Date.now() - 500);
      expect(told).toHaveLength(1);
      expect(await until(work.id, 'done')).toMatchObject({ leaves: null, agreed: false });
      expect(names()).toEqual(['list_rows', 'send_one']);
    });

    it('D3 D4: stopped, nothing leaves; told to go, it leaves at once', async () => {
      const work = await alone(300);
      await decideWork(deps(), ada, work.id, { answer: 'stop' });
      await new Promise((r) => setTimeout(r, 450));
      expect(names()).toEqual(['list_rows']);
      expect((await readWork(db, ada, work.id)).state).toBe('stopped');
      const now = await alone(60_000);
      await decideWork(deps(), ada, now.id, { answer: 'go' });
      await worksIdle();
      expect(await readWork(db, ada, now.id)).toMatchObject({ state: 'done', agreed: true });
      await expect(decideWork(deps(), ben, now.id, { answer: 'stop' })).rejects.toMatchObject({ code: 'work_not_found' }); // prettier-ignore
    });

    it('D5: a stop of the server loses nothing, and what is late leaves at the start', async () => {
      const work = await alone(60_000);
      await withSystem(db, (c) => c.query(`update works set leaves_at = now() where id = $1`, [work.id])); // prettier-ignore
      const quiet = await startWorks(deps());
      expect((await until(work.id, 'done')).state).toBe('done');
      expect(names().filter((n) => n === 'send_one')).toHaveLength(1);
      quiet();
    });

    it('D6: no wait for what the person asked, what only reads, or what asks them anyway', async () => {
      expect((await alone(60_000, steps, false)).state).toBe('done');
      expect((await alone(60_000, [use('Lire', 'list_rows')])).state).toBe('done');
      expect(await alone(60_000, [use('Demander', 'ask_one')])).toMatchObject({ detail: 'call' });
    });
  });

  it('W1, W2, W8: three lives, one engine; each step uses the ones before', async () => {
    answers.list_rows = () => JSON.stringify({ rows: [{ to: 'Léa' }, { to: 'Tom' }] });
    for (const name of ['Inviter la famille', 'Relancer deux clients', 'Réviser deux chapitres']) {
      acted = [];
      const work = await go(name, [
        use('Lire', 'list_rows'),
        use('Écrire', 'send_one', { text: 'Bonjour {item.to}' }, { each: '{1.rows}' }),
        think('Dire', 'Résume : {2}'),
      ]);
      expect(work.state).toBe('done');
      expect(acted.map((a) => a.input)).toEqual([{}, { text: 'Bonjour Léa' }, { text: 'Bonjour Tom' }, { ask: 'Résume : ["ok","ok"]' }]); // prettier-ignore
      expect(work.steps.map((s) => `${s.state} ${s.done}/${s.of}`)).toEqual(['done 1/1', 'done 2/2', 'done 1/1']); // prettier-ignore
      expect(work.answer).toContain('Résume');
    }
    expect(told.map((w) => w.state)).toEqual(['done', 'done', 'done']);
  });

  it('W2: more than ten at once waits for a yes; an empty list goes on; a hole stops it', async () => {
    answers.list_rows = () =>
      JSON.stringify({ rows: Array.from({ length: 11 }, (_, n) => ({ n })) });
    const steps = [use('Lire', 'list_rows'), use('Écrire', 'send_one', { n: '{item.n}' }, { each: '{1.rows}' })]; // prettier-ignore
    const many = await go('Beaucoup', steps);
    expect([many.state, many.detail, names().length]).toEqual(['waiting', 'many', 1]);
    expect(many.steps[1]).toMatchObject({ state: 'waiting', done: 0, of: 11 });
    await decideWork(deps(), ada, many.id, { answer: 'go' });
    await worksIdle();
    expect((await readWork(db, ada, many.id)).state).toBe('done');
    expect(names().filter((n) => n === 'send_one')).toHaveLength(11);
    answers.list_rows = () => JSON.stringify({ rows: [] });
    expect((await go('Rien', steps)).state).toBe('done');
    answers.list_rows = () => JSON.stringify({ other: 1 });
    expect(await go('Trou', steps)).toMatchObject({ state: 'failed', detail: 'missing' });
  });

  it('W3, W4: a stop of the server starts again what reads, and never sends twice', async () => {
    const stopped = async (step: number, call: string | null) => {
      const view = await go('Coupé', [use('Lire', 'read_all'), use('Écrire', 'send_one'), use('Relire', 'read_all')]); // prettier-ignore
      await withSystem(db, async (c) => {
        await c.query(`update works set state = 'running', ended_at = null where id = $1`, [
          view.id,
        ]);
        await c.query('delete from work_units where work_id = $1 and step > $2', [view.id, step]);
        const unit = await c.query<{ id: string }>(
          `update work_units set state = 'running', result = null where work_id = $1 and step = $2 returning id`,
          [view.id, step],
        );
        if (call)
          await c.query(`update tool_calls set state = $2, result = 'parti' where unit_id = $1`, [
            unit.rows[0]!.id,
            call,
          ]);
        else await c.query('delete from tool_calls where unit_id = $1', [unit.rows[0]!.id]);
      });
      acted = [];
      (await startWorks(deps()))();
      await worksIdle();
      return readWork(db, ada, view.id);
    };
    expect((await stopped(0, 'running')).state).toBe('done');
    expect(names()).toEqual(['read_all', 'send_one', 'read_all']);
    // It had left and answered: taken as it is.
    expect((await stopped(1, 'done')).state).toBe('done');
    expect(names()).toEqual(['read_all']);
    // Never written down, so it never left.
    expect((await stopped(1, null)).state).toBe('done');
    expect(names()).toEqual(['send_one', 'read_all']);
    // Nobody can tell: the person is asked, and nothing goes meanwhile.
    const unsure = await stopped(1, 'running');
    expect([unsure.state, unsure.detail, names().length]).toEqual(['waiting', 'unsure', 0]);
    await decideWork(deps(), ada, unsure.id, { answer: 'done' });
    await worksIdle();
    expect(names()).toEqual(['read_all']);
  });

  it('W5: a step that asks waits for the yes, then the work goes on; a no stops it there', async () => {
    const steps = [use('Demander', 'ask_one'), use('Écrire', 'send_one')];
    const waiting = await go('Accord', steps);
    expect([waiting.state, waiting.detail, acted.length]).toEqual(['waiting', 'call', 0]);
    const stop = await startWorks(deps());
    const until = async (id: string) => {
      for (let i = 0; i < 100; i++) {
        await worksIdle();
        const now = await readWork(db, ada, id);
        if (!['waiting', 'running'].includes(now.state)) return now;
        await new Promise((r) => setTimeout(r, 20));
      }
      throw new Error('still not over');
    };
    await decideCall(db, tools, ada, waiting.steps[0]!.calls[0]!, true);
    expect((await until(waiting.id)).state).toBe('done');
    expect(names()).toEqual(['ask_one', 'send_one']);
    acted = [];
    const refused = await go('Refus', steps);
    await decideCall(db, tools, ada, refused.steps[0]!.calls[0]!, false);
    expect(await until(refused.id)).toMatchObject({ state: 'failed', detail: 'refused' });
    expect(acted).toEqual([]);
    stop();
    // Whatever its rights are, a step may ask.
    const asks = await go('Demande', [use('Écrire', 'send_one', {}, { asks: true })]);
    expect([asks.state, asks.detail, acted.length]).toEqual(['waiting', 'ask', 0]);
  });

  it('L5: at its limit it waits before doing more; a yes goes on, nothing twice (spec 105)', async () => {
    const most: number[] = [];
    const costly: Hands = {
      ...hands,
      act: async (d) => {
        most.push(d.work.most);
        if (d.step.name === 'Écrire' && d.work.most < 500_000)
          return { state: 'failed', detail: 'work_limit' };
        return hands.act(d);
      },
    };
    const { id } = await startWork({ ...deps(), hands: costly }, ada, space, { name: 'Cher', steps: [use('Lire', 'read_all'), use('Écrire', 'send_one')] }); // prettier-ignore
    await worksIdle();
    expect(await readWork(db, ada, id)).toMatchObject({ state: 'waiting', detail: 'limit' });
    expect(names()).toEqual(['read_all']);
    await decideWork({ ...deps(), hands: costly }, ada, id, { answer: 'go' });
    await worksIdle();
    expect((await readWork(db, ada, id)).state).toBe('done');
    expect(names()).toEqual(['read_all', 'send_one']);
    expect(most).toEqual([250_000, 250_000, 500_000]);
  });

  it('W6, W7: stopped, nothing more starts; what reads is tried three times, what sends once', async () => {
    answers.read_all = () => new Error('fermé');
    expect((await go('Lecture', [use('Lire', 'read_all')])).state).toBe('failed');
    expect(acted).toHaveLength(3);
    acted = [];
    answers.send_one = () => new Error('fermé');
    const failed = await go('Envoi', [use('Écrire', 'send_one'), use('Lire', 'read_all')]);
    expect([failed.state, names()]).toEqual(['failed', ['send_one']]);
    answers = {};
    await decideWork(deps(), ada, failed.id, { answer: 'again' });
    await worksIdle();
    expect((await readWork(db, ada, failed.id)).state).toBe('done');
    acted = [];
    let id = '';
    answers.read_all = () => {
      // Stopped while this very step is being done.
      void decideWork(deps(), ada, id, { answer: 'stop' });
      return 'ok';
    };
    const slow: Hands = { ...hands, act: async (d) => { const o = await hands.act(d); await new Promise((r) => setTimeout(r, 200)); return o; } }; // prettier-ignore
    id = randomUUID();
    const begun = await startWork({ ...deps(), hands: slow }, ada, space, { name: 'Arrêté', steps: [use('Lire', 'read_all'), use('Écrire', 'send_one')] }); // prettier-ignore
    id = begun.id;
    await worksIdle();
    expect((await readWork(db, ada, id)).state).toBe('stopped');
    expect(names()).toEqual(['read_all']);
    await expect(decideWork(deps(), ada, id, { answer: 'stop' })).rejects.toMatchObject({ code: 'work_over' }); // prettier-ignore
  });

  it('W8: some done and some not is never said done', async () => {
    answers.list_rows = () => JSON.stringify([{ n: 1 }, { n: 2 }]);
    answers.send_one = ({ n }) => (n === 2 ? new Error('non') : 'ok');
    const work = await go('Moitié', [use('Lire', 'list_rows'), use('Écrire', 'send_one', { n: '{item.n}' }, { each: '{1}' }), think('Dire', '{2}')]); // prettier-ignore
    expect([work.state, work.detail, work.steps[1]]).toMatchObject(['failed', 'partly', { state: 'partly', done: 1, of: 2 }]); // prettier-ignore
    // Again: only what is missing is sent, then what sums it up is thought again.
    acted = [];
    answers.send_one = () => 'ok';
    await decideWork(deps(), ada, work.id, { answer: 'again' });
    await worksIdle();
    expect((await readWork(db, ada, work.id)).state).toBe('done');
    expect(acted.map((a) => a.input)).toEqual([{ n: 2 }, { ask: '["ok","ok"]' }]);
  });

  it('W9: a work is its author’s alone; the same cause starts one', async () => {
    const mine = await go('À moi', [think('Penser', 'x')]);
    await expect(readWork(db, ben, mine.id)).rejects.toMatchObject({ code: 'work_not_found' });
    expect(await listWorks(db, ben)).toEqual([]);
    expect(await listWorks(db, ada)).toHaveLength(1);
    const once = () => startWork(deps(), ada, space, { name: 'Une fois', steps: [think('Penser', 'x')] }, { origin: 'routine', key: 'k1' }); // prettier-ignore
    await once();
    await expect(once()).rejects.toMatchObject({ code: 'work_already_started' });
    await worksIdle();
  });

  it('W10: who watches is answered when it moves', async () => {
    const view = await go('Veille', [use('Demander', 'ask_one')]);
    const from = Date.now();
    const seen = watchWork(db, ada, view.id, view.version, 5000);
    setTimeout(() => void decideWork(deps(), ada, view.id, { answer: 'stop' }), 150);
    expect((await seen).state).toBe('stopped');
    expect(Date.now() - from).toBeLessThan(3000);
  });
});
