import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import { createDatabase, PLATFORM_MIGRATIONS, runMigrations, type Database } from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, signUp, type Account } from '@trame/accounts';
import { ACCESS_MIGRATIONS } from '@trame/access';
import { ENTRIES_MIGRATIONS, listEntries, submitChange } from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import { PLANS_MIGRATIONS } from '@trame/plans';
import { listRoutines, ROUTINES_MIGRATIONS } from '@trame/routines';
import { listSpaces, SPACES_MIGRATIONS } from '@trame/spaces';
import { readStructure, STRUCTURE_MIGRATIONS } from '@trame/structure';
import {
  giveModel,
  listModels,
  MODELS_MIGRATIONS,
  offeredApps,
  personal,
  previewModel,
  readModel,
  stopModel,
  takeModel,
  takeReady,
} from './index.ts';

it('C12: an address, a link, a long number or an id is someone’s', () => {
  for (const text of [
    'a@b.fr',
    'voir https://x.fr',
    '06 12 34 56 78',
    'fa3b0a54-1111-4222-8333-444455556666',
  ])
    // prettier-ignore
    expect(personal(text)).toBe(true);
  for (const text of ['Relancer {0.title}', 'Dans 30 jours', '2027']) expect(personal(text)).toBe(false); // prettier-ignore
});

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
describe.skipIf(!adminUrl)('a topic given as a model (spec 111)', () => {
  let test: TestDatabase;
  let db: Database;
  let ada: Account;
  let ben: Account;
  let home = '';
  let his = '';
  const join = async (email: string) =>
    (
      await signUp(
        db,
        { email, password: 'un-mot-de-passe-long', confirm: 'un-mot-de-passe-long', terms: true, locale: 'fr' }, // prettier-ignore
        { mailer: { send: async () => {} }, publicUrl: 'https://t.test' } as never,
      )
    ).account;
  const write = (ops: unknown[]) => submitChange(db, ada, home, { via: 'console', ops });
  const made = async (ops: unknown[], kind: string) =>
    (await write(ops)).effects.filter((e) => e.kind === kind).map((e) => e.id);
  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS, SPACES_MIGRATIONS, STRUCTURE_MIGRATIONS, FILES_MIGRATIONS, ENTRIES_MIGRATIONS, ROUTINES_MIGRATIONS, ACCESS_MIGRATIONS, PLANS_MIGRATIONS, MODELS_MIGRATIONS]); // prettier-ignore
    ada = await join('ada@example.com');
    ben = await join('ben@example.com');
    home = (await listSpaces(db, ada))[0]!.id;
    his = (await listSpaces(db, ben))[0]!.id;
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  let app = '';
  let model = '';
  it('C12: nothing of the person is in it, and what stays is told', async () => {
    const title = { key: 'title', label: 'Nom', kind: 'text' };
    [app] = (await made([{ op: 'app.create', app: { name: 'Jardin', description: 'écrire à secret@example.com' } }], 'app.created')) as [string]; // prettier-ignore
    const [away] = await made([{ op: 'type.create', type: { name: 'Fournisseurs', fields: [title] } }], 'type.created'); // prettier-ignore
    const [plants] = await made([{ op: 'type.create', type: { appId: app, name: 'Plantes', fields: [title, { key: 'state', label: 'État', kind: 'choice', options: ['Ça va', 'Soif'] }, { key: 'due', label: 'Arrosage', kind: 'date' }, { key: 'note', label: 'Note', kind: 'text', default: 'chez-secret' }, { key: 'from', label: 'Vient de', kind: 'link', target: away }], templates: [{ key: 't', name: 'Modèle', values: { title: 'valeur-secrete' } }] } }], 'type.created'); // prettier-ignore
    const [care] = await made([{ op: 'type.create', type: { appId: app, name: 'Soins', fields: [title, { key: 'plant', label: 'Plante', kind: 'link', target: plants }] } }], 'type.created'); // prettier-ignore
    await write([{ op: 'type.update', type: plants, values: { fields: [...(await readStructure(db, ada, home)).types.find((t) => t.id === plants)!.fields, { key: 'cares', label: 'Soins faits', kind: 'rollup', from: { type: care, link: 'plant' }, op: 'count' }] } }]); // prettier-ignore
    const [board] = await made([{ op: 'view.create', view: { appId: app, name: 'Par état', kind: 'kanban', filter: { types: [plants] }, tables: { [plants!]: { where: { match: 'all', rules: [{ field: 'state', op: 'any', value: ['Soif'] }, { field: 'title', op: 'contains', value: 'nom-secret' }] } } } } }], 'view.created'); // prettier-ignore
    await write([{ op: 'view.create', view: { appId: app, name: 'Accueil', kind: 'overview', layout: { blocks: [{ view: board, size: 'm' }] } } }]); // prettier-ignore
    await write([
      { op: 'entry.create', type: plants, values: { title: 'Ficus-secret', state: 'Soif' } },
    ]);
    const press = (name: string, steps: object[]) => ({ op: 'routine.create', routine: { when: { kind: 'event', on: 'press', type: plants }, what: { kind: 'rule', name, if: {}, steps }, where: 'email', timeZone: 'Europe/Paris' } }); // prettier-ignore
    await write([
      press('Arrosée', [{ use: 'trame', name: 'Le noter', gesture: 'remember', input: { ops: [{ op: 'entry.create', type: care, values: { title: '{0.title}', plant: '{0.id}' } }] } }]), // prettier-ignore
      press('Écrire à Paul', [{ use: 'tool', name: 'Écrire', tool: 'Boîte-secrete', action: 'send', input: { to: 'secret@example.com' } }]), // prettier-ignore
      { op: 'routine.create', routine: { when: { kind: 'deadline', type: plants, field: 'due', days: [1], hour: 9 }, what: { kind: 'remind', text: 'À arroser demain' }, where: 'email', timeZone: 'Europe/Paris' } }, // prettier-ignore
    ]);
    const seen = await previewModel(db, ada, home, app);
    expect(seen.left.map((l) => l.name).sort()).toEqual(['Vient de', 'Écrire à Paul']);
    expect(seen.makes.map((x) => x.name).sort()).toEqual(['Plantes', 'Soins', 'Par état', 'Accueil', 'Arrosée', 'À arroser demain'].sort()); // prettier-ignore
    model = (await giveModel(db, ada, home, app)).id;
    const body = JSON.stringify(
      (await db.query('select body from models where id = $1', [model]).catch(() => ({ rows: [] }))).rows, // prettier-ignore
    );
    for (const text of [JSON.stringify(await readModel(db, model)), body])
      expect(text).not.toMatch(/secret|[0-9a-f]{8}-[0-9a-f]{4}-/i);
  });

  it('C13: another person adds it, it works, turned off; stopped, its link opens nothing', async () => {
    const change = await takeModel(db, ben, his, model, 'Europe/Paris');
    expect(change.state).toBe('applied');
    const there = await readStructure(db, ben, his);
    const mine = there.apps.find((a) => a.name === 'Jardin')!;
    expect(there.types.filter((t) => t.appId === mine.id).map((t) => t.name).sort()).toEqual(['Plantes', 'Soins']); // prettier-ignore
    const plants = there.types.find((t) => t.name === 'Plantes')!;
    expect(plants.fields.map((f) => f.label)).toEqual(['Nom', 'État', 'Arrosage', 'Note', 'Soins faits']); // prettier-ignore
    expect(plants.templates).toEqual([]);
    expect(there.views.find((v) => v.name === 'Par état')!.tables[plants.id]!.where!.rules).toHaveLength(1); // prettier-ignore
    const routines = await listRoutines(db, ben, his);
    expect(routines.length).toBe(2);
    expect(routines.every((r) => r.paused && r.accountId === ben.id)).toBe(true);
    expect(await listEntries(db, ben, his, { type: plants.id })).toHaveLength(0);
    // Twice: a second one beside the first, with a free name.
    expect((await takeModel(db, ben, his, model)).state).toBe('applied');
    await expect(stopModel(db, ben, model)).rejects.toMatchObject({ code: 'model_not_found' });
    expect((await listModels(db, ada, home))[0]).toMatchObject({ id: model, taken: 2 });
    await stopModel(db, ada, model);
    await expect(readModel(db, model)).rejects.toMatchObject({ code: 'model_not_found' });
    await expect(takeModel(db, ben, his, model)).rejects.toMatchObject({ code: 'model_not_found' });
    expect(await listModels(db, ada, home)).toEqual([]);
  });

  it('C15: only who owns the space gives a part of it', async () => {
    await expect(giveModel(db, ben, home, app)).rejects.toMatchObject({ status: 404 });
  });

  it('every ready app makes a whole model', async () => {
    for (const { id } of offeredApps('fr')) {
      const change = await takeReady(db, ada, home, id, { locale: 'fr' });
      const from = change.effects.find((e) => e.kind === 'app.created')!;
      const given = await giveModel(db, ada, home, from.id);
      expect((await takeModel(db, ben, his, given.id)).state).toBe('applied');
    }
  });
});
