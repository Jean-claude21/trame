import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { strToU8, zipSync } from 'fflate';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  createLogger,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, accountsRoutes } from '@trame/accounts';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ENTRIES_MIGRATIONS, entriesRoutes } from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import { localFiles } from '@trame/adapter-local-files';
import { importRoutes, inferField, planImport, readEntry } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** An export exactly as Jarvis writes it (packages/core/src/markdown.ts, exportMarkdown). */
const EXPORT: Record<string, string> = {
  'personnes/famille/christian.md':
    "---\nkind: personne\nid: ent_01\ncercle: 2\nderniere-interaction: 2026-08-06\nactif: true\nrelation: famille\norigine:\n  cercle: said\n  actif: inferred\n---\n\n# Christian\n\nMon frère.\n\n## Liens\n- mentions : [Toujours s'associer](../../arbre/resolutions/toujours-s-associer.md)\n",
  'personne/afi.md':
    '---\nkind: personne\nid: ent_02\ncercle: 1\nderniere-interaction: 2026-07-01\nactif: false\nrelation: famille\n---\n\n# Afi\n',
  'personne/kossi.md':
    '---\nkind: personne\nid: ent_03\ncercle: 3\nactif: true\nrelation: ami\n---\n\n# Kossi\n\nRencontré au club.\n',
  'arbre/resolutions/toujours-s-associer.md':
    "---\nkind: resolution\nid: ent_04\nmandat:\n  - communion\n  - travail\ntrigger: always-on\n---\n\n# Toujours s'associer\n\nÀ plusieurs.\n\n## Liens\n- pour : [Christian](../../personnes/famille/christian.md)\n",
  'papiers/passeport.md':
    '---\nkind: document\nid: ent_05\nexpire: 2031-03-02\n---\n\n# Passeport\n\nRenouveler six mois avant.\n\n[Passeport scan.pdf](passeport-scan.pdf)\n\n## Liens\n- appartient a : [Afi](../personne/afi.md)\n- mentions : [Idée](../note/idee.md)\n',
  'note/idee.md': '---\nkind: note\nid: ent_06\ntheme: voyage\n---\n\n# Idée\n\nPartir au Japon.\n',
  'README.md': '# Pas une fiche\n',
};
const PDF = '%PDF-1.4 un faux scan';

/** The files Jarvis's own `exportMarkdown` wrote (fixtures/jarvis-export), as its `.zip`. */
async function realExport(): Promise<Uint8Array> {
  const root = join(import.meta.dirname, 'fixtures', 'jarvis-export');
  const files: Record<string, Uint8Array> = {};
  for (const item of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!item.isFile()) continue;
    const full = join(item.parentPath, item.name);
    files[relative(root, full).split(sep).join('/')] = await readFile(full);
  }
  return zipSync(files);
}

function zipOf(files: Record<string, string>): Uint8Array {
  return zipSync(Object.fromEntries(Object.entries(files).map(([p, t]) => [p, strToU8(t)])));
}
const jarvisZip = () => zipOf({ ...EXPORT, 'papiers/passeport-scan.pdf': PDF });

