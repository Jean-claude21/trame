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
import { readStructure, STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ENTRIES_MIGRATIONS, submitChange } from '@trame/entries';
import { FILES_MIGRATIONS, type LocalStore } from '@trame/files';
import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { ACCESS_MIGRATIONS } from '@trame/access';
import { callTool, CONNECTOR_MIGRATIONS, type ConnectorDeps } from '@trame/connector';
import { TOOLS_MIGRATIONS } from '@trame/tools';
import { UNDERSTANDING_MIGRATIONS } from '@trame/understanding';
import { PLANS_MIGRATIONS } from '@trame/plans';
import {
  changeRule,
  dropRule,
  judgeUse,
  learnRule,
  listRules,
  readLearnt,
  SKILLS_MIGRATIONS,
  takeNoticed,
} from '@trame/skills';
import { readTalk } from './talks.ts';
import { talk } from './application.ts';
import type { AssistantDeps } from './turn.ts';
import type { TalkEvent } from './domain.ts';
import { ASSISTANT_MIGRATIONS, weighOf } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
type Args = Record<string, unknown>;
type Step = { text?: string; calls?: [string, Args][] };

describe.skipIf(!adminUrl)('learned from corrections (spec 108)', () => {
  let test: TestDatabase;
  let db: Database;
  let ada: Account;
  let ben: Account;
  let space = '';
  let steps: Step[] = [];
  /** What the AI answers when it reads alone, by gesture; absent, it fails. */
  let reads: Record<string, Args[]> = {};
  const asked: { instructions: string; items: unknown; tools: string[] }[] = [];
  const drive = new Map<string, Uint8Array>();
  const local: LocalStore = {
    put: async ({ name, bytes }) => (drive.set(name, bytes), { ref: name, link: '' }),
    get: async (ref) => drive.get(ref) ?? null,
  };
  let deps: AssistantDeps;
  let connector: ConnectorDeps;
  const from = async (name: string, args: Args, who: Args = {}) => {
    const r = await callTool(
      connector,
      { id: ada.id, email: ada.email, client: 'Claude', access: 'edit', ...who } as never,
      name,
      { space, ...args },
    );
    return r.content.map((c) => c.text).join('\n');
  };
  const say = async (text: string, id?: string) => {
    const events: TalkEvent[] = [];
    await talk(
      deps,
      ada,
      space,
      { text, timeZone: 'Europe/Paris', ...(id ? { talk: id } : {}) },
      (e) => events.push(e),
    );
    return events as (TalkEvent & Args)[];
  };
  const followedIn = (events: Args[]) =>
    events.map((e) => e.shown as Args | undefined).find((s) => s?.kind === 'followed');
  const draw = (body: string): [string, Args] => [
    'draw',
    { id: 'doc', visual: { kind: 'document', title: 'Lettre', body } },
  ];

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
      TOOLS_MIGRATIONS,
      CONNECTOR_MIGRATIONS,
      UNDERSTANDING_MIGRATIONS,
      PLANS_MIGRATIONS,
      ASSISTANT_MIGRATIONS,
      SKILLS_MIGRATIONS,
    ]);
    const join = async (email: string) =>
      (
        await signUp(
          db,
          {
            email,
            password: 'un-mot-de-passe-long',
            confirm: 'un-mot-de-passe-long',
            terms: true,
            locale: 'fr',
          },
          { mailer: { send: async () => {} }, publicUrl: 'https://t.test' } as never,
        )
      ).account;
    ada = await join('ada@example.com');
    ben = await join('ben@example.com');
    space = (await listSpaces(db, ada))[0]!.id;
    await listSpaces(db, ben);
    connector = {
      db,
      originals: { kind: 'local', local },
      publicUrl: 'https://t.test',
      weigh: weighOf(() => deps),
    };
    deps = {
      db,
      brain: {
        look: async () => ({ text: '', cost: 0 }),
        think: async (ask) => {
          const names = ask.tools.map((t) => t.name);
          asked.push({ instructions: ask.instructions, items: [...ask.items], tools: names });
          const alone = names.length === 1 ? names[0]! : null;
          if (alone === 'weigh' || alone === 'check') {
            const args = reads[alone]?.shift();
            if (!args) throw new Error('away');
            const calls = [{ id: 'r', name: alone, args }];
            return { text: '', calls, kept: [], cost: 10 };
          }
          const step = steps.shift() ?? { text: 'fini' };
          if (step.text) ask.onText?.(step.text);
          const calls = (step.calls ?? []).map(([name, args], i) => ({ id: `c${i}`, name, args }));
          return { text: step.text ?? '', calls, kept: [], cost: 1000 };
        },
      },
      voice: null,
      connector,
      tools: {} as never,
      dailyLimit: 1_000_000_000,
    };
  }, 40_000);
  beforeEach(async () => {
    steps = [];
    reads = {};
    asked.length = 0;
    await withSystem(db, (c) =>
      c.query('truncate skill_rules, skill_uses, skill_noticed, assistant_days'),
    );
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('L1 L2 L3 L16: learnt by the gesture, on the right skill, and read with it from then on', async () => {
    expect(await from('habit', { skill: 'Rédiger', learn: 'Trois paragraphes au plus' })).toContain(
      'Remembered on the skill Rédiger',
    );
    await from('habit', { skill: 'write', learn: 'Tutoyer', about: 'Awa' });
    const read = await from('skill', { skill: 'write' });
    expect(read).toContain('Trois paragraphes au plus');
    expect(read).toMatch(/Only when it is about Awa:\n- Tutoyer/);
    expect(await from('skill', { skill: 'sum_up' })).not.toContain('paragraphes');
    expect(await from('skill', { skill: 'compare' })).toContain('comparer');
    // Where things go stays a habit, read at every turn.
    expect(await from('habit', { skill: 'file', learn: 'Les reçus vont dans Argent' })).toContain(
      'Remembered',
    );
    expect(await listRules(db, ada, space, 'file')).toEqual([]);
    expect(await from('habit', { skill: 'nothing like it', learn: 'x' })).not.toContain(
      'Remembered',
    );
  });

  it('L5 L6: said again it is counted; against another, nothing is kept before the choice', async () => {
    const d = { db, weigh: connector.weigh };
    const first = await learnRule(d, ada, space, {
      skill: 'write',
      text: 'Trois paragraphes au plus',
    });
    const again = await learnRule(d, ada, space, {
      skill: 'write',
      text: 'trois paragraphes au plus.',
    });
    expect(again).toMatchObject({ known: true, rule: { id: first.rule.id, again: 1 } });
    reads.weigh = [{ same: 1, against: 0, unlike: [] }];
    const other = await learnRule(d, ada, space, { skill: 'write', text: 'Jamais plus de 3 §' });
    expect(other).toMatchObject({ known: true, rule: { id: first.rule.id, again: 2 } });
    reads.weigh = [{ same: 0, against: 1, unlike: [] }];
    const no = await from('habit', { skill: 'write', learn: 'Toujours une page entière' });
    expect(no).toContain('Not kept');
    expect(no).toContain(first.rule.id);
    expect(await listRules(db, ada, space, 'write')).toHaveLength(1);
    await from('habit', {
      skill: 'write',
      learn: 'Toujours une page entière',
      instead: first.rule.id,
    });
    expect(await listRules(db, ada, space, 'write')).toMatchObject([
      { id: first.rule.id, text: 'Toujours une page entière', was: 'Jamais plus de 3 §' },
    ]);
  });

  it('L7: off, back, rewritten, removed', async () => {
    const { rule } = await learnRule({ db }, ada, space, { skill: 'write', text: 'Court' });
    await changeRule(db, ada, space, rule.id, { active: false });
    expect(await from('skill', { skill: 'write' })).not.toContain('- Court');
    await changeRule(db, ada, space, rule.id, { active: true, text: 'Très court' });
    expect(await from('skill', { skill: 'write' })).toContain('- Très court');
    expect(await changeRule(db, ada, space, rule.id, { back: true })).toMatchObject({
      text: 'Court',
      was: 'Très court',
    });
    await from('habit', { rule: rule.id, forget: true });
    expect(await listRules(db, ada, space)).toEqual([]);
  });

  it('L8: its author’s alone, unless given to the space; another space never sees it', async () => {
    await learnRule({ db }, ada, space, { skill: 'write', text: 'À moi' });
    await learnRule({ db }, ada, space, { skill: 'write', text: 'À tous', shared: true });
    await expect(listRules(db, ben, space)).rejects.toMatchObject({ code: 'space_not_found' });
    await withSystem(db, (c) =>
      c.query("insert into members (space_id, account_id, role) values ($1, $2, 'read')", [
        space,
        ben.id,
      ]),
    );
    const seen = await listRules(db, ben, space);
    expect(seen).toMatchObject([{ text: 'À tous', mine: false }]);
    await expect(dropRule(db, ben, space, seen[0]!.id)).rejects.toMatchObject({
      code: 'rule_not_found',
    });
    await expect(
      learnRule({ db }, ben, space, { skill: 'write', text: 'De ben', shared: true }),
    ).rejects.toMatchObject({ code: 'forbidden' });
    // An access that only reads teaches nothing.
    expect(await from('habit', { skill: 'write', learn: 'Non' }, { access: 'read' })).toContain(
      'only reads',
    );
  });

  it('L9: the same detail corrected by hand twice is brought up once', async () => {
    const { types } = await readStructure(db, ada, space);
    const alone = (f: { kind: string; required?: boolean | undefined }) =>
      f.kind === 'text' && f.required !== false;
    const type = types.find((t) => t.fields.filter((f) => f.required !== false).length <= 1)!;
    const field = type.fields.find(alone)!;
    const write = async (i: number) => {
      const made = await submitChange(db, ada, space, {
        ops: [{ op: 'entry.create', type: type.id, values: { [field.key]: `Mot ${i}` } }],
        via: 'chat',
      } as never);
      const id = (made.effects[0] as { id: string }).id;
      await submitChange(db, ada, space, {
        ops: [{ op: 'entry.update', entry: id, values: { [field.key]: `Autre ${i}` } }],
        via: 'console',
      } as never);
    };
    await write(1);
    expect(await takeNoticed(db, ada, space)).toEqual([]);
    await write(2);
    expect(await takeNoticed(db, ada, space)).toMatchObject([
      { type: type.name, field: field.label, times: 2, from: 'Mot 2', to: 'Autre 2' },
    ]);
    expect(await takeNoticed(db, ada, space)).toEqual([]);
  });

  it('L10 L13: a document with a hole is put right before it is shown, then judged', async () => {
    const good = `# Lettre\n\n${'Je vous écris pour ce poste. '.repeat(20)}`;
    reads.check = [{ faults: [] }, { faults: [] }];
    steps = [
      { calls: [['skill', { skill: 'write' }]] },
      { calls: [draw(`${good}\n\nCordialement, [Votre nom]`)] },
      { calls: [draw(good)] },
      { text: 'Voici.' },
    ];
    const events = await say('Écris une lettre');
    const drawn = events.filter((e) => (e.shown as Args)?.kind === 'visual');
    expect(drawn).toHaveLength(1);
    expect(JSON.stringify(drawn)).not.toContain('Votre nom');
    expect(JSON.stringify(asked.at(-1)!.items)).toContain('Not shown yet');
    const use = followedIn(events)!;
    expect(use).toMatchObject({ skill: 'write', name: 'Rédiger', faults: [] });
    await judgeUse(db, ada, use.id as string, true);
    await expect(judgeUse(db, ben, use.id as string, false)).rejects.toMatchObject({
      code: 'use_not_found',
    });
    const said = await readTalk(db, ada, events[0]!.id as string);
    expect(said.at(-1)!.shown.find((s) => s.kind === 'followed')).toMatchObject({
      state: 'accepted',
    });
    const { measure } = (await readLearnt(db, ada, space)).write!;
    expect(measure).toMatchObject({ times: 1, accepted: 1, corrected: 0 });
    expect(measure!.cost).toBeGreaterThan(0);
  });

  it('L11: still wrong after one return, it is shown and said, never a second return', async () => {
    const body = `# Lettre\n\n${'Je vous écris pour ce poste. '.repeat(20)}`;
    reads.check = [{ faults: ['Il manque la date'] }, { faults: ['Il manque la date'] }];
    steps = [
      { calls: [['skill', { skill: 'write' }]] },
      { calls: [draw(body)] },
      { calls: [draw(body)] },
      { text: 'Voici.' },
    ];
    const events = await say('Écris une lettre datée');
    expect(events.filter((e) => (e.shown as Args)?.kind === 'visual')).toHaveLength(1);
    expect(followedIn(events)).toMatchObject({ faults: ['Il manque la date'] });
    expect(JSON.stringify(asked.at(-1)!.items)).toContain('still wrong');
  });

  it('a question back is not a work to judge', async () => {
    steps = [
      { calls: [['skill', { skill: 'write' }]] },
      { text: `${'Il me manque une chose pour écrire. '.repeat(4)}À qui est-elle adressée ?` },
    ];
    expect(followedIn(await say('Écris une lettre'))).toBeUndefined();
  });

  it('L12: without an AI to check, the code checks alone and the document shows', async () => {
    const body = `# Lettre\n\n${'Je vous écris pour ce poste. '.repeat(20)}`;
    steps = [{ calls: [draw(body)] }, { text: 'Voici.' }];
    const events = await say('Écris une lettre');
    expect(events.filter((e) => (e.shown as Args)?.kind === 'visual')).toHaveLength(1);
    expect(events.some((e) => e.type === 'error')).toBe(false);
  });

  it('a written answer that breaks a rule is rewritten once in its place; a past work tries a new rule', async () => {
    await learnRule({ db }, ada, space, { skill: 'sum_up', text: 'Finir par la date' });
    const long = 'Le contrat court douze mois et se renouvelle seul. '.repeat(5).trim();
    reads.check = [{ faults: ['La date manque à la fin'] }, { faults: [] }];
    steps = [
      { calls: [['skill', { skill: 'sum_up' }]] },
      { text: long },
      { text: `${long} Date : le 3 mars.` },
    ];
    const events = await say('Résume ce contrat');
    expect(events.find((e) => e.type === 'mended')).toMatchObject({
      to: `${long} Date : le 3 mars.`,
    });
    const said = await readTalk(db, ada, events[0]!.id as string);
    expect(said.at(-1)!.text).toContain('le 3 mars');
    expect(followedIn(events)).toMatchObject({ faults: [] });
    reads.weigh = [{ same: 0, against: 0, unlike: [1] }];
    expect(await from('habit', { skill: 'sum_up', learn: 'En trois points' })).toContain(
      '1 of their last 1 works did otherwise',
    );
    // The correction marks the work it came from.
    expect((await readLearnt(db, ada, space)).sum_up!.measure).toMatchObject({ corrected: 1 });
  });

  it('L4 L14: the instructions teach the reach, and that only the person teaches', async () => {
    await say('Bonjour');
    const said = asked[0]!.instructions;
    expect(said).toContain('« This time »');
    expect(said).toContain('Only the person teaches');
  });
});
