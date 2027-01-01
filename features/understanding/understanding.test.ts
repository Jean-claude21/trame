import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  AppError,
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  withAccount,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, signIn, signUp, type Account } from '@trame/accounts';
import { listSpaces, SPACES_MIGRATIONS } from '@trame/spaces';
import { readStructure, STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ENTRIES_MIGRATIONS, submitChange } from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { ACCESS_MIGRATIONS } from '@trame/access';
import { heldAgainst, rolesByShape, shapeOf, stepOf, type ReadType } from './domain.ts';
import {
  answerMeaning,
  learn,
  listMeanings,
  meaningLines,
  readRights,
  setRights,
  understandingRoutes,
  UNDERSTANDING_MIGRATIONS,
  type Reader,
} from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const title = { key: 'title', label: 'Nom', kind: 'text' };
const list = (name: string, fields: object[] = []): ReadType => ({
  id: name,
  name,
  description: '',
  fields: [title, ...fields] as ReadType['fields'],
});

describe('what the fields alone tell (spec 101)', () => {
  // Three lives, as data; the last name means nothing to anyone.
  it('M1, M2: three lives, and an invented name, get their roles from their fields', () => {
    const state = { key: 's', label: 'État', kind: 'choice', options: ['À faire', 'Fait'], done: 'Fait' }; // prettier-ignore
    const due = { key: 'd', label: 'Pour le', kind: 'date', deadline: true };
    expect(rolesByShape(list('Révisions', [state, due]).fields)).toEqual(['done', 'dated']);
    expect(rolesByShape(list('Chantiers', [{ key: 'p', label: 'Prix', kind: 'money' }]).fields)).toEqual(['measured']); // prettier-ignore
    expect(rolesByShape(list('Enfants', [{ key: 'w', label: 'Qui', kind: 'person' }]).fields)).toEqual(['person']); // prettier-ignore
    expect(rolesByShape(list('Zblorg', [state]).fields)).toEqual(['done']);
  });

  it('M3: an unknown role, or a proof that is not there, is refused', () => {
    const type = list('Livres');
    const told = { list: 'L1', phrase: 'Les livres à lire.', roles: ['kept'], proof: ['title'] };
    expect(heldAgainst(type, told)).toMatchObject({ phrase: 'Les livres à lire.' });
    expect(heldAgainst(type, { ...told, roles: ['expense'] })).toBeNull();
    expect(heldAgainst(type, { ...told, proof: ['author'] })).toBeNull();
    expect(heldAgainst(type, { ...told, proof: [] })).toBeNull();
    expect(heldAgainst(type, { ...told, phrase: 'x'.repeat(201) })).toBeNull();
    expect(heldAgainst(type, undefined)).toBeNull();
  });

  it('M5: another order is the same shape; each threshold counts once', () => {
    const a = list('A', [{ key: 'x', label: 'X', kind: 'text' }]);
    expect(shapeOf(a)).toBe(shapeOf({ ...a, fields: [...a.fields].reverse() }));
    expect(shapeOf(a)).not.toBe(shapeOf({ ...a, name: 'B' }));
    expect([0, 4, 5, 9, 10, 39, 400].map(stepOf)).toEqual([0, 0, 5, 5, 10, 20, 40]);
  });
});