describe('reading a Jarvis export (spec 020)', () => {
  it('reads the kind, title, text, fields, origin, file and links of an entry', () => {
    const exists = (path: string) => path === 'papiers/passeport-scan.pdf';
    const entry = readEntry(
      {
        path: 'papiers/passeport.md',
        front: {
          kind: 'document',
          id: 'ent_05',
          expire: '2031-03-02',
          origine: { expire: 'read' },
        },
        body: EXPORT['papiers/passeport.md']!.split('---\n')[2]!,
      },
      exists,
    );
    expect(entry).toMatchObject({
      kind: 'document',
      title: 'Passeport',
      text: 'Renouveler six mois avant.',
      fields: { expire: '2031-03-02' },
      origin: { expire: 'read' },
      file: { path: 'papiers/passeport-scan.pdf', name: 'Passeport scan.pdf' },
      links: [
        { role: 'appartient a', target: 'personne/afi.md' },
        { role: 'mentions', target: 'note/idee.md' },
      ],
    });
  });

  it('gives a title to an entry that has none', () => {
    expect(readEntry({ path: 'x/-.md', front: { kind: 'x' }, body: '' }, () => false).title).toBe(
      'Sans titre',
    );
  });

  it('deduces each field from the values, losing none', () => {
    const f = (values: unknown[]) => inferField('x', 'x', values, values.length, 'fr').kind;
    expect(f(['2026-01-02', '2025-12-31'])).toBe('date');
    expect(f([1, 2.5])).toBe('number');
    expect(f([true, false])).toBe('choice');
    expect(f([['a', 'b'], ['b']])).toBe('choice');
    expect(f(['en cours', 'fait', 'en cours'])).toBe('choice');
    expect(f(['2026-01-02T10:00:00Z'])).toBe('text');
    expect(f(['2026-02-30'])).toBe('text');
    expect(f([1, 'deux'])).toBe('text');
    expect(inferField('x', 'x', ['a\nb'], 1, 'fr')).toMatchObject({ kind: 'text', long: true });
  });

  it('renames a taken type and leaves notes as notes', () => {
    const entries = Object.entries(EXPORT)
      .filter(([p]) => p !== 'README.md')
      .map(([path, text]) => {
        const [, front, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text)!;
        const kind = /kind: (.+)/.exec(front!)![1]!;
        return readEntry({ path, front: { kind }, body: body! }, () => false);
      });
    const plan = planImport(entries, {
      locale: 'fr',
      typeTaken: (name) => name === 'Personne',
      appTaken: () => false,
    });
    expect(plan.types.map((t) => t.name)).toEqual(['Personne (Jarvis)', 'Resolution', 'Document']);
    expect(plan.notes).toBe(1);
  });
});

