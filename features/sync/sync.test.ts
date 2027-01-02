import { randomBytes } from 'node:crypto';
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
import { ACCOUNTS_MIGRATIONS, accountById, signUp, type Account } from '@trame/accounts';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { readStructure, STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ENTRIES_MIGRATIONS, listEntries, submitChange } from '@trame/entries';
import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { localTool, merge, runFollow, SYNC_MIGRATIONS, type SyncDeps } from './index.ts';
import { byKey } from './keys.ts';
import {
  keepKey,
  listFollows,
  listSources,
  lookAt,
  originOf,
  startFollow,
  stopFollow,
} from './follows.ts';
import { listClashes, settle } from './clashes.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;

describe('detail by detail, the side that changed speaks (spec 110)', () => {
  const agreed = { here: { a: '1', b: '1' }, there: { a: '1', b: '1' } };
  it('keeps both when two different details changed', () => {
    expect(merge(agreed, { a: '2', b: '1' }, { a: '1', b: '2' }, ['a', 'b'])).toMatchObject({
      toThere: ['a'],
      toHere: ['b'],
      clashes: [],
    });
  });
  it('leaves the same detail changed twice to the person, unless both say the same', () => {
    expect(merge(agreed, { a: '2' }, { a: '3' }, ['a']).clashes).toEqual(['a']);
    expect(merge(agreed, { a: '2' }, { a: ' 2 ' }, ['a'])).toMatchObject({
      clashes: [],
      settled: ['a'],
    });
  });
  it('does not take what was not read for a change', () => {
    expect(merge(agreed, { a: '1', b: '1' }, {}, ['a', 'b']).toHere).toEqual([]);
  });
});

