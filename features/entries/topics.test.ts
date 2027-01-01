import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import { createDatabase, PLATFORM_MIGRATIONS, runMigrations, type Database } from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, signUp, type Account } from '@trame/accounts';
import { ACCESS_MIGRATIONS } from '@trame/access';
import { typesOfApp } from '@trame/contracts';
import { FILES_MIGRATIONS } from '@trame/files';
import { PLANS_MIGRATIONS } from '@trame/plans';
import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { listSpaces, SPACES_MIGRATIONS } from '@trame/spaces';
import { readStructure, STRUCTURE_MIGRATIONS } from '@trame/structure';
import {
  acceptChange,
  ENTRIES_MIGRATIONS,
  listEntries,
  submitChange,
  undoChange,
} from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
describe.skipIf(!adminUrl)('a topic that shows, and one that goes (spec 111)', () => {
  let test: TestDatabase;
  let db: Database;
  let ada: Account;
  let space = '';
  const title = { key: 'title', label: 'Nom', kind: 'text' };
  const write = (ops: unknown[], more = {}) => submitChange(db, ada, space, { via: 'console', ops, ...more }); // prettier-ignore
  const one = async (op: unknown) => (await write([op])).effects[0]!.id;
  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS, SPACES_MIGRATIONS, STRUCTURE_MIGRATIONS, FILES_MIGRATIONS, ENTRIES_MIGRATIONS, ROUTINES_MIGRATIONS, ACCESS_MIGRATIONS, PLANS_MIGRATIONS]); // prettier-ignore
    const password = 'un-mot-de-passe-long';
    ada = (await signUp(db, { email: 'ada@example.com', password, confirm: password, terms: true, locale: 'fr' }, { mailer: { send: async () => {} }, publicUrl: 'https://t.test' } as never)).account; // prettier-ignore
    space = (await listSpaces(db, ada))[0]!.id;
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('C2, C11: shown in two topics it is one list; a topic removed loses nothing and comes back', async () => {
    const home = await one({ op: 'app.create', app: { name: 'Maison' } });
    const list = await one({ op: 'type.create', type: { name: 'Papiers', appId: home, fields: [title] } }); // prettier-ignore
    const own = await one({ op: 'type.create', type: { name: 'Travaux', appId: home, fields: [title] } }); // prettier-ignore
    await write([{ op: 'entry.create', type: list, values: { title: 'Bail' } }]);
    const view = await one({ op: 'view.create', view: { appId: home, name: 'Tous', kind: 'table' } }); // prettier-ignore
    const other = await one({ op: 'app.create', app: { name: 'Dossier' } });
    await one({ op: 'view.create', view: { appId: other, name: 'À fournir', kind: 'table', filter: { types: [list] } } }); // prettier-ignore
    const shown = async (app: string) => {
      const s = await readStructure(db, ada, space);
      return typesOfApp(app, s.types, s.views).map((t) => t.id);
    };
    expect(await shown(other)).toEqual([list]);
    await expect(
      write([{ op: 'view.create', view: { appId: other, name: 'X', kind: 'table', filter: { types: [home] } } }]), // prettier-ignore
    ).rejects.toMatchObject({ code: 'type_not_found' });

    const gone = await write([{ op: 'app.delete', app: home }]);
    const after = await readStructure(db, ada, space);
    expect(after.apps.map((a) => a.name)).toEqual(['Dossier']);
    expect(after.types.filter((t) => [list, own].includes(t.id)).map((t) => t.appId)).toEqual([null, null]); // prettier-ignore
    expect(after.views.some((v) => v.id === view)).toBe(false);
    expect(await shown(other)).toEqual([list]);
    expect(await listEntries(db, ada, space, { type: list })).toHaveLength(1);
    // Placed elsewhere meanwhile, a list stays where it was put.
    await write([{ op: 'type.update', type: own, values: { appId: other } }]);
    await undoChange(db, ada, space, gone.id);
    const back = await readStructure(db, ada, space);
    expect(back.apps.map((a) => a.id).sort()).toEqual([home, other].sort());
    expect(back.types.find((t) => t.id === list)!.appId).toBe(home);
    expect(back.types.find((t) => t.id === own)!.appId).toBe(other);
    expect(back.views.some((v) => v.id === view)).toBe(true);
  });

  it('C4: examples live in the proposal alone', async () => {
    const op = { op: 'type.create', type: { name: 'Lectures', fields: [title] }, examples: [{ title: 'Un roman' }] }; // prettier-ignore
    const asked = await write([op], { propose: true });
    expect(asked.state).toBe('proposed');
    const all = async () => (await listEntries(db, ada, space, {})).length;
    const before = await all();
    await acceptChange(db, ada, space, asked.id);
    expect(await all()).toBe(before);
  });

  it('C10: a detail removed and put back keeps every value', async () => {
    const list = await one({ op: 'type.create', type: { name: 'Vélos', fields: [title, { key: 'size', label: 'Taille', kind: 'text' }] } }); // prettier-ignore
    await write([{ op: 'entry.create', type: list, values: { title: 'Bleu', size: 'M' } }]);
    const less = await write([{ op: 'type.update', type: list, values: { fields: [title] } }]);
    await undoChange(db, ada, space, less.id);
    expect((await listEntries(db, ada, space, { type: list }))[0]!.values).toMatchObject({ size: 'M' }); // prettier-ignore
  });
});
