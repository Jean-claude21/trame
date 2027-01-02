import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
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
import {
  acceptChange,
  ENTRIES_MIGRATIONS,
  onWrite,
  submitChange,
  undoChange,
} from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import {
  dated,
  listRoutines,
  ROUTINES_MIGRATIONS,
  runDue,
  type RoutineDeps,
} from '@trame/routines';
import {
  addTool,
  callTool,
  decideCall,
  patchTool,
  TOOLS_MIGRATIONS,
  type Tools,
} from '@trame/tools';
import { MAIL_MIGRATIONS } from '@trame/mail';
import {
  decideWork,
  listWorks,
  startWorks,
  WORKS_MIGRATIONS,
  worksIdle,
  type Hands,
  type WorksDeps,
} from '@trame/works';
import {
  becomes,
  buttonsOn,
  decideHeld,
  follows,
  heldFor,
  press,
  startRules,
  tryRule,
  type Rules,
  type RulesDeps,
  type Said,
  type Verdict,
} from './index.ts';

describe('the decisions of a rule (spec 104)', () => {
  const fields = [
    { key: 'n', label: 'n', kind: 'number' },
    { key: 'at', label: 'at', kind: 'date' },
  ];
  const over = { match: 'all' as const, rules: [{ field: 'n', op: 'gt' as const, value: 10 }] };
  it('R2: an entry wakes it when it comes to meet the conditions, not while it goes on meeting them', () => {
    const day = '2027-01-01';
    expect(becomes(null, { n: 12 }, fields, over, day)).toBe(true);
    expect(becomes({ n: 3 }, { n: 12 }, fields, over, day)).toBe(true);
    expect(becomes({ n: 11 }, { n: 12 }, fields, over, day)).toBe(false);
    expect(becomes({ n: 12 }, { n: 3 }, fields, over, day)).toBe(false);
    expect(becomes(null, { n: 12 }, fields, over, day, 'changed')).toBe(false);
    expect(becomes({ n: 1 }, { n: 2 }, fields, undefined, day)).toBe(true);
  });
  it('R8: never itself, three at most', () => {
    expect(follows([], 'a')).toBe(true);
    expect(follows(['a'], 'a')).toBe(false);
    expect(follows(['b', 'c'], 'a')).toBe(true);
    expect(follows(['b', 'c', 'd'], 'a')).toBe(false);
  });
  it('R3: days counted from today', () => {
    expect(dated({ match: 'all', rules: [{ field: 'at', op: 'lte', value: '{today-7}' }] }, '2027-01-03').rules[0]).toMatchObject({ value: '2026-12-27' }); // prettier-ignore
  });
});

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
describe.skipIf(!adminUrl)('rules, on a real database (spec 104)', () => {
  let test: TestDatabase;
  let db: Database;
  let ada: Account;
  let ben: Account;
  let space = '';
  let tool = '';
  let sent: Record<string, unknown>[] = [];
  let said: Said[] = [];
  let judged: string[] = [];
  let verdict: (title: string) => Verdict = () => 'yes';
  let broken = false;
  let rules: Rules | null = null;
  let quiet: (() => void)[] = [];
  const tools = {
    offered: [],
    vault: { seal: (s: string) => s, open: (s: string) => s },
    door: {
      actions: async () => [{ name: 'send_one', title: 'send', description: 'send', schema: {}, reads: false }], // prettier-ignore
      call: async (_: unknown, __: string, input: Record<string, unknown>) => {
        sent.push(input);
        return { text: broken ? 'no' : 'ok', failed: broken };
      },
    },
  } as unknown as Tools;
  const hands: Hands = {
    check: async (_, step) => ({ reads: step.use === 'think' }),
    act: async ({ account, spaceId, step, input, unit }) => {
      if (step.use === 'think') return { state: 'done', result: `dit : ${String(input.ask)}` };
      if (step.use === 'trame') {
        await submitChange(db, account, spaceId, { via: 'routine', ops: input.ops }, { unit });
        return { state: 'done', result: 'écrit' };
      }
      const answer = await callTool(db, tools, account, { tool, action: step.action, input }, { via: 'routine', spaceId, unit, ask: step.shown }); // prettier-ignore
      return answer.state === 'done'
        ? { state: 'done', result: answer.text }
        : answer.state === 'waiting'
          ? { state: 'waiting', callId: answer.id }
          : { state: 'failed', detail: answer.text };
    },
  };
  const works = {
    hands,
    told: async (w, who) => rules?.worked(w, who),
    spareMs: 0,
  } as WorksDeps;
  const deps = (): RulesDeps => ({
    db,
    works,
    publicUrl: 'https://t.test',
    judge: async ({ about }) => {
      judged.push(String(about.title));
      return verdict(String(about.title));
    },
    tell: async (_, __, s) => void said.push(s),
    onError: (e) => {
      throw e as Error;
    },
  });
  const write = async (ops: unknown[], who = ada) => submitChange(db, who, space, { via: 'console', ops }); // prettier-ignore
  const collection = async (name: string, fields: object[]) => {
    const made = await write([{ op: 'type.create', type: { name, fields: [{ key: 'title', label: 'Nom', kind: 'text' }, ...fields] } }]); // prettier-ignore
    return made.effects.find((e) => e.kind === 'type.created')!.id;
  };
  const entry = async (type: string, values: object) =>
    (await write([{ op: 'entry.create', type, values }])).effects[0]!.id;
  const send = (text: string) => ({ use: 'tool', name: 'Envoyer', tool: 'Atelier', action: 'send_one', input: { text } }); // prettier-ignore
  const make = async (when: object, what: object, on = true) => {
    const made = await write([{ op: 'routine.create', routine: { when, what: { kind: 'rule', level: 'alone', ...what }, where: 'email', timeZone: 'Europe/Paris' } }]); // prettier-ignore
    const id = made.effects[0]!.id;
    if (on) {
      await tryRule(deps(), ada, space, id);
      await write([{ op: 'routine.update', routine: id, values: { paused: false } }]);
    }
    return id;
  };
  const start = async () => {
    rules = await startRules(deps(), 30);
    quiet = [onWrite(rules.wrote), await startWorks(works)];
  };
  /** Until nothing moves: what a write wakes, and what that wakes in turn. */
  const calm = async () => {
    for (let i = 0; i < 4; i++) {
      await new Promise((r) => setTimeout(r, 60));
      await rules!.idle();
      await worksIdle();
    }
  };
  const routine = async (id: string) => (await listRoutines(db, ada, space)).find((r) => r.id === id)!; // prettier-ignore
  const texts = () => sent.map((s) => s.text);

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    works.db = db;
    await runMigrations(db, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS, SPACES_MIGRATIONS, STRUCTURE_MIGRATIONS, ENTRIES_MIGRATIONS, FILES_MIGRATIONS, ROUTINES_MIGRATIONS, TOOLS_MIGRATIONS, MAIL_MIGRATIONS, WORKS_MIGRATIONS]); // prettier-ignore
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
    await patchTool(db, tools, ada, tool, { actions: { send_one: { right: 'yes' } } });
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });
  beforeEach(async () => {
    sent = [];
    said = [];
    judged = [];
    verdict = () => 'yes';
    broken = false;
    await withSystem(db, (c) => c.query('delete from works; delete from routines; delete from mail_items')); // prettier-ignore
    await start();
  });
  afterEach(async () => {
    await calm();
    for (const end of quiet) end();
    rules?.stop();
  });

  it('R1, R2, R7: three lives, one engine; added or changed into it, each once', async () => {
    const lives = [
      await collection('Candidatures', [{ key: 'state', label: 'État', kind: 'choice', options: ['Envoyée', 'Entretien'] }]), // prettier-ignore
      await collection('Plantes', [{ key: 'state', label: 'État', kind: 'choice', options: ['Ça va', 'Soif'] }]), // prettier-ignore
      await collection('Élèves', [{ key: 'state', label: 'État', kind: 'choice', options: ['Inscrit', 'Absent'] }]), // prettier-ignore
    ];
    for (const [i, value] of ['Entretien', 'Soif', 'Absent'].entries())
      await make(
        { kind: 'event', on: 'entry', type: lives[i] },
        { name: value, if: { where: { rules: [{ field: 'state', op: 'any', value: [value] }] } }, steps: [send(`${value} : {0.title}`)] }, // prettier-ignore
      );
    await entry(lives[0]!, { title: 'Atelier Sud', state: 'Entretien' });
    const plant = await entry(lives[1]!, { title: 'Ficus', state: 'Ça va' });
    await entry(lives[2]!, { title: 'Noé', state: 'Inscrit' });
    await calm();
    expect(texts()).toEqual(['Entretien : Atelier Sud']);
    await write([{ op: 'entry.update', entry: plant, values: { state: 'Soif' } }]);
    await calm();
    // Still thirsty, its name changed: nothing new.
    await write([{ op: 'entry.update', entry: plant, values: { title: 'Ficus du salon' } }]);
    await calm();
    expect(texts()).toEqual(['Entretien : Atelier Sud', 'Soif : Ficus']);
  });

  it('R2, R8: the end of a routine wakes another; never itself, three at most', async () => {
    const type = await collection('Suite', []);
    const first = await make({ kind: 'event', on: 'entry', type }, { name: 'un', steps: [send('un')] }); // prettier-ignore
    const second = await make({ kind: 'event', on: 'routine', routine: first }, { name: 'deux', steps: [send('deux')] }); // prettier-ignore
    const third = await make({ kind: 'event', on: 'routine', routine: second }, { name: 'trois', steps: [send('trois')] }); // prettier-ignore
    await make({ kind: 'event', on: 'routine', routine: third }, { name: 'quatre', steps: [send('quatre')] }); // prettier-ignore
    await entry(type, { title: 'A' });
    await calm();
    await calm();
    expect(texts()).toEqual(['un', 'deux', 'trois']);
  });

  it('R8: what it writes never wakes it', async () => {
    const type = await collection('Miroir', []);
    await make(
      { kind: 'event', on: 'entry', type },
      { name: 'Copier', steps: [{ use: 'trame', name: 'Noter', gesture: 'remember', input: { ops: [{ op: 'entry.create', type, values: { title: 'copie de {0.title}' } }] } }] }, // prettier-ignore
    );
    await entry(type, { title: 'A' });
    await calm();
    await calm();
    expect(await listWorks(db, ada)).toHaveLength(1);
  });

  it('R2: a mail wakes it, by what it says', async () => {
    await make(
      { kind: 'event', on: 'mail' },
      { name: 'Répondre', if: { where: { rules: [{ field: 'from', op: 'contains', value: 'ecole' }] } }, steps: [send('{0.subject}')] }, // prettier-ignore
    );
    const mail = (from: string, subject: string) =>
      withSystem(db, (c) =>
        c.query(
          `insert into mail_items (account_id, space_id, tool_id, message_id, sender, subject, sent_at, kind)
           values ($1, $2, $3, $4, $5, $6, now(), 'know')`,
          [ada.id, space, tool, randomUUID(), from, subject],
        ),
      );
    await mail('info@ecole.test', 'Sortie de jeudi');
    await mail('pub@magasin.test', 'Soldes');
    rules!.mailed(ada.id);
    await calm();
    expect(texts()).toEqual(['Sortie de jeudi']);
  });

  it('R3: at its hour, each entry without news for a week, once', async () => {
    const type = await collection('Relances', [{ key: 'on', label: 'Le', kind: 'date' }]);
    const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
    const old = await entry(type, { title: 'Vieille', on: day(9) });
    await entry(type, { title: 'Récente', on: day(2) });
    const id = await make(
      { kind: 'daily', hour: 9 },
      { name: 'Relancer', of: type, if: { where: { rules: [{ field: 'on', op: 'lte', value: '{today-7}' }] } }, steps: [send('{0.title}')] }, // prettier-ignore
    );
    const hourly = { rule: rules!.hour } as unknown as RoutineDeps;
    const at = new Date((await routine(id)).nextRunAt!);
    await runDue(db, hourly, at);
    await calm();
    await runDue(db, hourly, new Date(at.getTime() + 86_400_000));
    await calm();
    expect(texts().filter((t) => t === 'Vieille')).toHaveLength(1);
    // Its date moved, then a week went by again: it is a new case.
    await write([{ op: 'entry.update', entry: old, values: { on: day(8) } }]);
    await runDue(db, hourly, new Date(at.getTime() + 2 * 86_400_000));
    await calm();
    expect(texts().filter((t) => t === 'Vieille')).toHaveLength(2);
  });

  it('R4: the AI judges only what the conditions let through; unsure asks', async () => {
    const type = await collection('Avis', [{ key: 'n', label: 'n', kind: 'number' }]);
    const id = await make(
      { kind: 'event', on: 'entry', type },
      { name: 'Lire', if: { where: { rules: [{ field: 'n', op: 'gt', value: 3 }] }, judged: 'Est-ce urgent ?' }, steps: [send('{0.title}')] }, // prettier-ignore
    );
    verdict = (t) => (t === 'oui' ? 'yes' : t === 'non' ? 'no' : 'unsure');
    for (const [title, n] of [['petit', 1], ['oui', 5], ['non', 6], ['peut-être', 7]] as const) await entry(type, { title, n }); // prettier-ignore
    await calm();
    expect(judged.toSorted()).toEqual(['non', 'oui', 'peut-être']);
    expect(texts()).toEqual(['oui']);
    expect((await heldFor(db, ada, space)).map((h) => [h.title, h.why])).toEqual([['peut-être', 'unsure']]); // prettier-ignore
    expect(said.find((s) => s.kind === 'held')).toMatchObject({ why: 'unsure', count: 1 });
    await expect(decideHeld(deps(), ben, space, id, { answer: 'go' })).rejects.toThrow();
    await decideHeld(deps(), ada, space, id, { answer: 'go' });
    await calm();
    expect(texts()).toEqual(['oui', 'peut-être']);
    expect(judged).toHaveLength(3);
  });

  it('R5: new, it does nothing; not turned on before its trial, which sends nothing', async () => {
    const type = await collection('Essai', []);
    await entry(type, { title: 'Avant' });
    const id = await make({ kind: 'event', on: 'entry', type }, { name: 'Dire', steps: [send('{0.title}')] }, false); // prettier-ignore
    expect((await routine(id)).paused).toBe(true);
    const on = () => write([{ op: 'routine.update', routine: id, values: { paused: false } }]);
    await expect(on()).rejects.toMatchObject({ code: 'rule_not_tried' });
    const trial = await tryRule(deps(), ada, space, id);
    expect(trial).toMatchObject({ days: 30, found: 1, cases: [{ title: 'Avant' }], steps: [{ does: 'sends' }] }); // prettier-ignore
    await on();
    await calm();
    // What was there before it was turned on is the past.
    expect(sent).toEqual([]);
    await write([{ op: 'routine.update', routine: id, values: { what: { kind: 'rule', name: 'Dire', level: 'alone', steps: [send('autre')] } } }]); // prettier-ignore
    expect((await routine(id)).paused).toBe(true);
    await expect(on()).rejects.toMatchObject({ code: 'rule_not_tried' });
  });

  it('R5: started by an assistant, it waits for the person’s yes', async () => {
    const type = await collection('Oui', []);
    const id = await make({ kind: 'event', on: 'entry', type }, { name: 'x', steps: [send('x')] }, false); // prettier-ignore
    await tryRule(deps(), ada, space, id);
    const change = await submitChange(db, ada, space, { via: 'chat', ops: [{ op: 'routine.update', routine: id, values: { paused: false } }] }); // prettier-ignore
    expect(change.state).toBe('proposed');
    await acceptChange(db, ada, space, change.id);
    expect((await routine(id)).paused).toBe(false);
  });

  it('R6, R10: asks, shows what leaves; ten agreements offer alone; wrong goes back', async () => {
    const type = await collection('Accord', []);
    const id = await make({ kind: 'event', on: 'entry', type }, { name: 'Écrire', level: 'ask', steps: [send('{0.title}')] }); // prettier-ignore
    const answer = async (title: string, yes: boolean) => {
      await entry(type, { title });
      await calm();
      const [work] = await listWorks(db, ada, { open: true });
      const call = work!.steps[0]!.calls[0]!;
      expect(texts()).not.toContain(title);
      await decideCall(db, tools, ada, call, yes);
      await calm();
    };
    await answer('une', true);
    expect(texts()).toEqual(['une']);
    expect((await routine(id)).trust).toBe(1);
    await withSystem(db, (c) => c.query('update routines set trust = 9 where id = $1', [id]));
    await answer('dix', true);
    expect(said.at(-1)).toMatchObject({ kind: 'trusted' });
    await write([{ op: 'routine.update', routine: id, values: { what: { kind: 'rule', name: 'Écrire', level: 'alone', steps: [send('{0.title}')] } } }]); // prettier-ignore
    expect((await routine(id)).paused).toBe(false);
    await entry(type, { title: 'seule' });
    await calm();
    expect(texts()).toContain('seule');
    broken = true;
    await entry(type, { title: 'ratée' });
    await calm();
    expect(await routine(id)).toMatchObject({ trust: 0, what: { level: 'ask' } });
  });

  it('D7 (spec 115): alone, it says what will leave; stopped, it asks from then on', async () => {
    const type = await collection('Délai', []);
    const id = await make({ kind: 'event', on: 'entry', type }, { name: 'Écrire', steps: [send('{0.title}')] }); // prettier-ignore
    works.spareMs = 60_000;
    await entry(type, { title: 'à arrêter' });
    await calm();
    works.spareMs = 0;
    expect(said.at(-1)).toMatchObject({ kind: 'soon', name: 'Écrire' });
    const [work] = await listWorks(db, ada, { open: true });
    expect(work!.leaves!.what).toEqual([{ text: 'à arrêter' }]);
    await decideWork(works, ada, work!.id, { answer: 'stop' });
    await calm();
    expect(texts()).toEqual([]);
    expect((await routine(id)).what).toMatchObject({ level: 'ask' });
  });

  it('R10: what the person undoes takes back the right to do it alone', async () => {
    const type = await collection('Défaire', []);
    const other = await collection('Copies', []);
    const id = await make(
      { kind: 'event', on: 'entry', type },
      { name: 'Copier', steps: [{ use: 'trame', name: 'Noter', gesture: 'remember', input: { ops: [{ op: 'entry.create', type: other, values: { title: '{0.title}' } }] } }] }, // prettier-ignore
    );
    await entry(type, { title: 'A' });
    await calm();
    const change = (await withSystem(db, (c) => c.query<{ id: string }>('select id from changes where unit_id is not null order by created_at desc limit 1'))).rows[0]!; // prettier-ignore
    await undoChange(db, ada, space, change.id);
    await calm();
    expect((await routine(id)).what).toMatchObject({ level: 'ask' });
  });

  it('R9: more than ten at once waits; over the limit of the day too', async () => {
    const type = await collection('Beaucoup', []);
    const id = await make({ kind: 'event', on: 'entry', type }, { name: 'x', perDay: 2, steps: [send('{0.title}')] }); // prettier-ignore
    await write(Array.from({ length: 12 }, (_, i) => ({ op: 'entry.create', type, values: { title: `n${i}` } }))); // prettier-ignore
    await calm();
    expect(sent).toEqual([]);
    expect(await heldFor(db, ada)).toHaveLength(12);
    await decideHeld(deps(), ada, space, id, { answer: 'leave' });
    // One after the other: which of them is third is what the limit is about.
    for (const title of ['a', 'b', 'c']) {
      await entry(type, { title });
      await calm();
    }
    expect(texts()).toEqual(['a', 'b']);
    expect((await heldFor(db, ada)).map((h) => [h.title, h.why])).toEqual([['c', 'limit']]);
    // One’s own alone.
    expect(await heldFor(db, ben)).toEqual([]);
  });

  it('R7: what happened while the server was stopped is done once at its start', async () => {
    const type = await collection('Arrêt', []);
    await make({ kind: 'event', on: 'entry', type }, { name: 'x', steps: [send('{0.title}')] });
    await entry(type, { title: 'avant' });
    await calm();
    for (const end of quiet) end();
    rules!.stop();
    await entry(type, { title: 'pendant' });
    await start();
    await calm();
    for (const end of quiet) end();
    rules!.stop();
    await start();
    await calm();
    expect(texts()).toEqual(['avant', 'pendant']);
  });

  it('a rule that could not go to its end is refused, and says what would be right', async () => {
    const type = await collection('Faux', []);
    const when = { kind: 'event', on: 'entry', type };
    await expect(make(when, { name: 'x', steps: [send('{0.nope}')] })).rejects.toMatchObject({ details: { expected: expect.arrayContaining(['title', 'added_on']) } }); // prettier-ignore
    await expect(make(when, { name: 'x', if: { where: { rules: [{ field: 'nope', op: 'is', value: 'x' }] } }, steps: [send('x')] })).rejects.toMatchObject({ code: 'invalid_routine' }); // prettier-ignore
    await expect(make({ kind: 'event', on: 'entry' }, { name: 'x', steps: [send('x')] })).rejects.toThrow(); // prettier-ignore
  });

  it('spec 111, C6, C7, C8: a button shows where it holds, works once, within its limit, and asks before it sends', async () => {
    const type = await collection('Colis', [{ key: 'state', label: 'État', kind: 'choice', options: ['Ici', 'Parti'] }]); // prettier-ignore
    const where = { rules: [{ field: 'state', op: 'any', value: ['Ici'] }] };
    const at = { kind: 'event', on: 'press', type };
    const move = { use: 'trame', name: 'Le noter', gesture: 'remember', input: { ops: [{ op: 'entry.update', entry: '{0.id}', values: { state: 'Parti' } }] } }; // prettier-ignore
    const id = await make(at, { name: 'Expédié', if: { where }, perDay: 2, steps: [move, send('Parti : {0.title}')] }, false); // prettier-ignore
    expect((await routine(id)).paused).toBe(false);
    const [a, b, c] = [await entry(type, { title: 'Un', state: 'Ici' }), await entry(type, { title: 'Deux', state: 'Ici' }), await entry(type, { title: 'Trois', state: 'Ici' })]; // prettier-ignore
    const gone = await entry(type, { title: 'Loin', state: 'Parti' });
    expect(await buttonsOn(deps(), ada, space, a)).toEqual([{ id, name: 'Expédié' }]);
    expect(await buttonsOn(deps(), ada, space, gone)).toEqual([]);
    await expect(press(deps(), ada, space, id, { entry: gone })).rejects.toMatchObject({ code: 'button_not_here' }); // prettier-ignore
    await expect(press(deps(), ben, space, id, { entry: a })).rejects.toMatchObject({
      status: 404,
    });
    const both = await Promise.allSettled([
      press(deps(), ada, space, id, { entry: a }),
      press(deps(), ada, space, id, { entry: a }),
    ]);
    await calm();
    const works = both.flatMap((r) => (r.status === 'fulfilled' ? [r.value.work] : []));
    expect(new Set(works).size).toBe(1);
    expect(texts()).toEqual(['Parti : Un']);
    expect(await buttonsOn(deps(), ada, space, a)).toEqual([]);
    // Its level as left out: what leaves is shown first.
    await write([{ op: 'routine.update', routine: id, values: { what: { kind: 'rule', name: 'Expédié', if: { where }, perDay: 2, steps: [move, send('Parti : {0.title}')] } } }]); // prettier-ignore
    expect((await routine(id)).paused).toBe(false);
    await press(deps(), ada, space, id, { entry: b });
    await calm();
    expect(texts()).toEqual(['Parti : Un']);
    expect((await listWorks(db, ada, {})).some((w) => w.state === 'waiting')).toBe(true);
    await expect(press(deps(), ada, space, id, { entry: c })).rejects.toMatchObject({ code: 'button_limit' }); // prettier-ignore
    const asked = await submitChange(db, ada, space, { via: 'chat', ops: [{ op: 'routine.create', routine: { when: at, what: { kind: 'rule', name: 'Autre', steps: [move] }, where: 'email', timeZone: 'Europe/Paris' } }] }); // prettier-ignore
    expect(asked.state).toBe('proposed');
  });

  it('R1 (spec 127): what woke it is written as a person would, in a sentence', async () => {
    const friends = await collection('Fournisseurs', []);
    const ink = await entry(friends, { title: 'Encre & Cie' });
    const type = await collection('Achats', [{ key: 'cost', label: 'Coût', kind: 'money' }, { key: 'from', label: 'Chez', kind: 'link', target: friends }]); // prettier-ignore
    await make({ kind: 'event', on: 'entry', type }, { name: 'Dire', steps: [send('{0.title} : {0.cost}, {0.from}, {0.cost.amount}')] }); // prettier-ignore
    await entry(type, { title: 'Papier', cost: { amount: '1150.00', currency: 'EUR' }, from: ink });
    await calm();
    expect(texts().map((t) => String(t).replace(/\s/g, ' '))).toEqual(['Papier : 1 150,00 €, Encre & Cie, 1150.00']); // prettier-ignore
  });
});