describe.skipIf(!adminUrl)('what collections mean (spec 101)', () => {
  let test: TestDatabase;
  let db: Database;
  let ada: Account;
  let ben: Account;
  let space = '';
  let type = '';
  const asked: string[] = [];
  let say: (mark: string) => object | null;
  const read: Reader = async ({ text }) => {
    asked.push(text);
    const marks = [...text.matchAll(/^(L\d+):/gm)].map((m) => m[1]!);
    return { lists: marks.flatMap((mark) => say(mark) ?? []) };
  };
  const good = (phrase: string) => (mark: string) => ({
    list: mark,
    private: false,
    phrase,
    roles: ['kept'],
    proof: ['title'],
  });
  const go = (who = ada) => learn({ db, read }, { accountId: who.id, spaceId: space });
  const ours = async (who = ada) =>
    (await listMeanings(db, who, space)).find((m) => m.typeId === type);
  const write = (ops: object[]) => submitChange(db, ada, space, { via: 'console', ops });
  const add = (n: number, text = 'Entrée') =>
    write(
      Array.from({ length: n }, (_, i) => ({
        op: 'entry.create',
        type,
        values: { title: `${text} ${i}` },
      })),
    );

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
      UNDERSTANDING_MIGRATIONS,
    ]);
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
    await withSystem(db, (c) =>
      c.query("insert into members (space_id, account_id, role) values ($1, $2, 'edit')", [
        space,
        ben.id,
      ]),
    );
  }, 40_000);
  // Invented, and far from one another: a close name is refused as the same collection.
  const invented = () => `Z${randomBytes(6).toString('hex')}`;
  let name = '';
  beforeEach(async () => {
    await withSystem(db, (c) =>
      c.query(`delete from meanings; delete from understanding_rights; delete from entries;
        delete from types where name ~ '^Z[0-9a-f]{12}$'`),
    );
    name = invented();
    await write([{ op: 'type.create', type: { name, fields: [title] } }]);
    type = (await readStructure(db, ada, space)).types.find((t) => t.name === name)!.id;
    asked.length = 0;
    say = good('Ce que tu gardes.');
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('M5: the shape first without any entry, then the entries; the same is never read twice', async () => {
    await add(5, 'Secret');
    await go();
    expect(asked).toHaveLength(2);
    expect(asked[0]).not.toContain('Secret');
    expect(asked[1]).toContain('Secret');
    await go();
    await add(4);
    await go();
    expect(asked).toHaveLength(2);
    await add(1);
    await go();
    expect(asked).toHaveLength(3);
    expect(await ours()).toMatchObject({ phrase: 'Ce que tu gardes.', state: 'guessed' });
  });

  it('M5: more collections than one reading holds are all read', async () => {
    const more = Array.from({ length: 13 }, () => ({
      op: 'type.create',
      type: { name: invented(), fields: [title] },
    }));
    await write(more);
    await go();
    const { types } = await readStructure(db, ada, space);
    expect(await listMeanings(db, ada, space)).toHaveLength(types.length);
    expect(asked.length).toBeGreaterThan(1);
  });

  it('M3: a wrong answer keeps nothing, and is not paid for again', async () => {
    say = (mark) => ({ list: mark, phrase: 'Faux.', roles: ['kept'], proof: ['nowhere'] });
    await go();
    await go();
    expect(await ours()).toBeUndefined();
    expect(asked).toHaveLength(1);
  });

  it('M4: what they confirmed or wrote survives a rename and a new reading', async () => {
    await go();
    await answerMeaning(db, ada, space, type, { answer: 'right' });
    say = good('Autre chose.');
    await write([{ op: 'type.update', type, values: { name: invented() } }]);
    await add(5);
    await go();
    expect(await ours()).toMatchObject({ phrase: 'Ce que tu gardes.', state: 'confirmed' });
    await answerMeaning(db, ada, space, type, {
      answer: 'mine',
      phrase: 'À moi.',
      roles: ['done'],
    });
    await go();
    expect(await ours()).toMatchObject({ phrase: 'À moi.', roles: ['done'], state: 'corrected' });
  });

  it('M6: switched off, nothing is read and the guesses are gone; left out, the same for one', async () => {
    await go();
    await setRights(db, ada, { alone: false });
    expect(await ours()).toBeUndefined();
    asked.length = 0;
    await add(5);
    expect(await go()).toBe(0);
    expect(asked).toHaveLength(0);
    await setRights(db, ada, { alone: true });
    await go();
    expect(await ours()).toMatchObject({ state: 'guessed' });
    await answerMeaning(db, ada, space, type, { answer: 'leave' });
    asked.length = 0;
    await go();
    expect(asked.join()).not.toContain(`${name}:`);
    expect(await ours()).toMatchObject({ phrase: '', state: 'left_out' });
  });

  it('spec 112: told once, by either answer, and each person for themselves', async () => {
    await withSystem(db, (c) => c.query('delete from understanding_rights'));
    expect(await readRights(db, ada)).toEqual({ alone: true, told: false });
    await setRights(db, ada, { alone: true });
    expect(await readRights(db, ada)).toEqual({ alone: true, told: true });
    expect(await readRights(db, ben)).toEqual({ alone: true, told: false });
    await setRights(db, ben, { alone: false });
    expect(await readRights(db, ben)).toEqual({ alone: false, told: true });
    await withSystem(db, (c) => c.query('delete from understanding_rights'));
  });

  it('M6: switched off while the AI was reading, its answer is not kept', async () => {
    const late: Reader = async (ask) => {
      await setRights(db, ada, { alone: false });
      return read(ask);
    };
    await learn({ db, read: late }, { accountId: ada.id, spaceId: space });
    expect(await ours()).toBeUndefined();
  });

  it('M6: allowed again through the door, their spaces are to be read; refused, none is', async () => {
    const told: string[] = [];
    const { token } = await signIn(
      db,
      { email: ada.email, password: 'un-mot-de-passe-long' },
      {} as never,
    );
    const app = understandingRoutes({ db, wrote: (id, who) => told.push(`${id} ${who}`) });
    const put = (alone: boolean) =>
      app.request('/v1/me/understanding', {
        method: 'PUT',
        headers: { 'content-type': 'application/json', cookie: `trame_session=${token}` },
        body: JSON.stringify({ alone }),
      });
    expect((await put(false)).status).toBe(200);
    expect(told).toEqual([]);
    expect((await put(true)).status).toBe(200);
    expect(told).toContain(`${space} ${ada.id}`);
  });

  it('M7: a private matter keeps no sentence and no entry is read, until a yes', async () => {
    say = (mark) => ({ list: mark, private: true, phrase: 'Ta santé.', roles: ['kept'], proof: ['title'] }); // prettier-ignore
    await add(5, 'Intime');
    await go();
    expect(asked.join()).not.toContain('Intime');
    expect(await ours()).toMatchObject({ phrase: '', state: 'private' });
    await answerMeaning(db, ada, space, type, { answer: 'read' });
    await go();
    expect((await ours())?.state ?? 'guessed').toBe('guessed');
    say = good('Ce que tu suis.');
    await add(5);
    await go();
    expect(await ours()).toMatchObject({ phrase: 'Ce que tu suis.', state: 'guessed' });
  });

  it('M8: each has their own, and the database shows nobody another’s', async () => {
    await go();
    expect(await ours(ben)).toBeUndefined();
    const seen = await withAccount(db, ben.id, (c) => c.query('select 1 from meanings'));
    expect(seen.rowCount).toBe(0);
    say = good('Pour Ben.');
    await go(ben);
    expect((await ours(ben))?.phrase).toBe('Pour Ben.');
    expect((await ours())?.phrase).toBe('Ce que tu gardes.');
  });

  it('M10: assistants are told what is known, never what is left out', async () => {
    await go();
    const all = await listMeanings(db, ada, space);
    expect(meaningLines(all, () => 'Ma liste').join('\n')).toContain(
      '- Ma liste: Ce que tu gardes. [kept as a reference] (guessed)',
    );
    await answerMeaning(db, ada, space, type, { answer: 'leave' });
    const left = (await listMeanings(db, ada, space)).filter((m) => m.typeId === type);
    expect(meaningLines(left, () => 'Ma liste')).toEqual([]);
  });

  it('M11: a day of AI spent keeps nothing; the next time catches up', async () => {
    const spent: Reader = async () => {
      throw new AppError('assistant_day_spent', 429);
    };
    await expect(
      learn({ db, read: spent }, { accountId: ada.id, spaceId: space }),
    ).rejects.toMatchObject({ code: 'assistant_day_spent' });
    expect(await ours()).toBeUndefined();
    await go();
    expect(await ours()).toMatchObject({ state: 'guessed' });
  });
});