describe.skipIf(!adminUrl)('a list and a place of a tool go together (spec 110)', () => {
  let test: TestDatabase;
  let db: Database;
  let deps: SyncDeps;
  let tool = localTool();
  let ada: Account;
  let leo: Account;
  const vault = createVault(randomBytes(32).toString('base64'));
  const spaceOf = (who: Account) =>
    withSystem(db, async (c) => {
      const { id } = (
        await c.query<{ id: string }>(
          "insert into spaces (name, kind, created_by) values ('Maison', 'shared', $1) returning id",
          [who.id],
        )
      ).rows[0]!;
      await c.query("insert into members (space_id, account_id, role) values ($1, $2, 'owner')", [
        id,
        who.id,
      ]);
      return id;
    });
  let space = '';
  let failures: unknown[] = [];

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      SYNC_MIGRATIONS,
      ENTRIES_MIGRATIONS,
      ROUTINES_MIGRATIONS,
    ]);
    const made: Account[] = [];
    for (const name of ['ada', 'leo']) {
      await signUp(
        db,
        {
          email: `${name}@example.com`,
          password: 'un-mot-de-passe-long',
          confirm: 'un-mot-de-passe-long',
          terms: true,
          locale: 'fr',
        },
        { mailer: { send: async () => {} }, publicUrl: 'https://t.test' } as never,
      );
      const id = await withSystem(
        db,
        async (c) =>
          (
            await c.query<{ id: string }>('select id from accounts where email = $1', [
              `${name}@example.com`,
            ])
          ).rows[0]!.id,
      );
      made.push((await accountById(db, id))!);
    }
    [ada, leo] = made as [Account, Account];
    space = await spaceOf(ada);
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });
  beforeEach(async () => {
    await withSystem(db, (c) => c.query('delete from follows'));
    failures = [];
    tool = localTool();
    tool.touch('a', { title: 'Appeler la mairie', due: '2027-02-01', notes: '', done: false });
    tool.touch('b', { title: 'Rendre le livre', due: null, notes: 'Au comptoir', done: false });
    tool.touch('x', { title: 'Autre endroit' }, { place: 'work' });
    deps = {
      db,
      vault,
      publicUrl: 'http://localhost',
      onError: (error) => failures.push(error),
      tools: [
        {
          id: 'local',
          name: 'Outil',
          translation: tool,
          access: async (account) => {
            if (account !== ada.id) throw new AppError('follow_closed', 409);
            return 'access';
          },
        },
        {
          id: 'keyed',
          name: 'À clé',
          keyAt: 'https://tool.local/keys',
          translation: {
            ...tool,
            places: async (key) => {
              if (key !== 'la-bonne-clé') throw Object.assign(new Error('no'), { status: 401 });
              return [{ id: 'home', name: 'Maison' }];
            },
          },
          access: byKey(db, vault, 'keyed'),
        },
      ],
    };
  });

  const start = (more: object = {}) =>
    startFollow(deps, ada, {
      space,
      tool: 'local',
      place: 'home',
      way: 'follow',
      sends: true,
      ...more,
    });
  const entries = (type: string) => listEntries(db, ada, space, { type, limit: 100 });
  const named = async (type: string, title: string) =>
    (await entries(type)).find((e) => e.values.title === title);
  const change = (ops: unknown[]) => submitChange(db, ada, space, { ops });
  const there = (id: string) => tool.store.get(id)!.values;

  it('Y2, Y10: a place becomes a list, once, and only that place is read', async () => {
    const f = await start();
    expect(failures).toEqual([]);
    expect(f).toMatchObject({ problem: null, placeName: 'Maison', toolName: 'Outil' });
    expect(f.ownPage).toBe(false);
    const type = (await readStructure(db, ada, space)).types.find((t) => t.id === f.typeId)!;
    expect(type.name).toBe('Maison');
    expect(type.fields.map((x) => [x.key, x.label, x.kind])).toEqual([
      ['title', 'Titre', 'text'],
      ['echeance', 'Échéance', 'date'],
      ['notes', 'Notes', 'text'],
      ['fait', 'Fait', 'checkbox'],
      ['lien', 'Lien', 'text'],
    ]);
    await runFollow(deps, f.id);
    await runFollow(deps, f.id);
    const now = await entries(f.typeId);
    expect(now.map((e) => e.values.title).sort()).toEqual(['Appeler la mairie', 'Rendre le livre']);
    expect(now.find((e) => e.values.title === 'Appeler la mairie')!.values).toMatchObject({
      echeance: '2027-02-01',
      lien: 'https://tool.local/a',
    });
    expect(tool.written).toEqual([]);
    await expect(start({ type: f.typeId })).rejects.toMatchObject({ code: 'sync_exists' });
  });

  it('Y3, Y5: two details changed, one on each side: both are kept, and what was added stays', async () => {
    const f = await start();
    const type = (await readStructure(db, ada, space)).types.find((t) => t.id === f.typeId)!;
    await change([
      {
        op: 'type.update',
        type: type.id,
        values: { fields: [...type.fields, { key: 'mine', label: 'À moi', kind: 'text' }] },
      },
    ]);
    const e = (await named(f.typeId, 'Appeler la mairie'))!;
    await change([
      { op: 'entry.update', entry: e.id, values: { echeance: '2027-02-05', mine: 'Mme Petit' } },
    ]);
    tool.touch('a', { title: 'Appeler la mairie à 9 h' });
    await runFollow(deps, f.id);
    expect(there('a')).toMatchObject({ title: 'Appeler la mairie à 9 h', due: '2027-02-05' });
    expect((await named(f.typeId, 'Appeler la mairie à 9 h'))!.values).toMatchObject({
      echeance: '2027-02-05',
      mine: 'Mme Petit',
    });
    expect(tool.written).toEqual([{ item: 'a', changed: ['due'] }]);
    await runFollow(deps, f.id);
    expect(tool.written).toHaveLength(1);
  });

  it('Y4: the same detail changed twice waits for the person, whose choice reaches both sides', async () => {
    const f = await start();
    const twice = async (here: string, far: string) => {
      const e = (await entries(f.typeId)).find((x) => x.values.lien === 'https://tool.local/a')!;
      await change([{ op: 'entry.update', entry: e.id, values: { echeance: here } }]);
      tool.touch('a', { due: far });
      await runFollow(deps, f.id);
      await runFollow(deps, f.id);
      return e.id;
    };
    const entry = await twice('2027-03-01', '2027-04-01');
    expect(there('a').due).toBe('2027-04-01');
    expect((await named(f.typeId, 'Appeler la mairie'))!.values.echeance).toBe('2027-03-01');
    expect(await listClashes(deps, ada)).toEqual([
      expect.objectContaining({
        entry,
        detail: 'due',
        label: 'Échéance',
        here: '2027-03-01',
        there: '2027-04-01',
      }),
    ]);
    expect((await listFollows(deps, ada))[0]!.toSettle).toBe(1);
    expect(await listClashes(deps, leo)).toEqual([]);
    await expect(
      settle(deps, leo, f.id, { entry, detail: 'due', keep: 'here' }),
    ).rejects.toMatchObject({ code: 'sync_not_found' });
    await settle(deps, ada, f.id, { entry, detail: 'due', keep: 'here' });
    expect(there('a').due).toBe('2027-03-01');
    await twice('2027-05-01', '2027-06-01');
    await settle(deps, ada, f.id, { entry, detail: 'due', keep: 'there' });
    expect((await named(f.typeId, 'Appeler la mairie'))!.values.echeance).toBe('2027-06-01');
    expect(there('a').due).toBe('2027-06-01');
    expect(await listClashes(deps, ada)).toEqual([]);
    await expect(
      settle(deps, ada, f.id, { entry, detail: 'due', keep: 'here' }),
    ).rejects.toMatchObject({ code: 'sync_settled' });
  });

  it('Y6: gone there, an untouched copy leaves and one that was worked on stays and says so', async () => {
    const f = await start();
    const b = (await named(f.typeId, 'Rendre le livre'))!;
    await change([{ op: 'entry.update', entry: b.id, values: { notes: 'Avant midi' } }]);
    await runFollow(deps, f.id);
    tool.touch('a', {}, { gone: true });
    tool.touch('b', {}, { gone: true });
    await runFollow(deps, f.id);
    await runFollow(deps, f.id);
    expect((await entries(f.typeId)).map((e) => e.id)).toEqual([b.id]);
    expect(await originOf(deps, ada, b.id)).toEqual([
      expect.objectContaining({ gone: true, link: 'https://tool.local/b' }),
    ]);
    expect(await originOf(deps, leo, b.id)).toEqual([]);
  });

  it('Y7: deleted here, the tool keeps it and it does not come back', async () => {
    const f = await start();
    const a = (await named(f.typeId, 'Appeler la mairie'))!;
    await change([{ op: 'entry.delete', entry: a.id }]);
    await runFollow(deps, f.id);
    tool.touch('a', { notes: 'Changé là-bas' });
    await runFollow(deps, f.id);
    expect(tool.store.get('a')!.gone).toBe(false);
    expect(await named(f.typeId, 'Appeler la mairie')).toBeUndefined();
  });

  it('Y8: a reference keeps title, date and link; a copy happens once', async () => {
    const r = await start({ way: 'reference', name: 'Repères' });
    const e = (await named(r.typeId, 'Appeler la mairie'))!;
    expect(Object.keys(e.values).sort()).toEqual(['echeance', 'lien', 'title']);
    await change([{ op: 'entry.update', entry: e.id, values: { title: 'Mairie' } }]);
    const copy = await start({ way: 'copy', place: 'work', name: 'Copie' });
    tool.touch('x', { title: 'Changé après' }, { place: 'work' });
    await runFollow(deps, r.id);
    await runFollow(deps, copy.id);
    expect((await entries(copy.typeId)).map((x) => x.values.title)).toEqual(['Autre endroit']);
    expect(tool.written).toEqual([]);
  });

  it('Y9: without sending back, nothing is ever written there', async () => {
    const f = await start({ sends: false });
    const a = (await named(f.typeId, 'Appeler la mairie'))!;
    await change([
      { op: 'entry.update', entry: a.id, values: { notes: 'Ici seulement' } },
      { op: 'entry.create', type: f.typeId, values: { title: 'Né ici' } },
    ]);
    tool.touch('a', { done: true });
    await runFollow(deps, f.id);
    expect(tool.written).toEqual([]);
    expect((await named(f.typeId, 'Appeler la mairie'))!.values).toMatchObject({
      notes: 'Ici seulement',
      fait: true,
    });
  });

  it('Y11: cut in the middle, it goes on without doubles, and a failure says what and since when', async () => {
    const f = await start();
    await change([{ op: 'entry.create', type: f.typeId, values: { title: 'Né ici' } }]);
    // Written there, and cut before its name was noted.
    const write = tool.write;
    tool.write = async (...ask) => {
      await write(...ask);
      throw Object.assign(new Error('cut'), { status: 503 });
    };
    await runFollow(deps, f.id);
    const [broken] = await listFollows(deps, ada);
    expect(broken).toMatchObject({ problem: 'follow_unreachable' });
    expect(broken!.problemAt).toBeTruthy();
    tool.write = write;
    await runFollow(deps, f.id);
    await runFollow(deps, f.id);
    expect([...tool.store.values()].filter((k) => k.values.title === 'Né ici')).toHaveLength(1);
    expect((await entries(f.typeId)).filter((e) => e.values.title === 'Né ici')).toHaveLength(1);
    expect((await listFollows(deps, ada))[0]).toMatchObject({ problem: null, problemAt: null });
    // And the other way: entries written here, cut before they were noted.
    await withSystem(db, (c) => c.query("delete from originals where born = 'there'"));
    await withSystem(db, (c) => c.query('update follows set cursor = null'));
    const before = (await entries(f.typeId)).length;
    await runFollow(deps, f.id);
    expect((await entries(f.typeId)).length).toBe(before);
  });

  it('Y12: stopping keeps the copies or trashes the untouched ones; starting again makes no double', async () => {
    const f = await start();
    const a = (await named(f.typeId, 'Appeler la mairie'))!;
    await change([{ op: 'entry.update', entry: a.id, values: { notes: 'Travaillée' } }]);
    await runFollow(deps, f.id);
    expect(await stopFollow(deps, ada, f.id)).toEqual({ trashed: 0, kept: 2 });
    const back = await start({ type: f.typeId });
    expect(back.id).toBe(f.id);
    expect(await entries(f.typeId)).toHaveLength(2);
    await expect(stopFollow(deps, leo, f.id)).rejects.toMatchObject({ code: 'sync_not_found' });
    expect(await stopFollow(deps, ada, f.id, { copies: 'trash' })).toEqual({ trashed: 1, kept: 1 });
    expect((await entries(f.typeId)).map((e) => e.id)).toEqual([a.id]);
    tool.touch('b', { title: 'Après' });
    await runFollow(deps, f.id);
    expect(await entries(f.typeId)).toHaveLength(1);
    // Linked again, what had gone to the trash comes back.
    expect((await start({ type: f.typeId })).problem).toBeNull();
    expect((await named(f.typeId, 'Après'))!.id).toBeTruthy();
  });

  it('Y13: a key is tried before it is kept, sealed, and opens only its person’s tool', async () => {
    await expect(keepKey(deps, ada, 'keyed', 'une-autre-clé')).rejects.toMatchObject({
      code: 'follow_key_wrong',
    });
    await keepKey(deps, ada, 'keyed', 'la-bonne-clé');
    const kept = await withSystem(db, (c) => c.query('select * from follow_keys'));
    expect(JSON.stringify(kept.rows)).not.toContain('la-bonne');
    const open = async (who: Account) =>
      (await listSources(deps, who)).filter((s) => s.open).map((s) => s.id);
    expect(await open(ada)).toEqual(['local', 'keyed']);
    expect(await open(leo)).toEqual([]);
    await expect(
      startFollow(deps, leo, { space, tool: 'local', place: 'home', way: 'follow' }),
    ).rejects.toMatchObject({ code: 'space_not_found' });
  });

  it('looks at a place without keeping anything', async () => {
    const seen = await lookAt(deps, ada, 'local', 'work');
    expect(seen.items.map((i) => i.values.title)).toEqual(['Autre endroit']);
    expect(await listFollows(deps, ada)).toEqual([]);
  });
});
