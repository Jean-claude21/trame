import { mkdtemp, rm } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
import { listSpaces, SPACES_MIGRATIONS } from '@trame/spaces';
import { STRUCTURE_MIGRATIONS } from '@trame/structure';
import {
  acceptChange,
  ENTRIES_MIGRATIONS,
  listEntries,
  submitChange,
  undoChange,
} from '@trame/entries';
import { dropFile, FILES_MIGRATIONS, type Originals } from '@trame/files';
import {
  listRoutines,
  ROUTINES_MIGRATIONS,
  runDue,
  runRoutineNow,
  type RoutineDeps,
} from '@trame/routines';
import { addTool, TOOLS_MIGRATIONS, type Tools } from '@trame/tools';
import { localFiles } from '@trame/adapter-local-files';
import { serve, SERVICES_MIGRATIONS, tryService, type ServicesDeps } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const row = (id: string, more: Json = {}) => ({
  id,
  name: `Ligne ${id}`,
  owner: { name: 'Acme' },
  url: `https://www.site.test/${id}?utm_source=feed`,
  views: 10,
  ...more,
});

describe.skipIf(!adminUrl)('services at work (spec 092)', () => {
  let test: TestDatabase;
  let db: Database;
  let dir = '';
  let ada: Account;
  let ben: Account;
  let space = '';
  let list = '';
  let tool = '';
  let deps: ServicesDeps;
  let routineDeps: RoutineDeps;
  let answer: unknown = {};
  let broken = false;
  const sent: { action: string; input: Json }[] = [];
  const mails: { to: string; subject: string; text: string }[] = [];

  const apply = (ops: unknown[], more: Json = {}, who = ada) =>
    submitChange(db, who, space, { via: 'console', ops, ...more } as never);
  const rows = async () => await listEntries(db, ada, space, { type: list });
  const bring = (more: Json = {}) => ({
    when: { kind: 'daily', hour: 8 },
    what: {
      kind: 'bring',
      name: 'Nouveautés du site',
      tool,
      action: 'look',
      input: { since: '{last}' },
      map: { title: 'name', owner: 'owner.name', link: 'url', views: 'views' },
      type: list,
      ...more,
    },
  });
  const plan = async (routine: Json) => {
    const change = await apply([{ op: 'routine.create', routine }]);
    return (change.effects[0] as Json).id as string;
  };
  const run = (id: string, who = ada) => runRoutineNow(db, routineDeps, who, space, id);

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    dir = await mkdtemp(join(tmpdir(), 'trame-services-'));
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      ENTRIES_MIGRATIONS,
      FILES_MIGRATIONS,
      ROUTINES_MIGRATIONS,
      TOOLS_MIGRATIONS,
      SERVICES_MIGRATIONS,
    ]);
    const password = 'un-mot-de-passe-long';
    const join2 = async (email: string) =>
      (
        await signUp(db, { email, password, confirm: password, terms: true, locale: 'fr' }, {
          mailer: { send: async () => {} },
          publicUrl: 'https://t.test',
        } as never)
      ).account;
    ada = await join2('ada@example.com');
    ben = await join2('ben@example.com');
    space = (await listSpaces(db, ada))[0]!.id;
    await withSystem(db, (c) =>
      c.query('insert into members (space_id, account_id, role) values ($1, $2, $3)', [
        space,
        ben.id,
        'edit',
      ]),
    );
    const originals: Originals = { kind: 'local', local: localFiles(dir) } as never;
    const tools: Tools = {
      door: {
        actions: async () =>
          [
            ['look', true],
            ['send', false],
          ].map(([name, reads]) => ({
            name,
            title: name,
            description: '',
            schema: { type: 'object' },
            reads,
          })) as never,
        call: async (_link: unknown, action: string, input: Json) => {
          if (broken) throw Object.assign(new Error(), { reason: 'unreachable' });
          sent.push({ action, input });
          return { text: JSON.stringify(answer), failed: false };
        },
      } as never,
      vault: createVault(randomBytes(32).toString('base64')),
      offered: [],
    };
    deps = { db, tools, originals };
    routineDeps = {
      mailer: { send: async (mail) => void mails.push(mail as never) },
      publicUrl: 'https://t.test',
      serve: (work) => serve(deps, work),
    } as RoutineDeps;
    tool = (
      await addTool(db, tools, ada, {
        name: 'Mon service',
        address: 'https://service.test/mcp',
        auth: 'none',
      } as never)
    ).id;
    const made = await apply([
      {
        op: 'type.create',
        type: {
          name: 'Fiches',
          fields: [
            { key: 'title', label: 'Nom', kind: 'text' },
            { key: 'owner', label: 'Qui', kind: 'text' },
            { key: 'link', label: 'Lien', kind: 'text' },
            { key: 'views', label: 'Vues', kind: 'number' },
            { key: 'state', label: 'État', kind: 'choice', options: ['Nouveau', 'Fait'] },
          ],
        },
      },
    ]);
    list = (made.effects[0] as Json).id;
  }, 60_000);
  beforeEach(() => {
    sent.length = 0;
    mails.length = 0;
    broken = false;
  });
  afterAll(async () => {
    await db?.end?.();
    await test?.drop?.();
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  it('C1–C5, C7: brings each row once, follows only what was chosen, asks when it looks the same', async () => {
    answer = { data: [row('a'), row('b'), { id: 'x', owner: { name: 'Sans nom' } }] };
    const id = await plan(
      bring({ set: { state: 'Nouveau' }, follow: ['views'], same: ['title', 'owner'] }),
    );
    expect(await run(id)).toMatchObject({ state: 'sent' });
    expect(sent[0]!.input.since).toMatch(/^\d{4}-\d\d-\d\d$/);
    let now = await rows();
    expect(now).toHaveLength(2);
    expect(now.find((e) => e.values.title === 'Ligne a')!.values).toMatchObject({
      owner: 'Acme',
      views: 10,
      state: 'Nouveau',
    });
    // The person works on one, and removes the other.
    const mine = now.find((e) => e.values.title === 'Ligne a')!.id;
    await apply([
      { op: 'entry.update', entry: mine, values: { title: 'Mon nom', state: 'Fait' } },
      { op: 'entry.delete', entry: now.find((e) => e.id !== mine)!.id },
    ]);
    answer = {
      data: [row('a', { views: 25 }), row('b'), row('c'), row('d', { name: 'mon  NOM' })],
    };
    expect(await run(id)).toMatchObject({ state: 'sent' });
    now = await rows();
    expect(now.find((e) => e.id === mine)!.values).toMatchObject({
      title: 'Mon nom',
      state: 'Fait',
      views: 25,
    });
    expect(now.map((e) => e.values.title).sort()).toEqual(['Ligne c', 'Mon nom']);
    const waiting = await withSystem(db, (c) =>
      c.query(`select ops from changes where space_id = $1 and state = 'proposed'`, [space]),
    );
    expect(waiting.rows).toHaveLength(1);
    expect((waiting.rows[0] as Json).ops[0].values.title).toBe('mon NOM');
    // Nothing new: nothing written, nothing asked again.
    expect(await run(id)).toMatchObject({ state: 'nothing' });
    expect(await rows()).toHaveLength(2);
  });

  it('C7: undone in one go, and may come again', async () => {
    answer = { data: [row('u1'), row('u2')] };
    const id = await plan(bring());
    await run(id);
    const change = await withSystem(
      db,
      async (c) =>
        (
          await c.query<{ id: string; via: string }>(
            `select id, via from changes where space_id = $1 and via = 'routine' order by created_at desc limit 1`,
            [space],
          )
        ).rows[0]!,
    );
    const before = (await rows()).length;
    await undoChange(db, ada, space, change.id);
    expect(await rows()).toHaveLength(before - 2);
    await run(id);
    expect(await rows()).toHaveLength(before);
  });

  it('C3: two runs at once write each row once', async () => {
    answer = { data: [row('p1'), row('p2')] };
    const [one, two] = [await plan(bring()), await plan(bring())];
    await Promise.all([run(one), run(two)]);
    const titles = (await rows()).map((e) => e.values.title);
    expect(titles.filter((t) => t === 'Ligne p1')).toHaveLength(1);
  });

  it('C6: without a collection, rows wait in the quick notes', async () => {
    answer = [row('n1')];
    const id = await plan(bring({ type: undefined, map: { Nom: 'name', Qui: 'owner.name' } }));
    await run(id);
    const capture = (await listSpaces(db, ada))[0]!.captureTypeId!;
    const notes = await listEntries(db, ada, space, { type: capture });
    expect(JSON.stringify(notes.map((n) => n.values))).toContain('Ligne n1');
  });

  it('C8: a service that does not answer, or is refused, writes nothing and says why', async () => {
    answer = { data: [row('z')] };
    const id = await plan(bring());
    const before = (await rows()).length;
    broken = true;
    expect(await run(id)).toEqual({ state: 'failed', detail: 'service_unreachable' });
    broken = false;
    await withSystem(db, (c) => c.query('update tools set paused = true where id = $1', [tool]));
    expect(await run(id)).toMatchObject({ state: 'failed', detail: 'tool_paused' });
    await withSystem(db, (c) => c.query('update tools set paused = false where id = $1', [tool]));
    expect(await rows()).toHaveLength(before);
  });

  it('C9, C10: leaves at its hour, once, with its file; the entry follows only then', async () => {
    const entry = (
      (await apply([{ op: 'entry.create', type: list, values: { title: 'À envoyer' } }]))
        .effects[0] as Json
    ).id;
    const up = (await dropFile(db, deps.originals, ada, space, {
      name: 'lettre.txt',
      mime: 'text/plain',
      bytes: Buffer.from('Bonjour'),
    })) as Json;
    const file = ((await apply([{ op: 'file.add', upload: up.upload }])).effects[0] as Json).id;
    const act = {
      when: { kind: 'moments', moments: [{ at: '2030-01-10T09:00' }] },
      what: {
        kind: 'act',
        name: 'Envoyer la lettre',
        tool,
        action: 'send',
        input: {
          to: 'someone@example.com',
          files: [{ data: `{file:${file}:content}`, as: `{file:${file}:name}` }],
        },
        after: { entry, values: { state: 'Fait' } },
      },
      where: 'email',
      timeZone: 'Europe/Paris',
    };
    // What follows is checked before it leaves, never discovered after (spec 094).
    for (const values of [{ État: 'Fait' }, { state: 'Parti' }])
      await expect(
        plan({ ...act, what: { ...act.what, after: { entry, values } } }),
      ).rejects.toThrow('invalid_routine');
    await plan(act);
    const state = async () => (await rows()).find((e) => e.id === entry)!.values.state;
    await runDue(db, routineDeps, new Date('2030-01-10T07:00:00Z'));
    expect(sent.filter((s) => s.action === 'send')).toHaveLength(0);
    await runDue(db, routineDeps, new Date('2030-01-10T08:00:30Z'));
    await runDue(db, routineDeps, new Date('2030-01-10T08:01:30Z'));
    const gone = sent.filter((s) => s.action === 'send');
    expect(gone).toHaveLength(1);
    expect(gone[0]!.input.files).toEqual([
      { data: Buffer.from('Bonjour').toString('base64'), as: 'lettre.txt' },
    ]);
    expect(await state()).toBe('Fait');
    expect(mails.at(-1)!.subject).toContain('Envoyer la lettre');
    // The file itself is not kept with the call.
    const kept = await withSystem(db, (c) =>
      c.query<{ input: Json }>(`select input from tool_calls where action = 'send'`),
    );
    expect(JSON.stringify(kept.rows)).not.toContain(Buffer.from('Bonjour').toString('base64'));

    await apply([{ op: 'entry.update', entry, values: { state: 'Nouveau' } }]);
    const late = await plan({
      ...act,
      when: { kind: 'moments', moments: [{ at: '2030-02-10T09:00' }] },
    });
    broken = true;
    await runDue(db, routineDeps, new Date('2030-02-10T08:00:30Z'));
    expect(await state()).toBe('Nouveau');
    expect(mails.at(-1)!.subject).toContain('Pas fait');
    expect((await listRoutines(db, ada, space)).find((r) => r.id === late)).toMatchObject({
      lastState: 'failed',
      lastDetail: 'service_unreachable',
    });
  });

  it('C9: sent by hand ahead of its hour, it does not leave again at that hour', async () => {
    broken = false;
    const id = await plan({
      when: {
        kind: 'moments',
        moments: [{ at: '2031-03-10T09:00' }, { at: '2031-03-12T09:00' }],
      },
      what: { kind: 'act', name: 'Prévenir', tool, action: 'send', input: { to: 'x' } },
      where: 'space',
      timeZone: 'Europe/Paris',
    });
    const before = sent.filter((s) => s.action === 'send').length;
    const count = () => sent.filter((s) => s.action === 'send').length - before;
    expect(await run(id)).toMatchObject({ state: 'sent' });
    await runDue(db, routineDeps, new Date('2031-03-10T08:00:30Z'));
    expect(count()).toBe(1);
    // The other moment is another sending: it still leaves.
    await runDue(db, routineDeps, new Date('2031-03-12T08:00:30Z'));
    expect(count()).toBe(2);
  });

  it('C11: nobody else may use the services of a person', async () => {
    const id = await plan(bring());
    await expect(run(id, ben)).rejects.toMatchObject({ code: 'routine_not_yours' });
    await expect(
      apply(
        [{ op: 'routine.update', routine: id, values: { what: bring({ input: {} }).what } }],
        {},
        ben,
      ),
    ).rejects.toMatchObject({ code: 'routine_not_yours' });
    await expect(
      apply([{ op: 'routine.create', routine: bring() }], {}, ben),
    ).rejects.toMatchObject({ code: 'tool_not_found' });
    // They may still stop it.
    await apply([{ op: 'routine.update', routine: id, values: { paused: true } }], {}, ben);
    await expect(
      apply([{ op: 'routine.update', routine: id, values: { paused: false } }], {}, ben),
    ).rejects.toMatchObject({ code: 'routine_not_yours' });
  });

  it('C12: asked by an AI, it waits for the person themselves', async () => {
    const asked = await apply([{ op: 'routine.create', routine: bring() }], { via: 'chat' });
    expect(asked.state).toBe('proposed');
    await expect(acceptChange(db, ben, space, asked.id)).rejects.toMatchObject({
      code: 'routine_not_yours',
    });
    const done = await acceptChange(db, ada, space, asked.id);
    const id = (done.effects[0] as Json).id;
    const changed = await apply(
      [
        {
          op: 'routine.update',
          routine: id,
          values: { what: bring({ input: { q: 'autre' } }).what },
        },
      ],
      { via: 'chat' },
    );
    expect(changed.state).toBe('proposed');
    const stopped = await apply([{ op: 'routine.update', routine: id, values: { paused: true } }], {
      via: 'chat',
    });
    expect(stopped.state).toBe('applied');
  });

  it('C13: tried, it shows what came and writes nothing', async () => {
    answer = { data: [row('t1'), row('t2')] };
    const before = (await rows()).length;
    const tried = await tryService(deps, ada, space, {
      tool,
      action: 'look',
      input: {},
      name: '',
      type: list,
      timeZone: 'Europe/Paris',
    });
    expect(tried).toMatchObject({ list: 'data', unique: 'id', words: null });
    expect(tried.map).toMatchObject({ title: 'name', link: 'url', views: 'views' });
    expect(tried.rows).toHaveLength(2);
    expect(await rows()).toHaveLength(before);
    await expect(
      tryService(deps, ben, space, {
        tool,
        action: 'look',
        input: {},
        name: '',
        timeZone: 'Europe/Paris',
      }),
    ).rejects.toMatchObject({ code: 'tool_not_found' });
  });

  it('C15: the same path serves another use, with other fields', async () => {
    const made = await apply([
      {
        op: 'type.create',
        type: {
          name: 'Mouvements',
          fields: [
            { key: 'title', label: 'Libellé', kind: 'text' },
            { key: 'amount', label: 'Montant', kind: 'money', currency: 'EUR' },
            { key: 'day', label: 'Jour', kind: 'date' },
          ],
        },
      },
    ]);
    const other = (made.effects[0] as Json).id;
    answer = {
      operations: [{ ref_id: 7, label: 'Boulangerie', value: '-3,40 €', at: '28/12/2026' }],
    };
    const id = await plan(
      bring({ type: other, map: { title: 'label', amount: 'value', day: 'at' } }),
    );
    await run(id);
    await run(id);
    const all = await listEntries(db, ada, space, { type: other });
    expect(all).toHaveLength(1);
    expect(all[0]!.values).toMatchObject({ title: 'Boulangerie', day: '2026-12-28' });
    expect(all[0]!.values.amount).toMatchObject({ amount: '-3.40', currency: 'EUR' });
  });

  it('094 C10: tells only of the rows that meet the condition, and brings them all', async () => {
    const tell = { field: 'views', op: 'lt', value: 5 };
    const wrong = (more: Json, where?: string) =>
      apply([{ op: 'routine.create', routine: { ...bring(more), ...(where ? { where } : {}) } }]);
    await expect(wrong({ tell })).rejects.toMatchObject({ code: 'invalid_routine' });
    await expect(wrong({ tell: { ...tell, field: 'nope' } }, 'email')).rejects.toMatchObject({
      code: 'invalid_routine',
    });
    const id = await plan({ ...bring({ tell }), where: 'email' });
    const [before, had] = [(await rows()).length, mails.length];
    answer = { data: [row('t1', { views: 9 })] };
    expect(await run(id)).toMatchObject({ state: 'sent' });
    expect(mails).toHaveLength(had);
    answer = { data: [row('t1', { views: 9 }), row('t2', { views: 3 }), row('t3', { views: 7 })] };
    await run(id);
    expect(await rows()).toHaveLength(before + 3);
    expect(mails).toHaveLength(had + 1);
    expect(mails.at(-1)!.text).toContain('Ligne t2');
    expect(mails.at(-1)!.text).not.toContain('Ligne t3');
  });
});