describe.skipIf(!adminUrl)('importing a Jarvis export into a space (spec 020)', () => {
  let test: TestDatabase;
  let db: Database;
  let dir: string;
  let app: Hono;
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  let space = '';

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
    ]);
    dir = await mkdtemp(join(tmpdir(), 'trame-import-'));
    const originals = { kind: 'local' as const, local: localFiles(dir) };
    app = new Hono();
    app.route(
      '/',
      accountsRoutes({
        db,
        mailer: { send: async () => {} },
        admins: [],
        publicUrl: PUBLIC,
        log: createLogger('error'),
      }),
    );
    app.route('/', entriesRoutes({ db }));
    app.route('/', importRoutes({ db, originals }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    for (const name of ['ada', 'pia']) {
      const r = await app.request('/auth/sign-up', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: PUBLIC },
        body: JSON.stringify({
          email: `${name}@example.com`,
          password: PASSWORD,
          confirm: PASSWORD,
          terms: true,
          locale: 'fr',
        }),
      });
      cookies[name] =
        `trame_session=${/trame_session=([^;]+)/.exec(r.headers.get('set-cookie')!)![1]}`;
      ids[name] = ((await r.json()) as Json).id;
    }
    space = await withSystem(db, async (c) => {
      const id = (
        await c.query(
          "insert into spaces (name, kind, created_by) values ('Maison', 'shared', $1) returning id",
          [ids.ada],
        )
      ).rows[0].id as string;
      await c.query(
        "insert into members (space_id, account_id, role) values ($1, $2, 'owner'), ($1, $3, 'propose')",
        [id, ids.ada, ids.pia],
      );
      return id;
    });
    // A type « Personne » is already there: the import must not touch it.
    const made = await app.request(`/v1/spaces/${space}/changes`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: PUBLIC, cookie: cookies.ada! },
      body: JSON.stringify({
        ops: [
          {
            op: 'type.create',
            type: { name: 'Personne', fields: [{ key: 'title', label: 'Nom', kind: 'text' }] },
          },
        ],
      }),
    });
    expect(made.status).toBe(201);
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  function send(bytes: Uint8Array, preview: boolean, who = 'ada') {
    const form = new FormData();
    form.set('file', new File([bytes as Uint8Array<ArrayBuffer>], 'Moi 2026-12-21.zip'));
    return app.request(`/v1/spaces/${space}/import${preview ? '?preview=1' : ''}`, {
      method: 'POST',
      headers: { origin: PUBLIC, cookie: cookies[who]!, 'x-trame-upload': '1' },
      body: form,
    });
  }
  const count = (table: string) =>
    withSystem(db, async (c) =>
      Number((await c.query(`select count(*) from ${table}`)).rows[0].count),
    );

  it('shows what will be made and writes nothing (C2)', async () => {
    const before = await count('changes');
    const r = await send(jarvisZip(), true);
    expect(r.status).toBe(200);
    const plan = (await r.json()) as Json;
    expect(plan).toMatchObject({ app: 'Jarvis', notes: 1, links: 3, textLinks: 1, files: 1 });
    expect(plan.types.map((t: Json) => [t.name, t.count])).toEqual([
      ['Resolution', 1],
      ['Document', 1],
      ['Personne (Jarvis)', 3],
    ]);
    const person = plan.types[2].fields.map((f: Json) => [f.label, f.kind]);
    expect(person).toEqual([
      ['Titre', 'text'],
      ['Texte', 'text'],
      ['Cercle', 'number'],
      ['Derniere interaction', 'date'],
      ['Actif', 'choice'],
      ['Relation', 'choice'],
      ['Mentions', 'link'],
    ]);
    expect(await count('changes')).toBe(before);
  });

  it('refuses what is not a Jarvis export, and a person who cannot modify (C8, C9)', async () => {
    const before = await count('changes');
    const bad = await send(strToU8('pas un zip'), true);
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as Json).error.code).toBe('import_unreadable');
    const none = await send(zipOf({ 'README.md': '# Rien' }), false);
    expect(((await none.json()) as Json).error.code).toBe('import_not_jarvis');
    const empty = await send(new Uint8Array(), false);
    expect(empty.status).toBe(400);
    const pia = await send(jarvisZip(), false, 'pia');
    expect(pia.status).toBe(403);
    expect(await count('changes')).toBe(before);
  });

  it('imports types, values, notes, file and links through Changes (C3–C7)', async () => {
    const r = await send(jarvisZip(), false);
    const report = (await r.json()) as Json;
    expect(report.error).toBeUndefined();
    expect(r.status).toBe(201);
    expect(report).toMatchObject({ entries: 6, filesSkipped: [] });
    expect(report.changes.length).toBe(5);

    const rows = await withSystem(
      db,
      async (c) =>
        (
          await c.query(
            `select e.id, e.values, e.provenance, t.name as type, a.name as app
             from entries e left join types t on t.id = e.type_id left join apps a on a.id = t.app_id
            where e.space_id = $1`,
            [space],
          )
        ).rows as Json[],
    );
    const by = (title: string) => rows.find((row) => row.values.title === title)!;
    const christian = by('Christian');
    const resolution = by("Toujours s'associer");
    expect(christian).toMatchObject({ type: 'Personne (Jarvis)', app: 'Jarvis' });
    expect(christian.values).toMatchObject({
      text: 'Mon frère.',
      cercle: 2,
      derniere_interaction: '2026-08-06',
      actif: 'oui',
      relation: 'famille',
      mentions: [resolution.id],
    });
    expect(christian.provenance).toMatchObject({
      cercle: { how: 'said', from: 'Jarvis' },
      actif: { how: 'deduced', from: 'Jarvis' },
    });
    expect(resolution.values).toMatchObject({
      mandat: ['communion', 'travail'],
      trigger: 'always-on',
      pour: [christian.id],
    });

    const passport = by('Passeport');
    expect(passport.values.expire).toBe('2031-03-02');
    expect(passport.values.appartient_a).toEqual([by('Afi').id]);
    expect(passport.values.text).toContain('- mentions : Idée');
    const file = await withSystem(
      db,
      async (c) => (await c.query('select id, name from files where space_id = $1', [space])).rows,
    );
    expect(file).toEqual([{ id: passport.values.file[0].file, name: 'Passeport scan.pdf' }]);

    const note = by('Idée');
    expect(note.type).toBeNull();
    expect(note.values.text).toContain('Partir au Japon.');
    expect(note.values.text).toContain('- Theme : voyage');

    // The type that was there is untouched; every batch is in the history, applied.
    const types = await withSystem(
      db,
      async (c) =>
        (
          await c.query('select name, fields from types where space_id = $1 order by created_at', [
            space,
          ])
        ).rows as Json[],
    );
    expect(types[0]).toMatchObject({ name: 'Personne' });
    expect(types[0]!.fields).toHaveLength(1);
    const changes = await withSystem(
      db,
      async (c) =>
        (
          await c.query(
            "select said, state, via from changes where said like 'Import depuis Jarvis%' order by created_at",
            [],
          )
        ).rows as Json[],
    );
    expect(changes.map((c) => c.said)).toEqual(
      [1, 2, 3, 4, 5].map((n) => `Import depuis Jarvis · lot ${n}`),
    );
    expect(changes.every((c) => c.state === 'applied' && c.via === 'console')).toBe(true);
  });

  it('a second import makes a second app, never touching the first (C6)', async () => {
    const r = await send(jarvisZip(), true);
    const plan = (await r.json()) as Json;
    expect(plan.app).toBe('Jarvis 2');
    expect(plan.types.map((t: Json) => t.name)).toEqual([
      'Resolution (Jarvis)',
      'Document (Jarvis)',
      'Personne (Jarvis 2)',
    ]);
  });

  it('imports an export written by Jarvis itself, every entry and link (C3, C4, C9)', async () => {
    const preview = (await (await send(await realExport(), true)).json()) as Json;
    expect(preview.types.map((t: Json) => [t.name, t.count])).toEqual([
      ['Resolution (Jarvis)', 2],
      ['Apprentissage', 1],
      ['Permi', 1],
      ['Personne (Jarvis 2)', 3],
      ['Journal', 2],
    ]);
    expect(preview).toMatchObject({ notes: 1, links: 3, textLinks: 0, files: 0 });
    const r = await send(await realExport(), false);
    const report = (await r.json()) as Json;
    expect(report.error).toBeUndefined();
    expect(report.entries).toBe(10);
    const journal = await withSystem(
      db,
      async (c) =>
        (
          await c.query(
            `select e.values from entries e join types t on t.id = e.type_id
            where e.space_id = $1 and t.name = 'Journal' and e.values->>'date' = '2026-09-01'`,
            [space],
          )
        ).rows[0].values as Json,
    );
    expect(journal.title).toBe('Journal — 2026-09-01');
    expect(journal.text).toContain('## Résumé');
    expect(journal.mentions).toHaveLength(1);
    // Undone in full for the next test: newest batch first.
    for (const id of [...report.changes].reverse()) {
      const undo = await app.request(`/v1/spaces/${space}/changes/${id}/undo`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: PUBLIC, cookie: cookies.ada! },
        body: '{}',
      });
      expect(undo.status).toBe(200);
    }
  });

  it('undoes a batch on its own: the links go, the entries stay (C7)', async () => {
    const last = await withSystem(
      db,
      async (c) =>
        (
          await c.query(
            "select id from changes where said = 'Import depuis Jarvis · lot 5' and space_id = $1 order by created_at limit 1",
            [space],
          )
        ).rows[0].id as string,
    );
    const r = await app.request(`/v1/spaces/${space}/changes/${last}/undo`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: PUBLIC, cookie: cookies.ada! },
      body: '{}',
    });
    expect(r.status).toBe(200);
    const christian = await withSystem(
      db,
      async (c) =>
        (
          await c.query(
            "select values from entries where space_id = $1 and values->>'title' = 'Christian'",
            [space],
          )
        ).rows[0].values as Json,
    );
    expect(christian.mentions).toBeUndefined();
    expect(christian.cercle).toBe(2);
  });
});
