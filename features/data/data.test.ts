import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { strFromU8, unzipSync } from 'fflate';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  createLogger,
  createVault,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, accountsRoutes } from '@trame/accounts';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { STRUCTURE_MIGRATIONS, structureRoutes } from '@trame/structure';
import { ENTRIES_MIGRATIONS, entriesRoutes } from '@trame/entries';
import { FILES_MIGRATIONS, filesRoutes, type DriveClient } from '@trame/files';
import { localFiles } from '@trame/adapter-local-files';
import { TOOLS_MIGRATIONS } from '@trame/tools';
import { MAIL_MIGRATIONS } from '@trame/mail';
import { copySpace, DATA_MIGRATIONS, dataRoutes } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe.skipIf(!adminUrl)('data: history filters, export and account deletion (spec 011)', () => {
  let test: TestDatabase;
  let db: Database;
  let dir: string;
  let app: Hono;
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const spaces: Record<string, string> = {};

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
      DATA_MIGRATIONS,
      TOOLS_MIGRATIONS,
      MAIL_MIGRATIONS,
    ]);
    dir = await mkdtemp(join(tmpdir(), 'trame-data-'));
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
    app.route('/', structureRoutes({ db }));
    app.route('/', filesRoutes({ db, originals, publicUrl: PUBLIC }));
    app.route('/', dataRoutes({ db, originals }));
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
    await withSystem(db, async (c) => {
      const make = async (name: string, kind: string, by: string) =>
        (
          await c.query(
            'insert into spaces (name, kind, created_by) values ($1, $2, $3) returning id',
            [name, kind, by],
          )
        ).rows[0].id as string;
      spaces.moi = await make('Moi', 'personal', ids.ada!);
      spaces.maison = await make('Maison', 'shared', ids.ada!);
      spaces.club = await make('Club', 'shared', ids.pia!);
      await c.query(
        `insert into members (space_id, account_id, role) values
         ($1, $4, 'owner'), ($2, $4, 'owner'), ($2, $5, 'propose'), ($3, $5, 'owner'), ($3, $4, 'edit')`,
        [spaces.moi, spaces.maison, spaces.club, ids.ada, ids.pia],
      );
    });
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  const json = async (r: Response) => (await r.json()) as Json;
  function call(method: string, path: string, body?: unknown, who = 'ada') {
    return app.request(path, {
      method,
      headers: { 'content-type': 'application/json', origin: PUBLIC, cookie: cookies[who]! },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }
  const change = (space: string, body: unknown, who = 'ada') =>
    call('POST', `/v1/spaces/${space}/changes`, body, who);
  function drop(space: string, name: string, text: string) {
    const form = new FormData();
    form.set('file', new File([text], name, { type: 'text/plain' }));
    return app.request(`/v1/spaces/${space}/uploads`, {
      method: 'POST',
      headers: { origin: PUBLIC, cookie: cookies.ada!, 'x-trame-upload': '1' },
      body: form,
    });
  }

  let houseApp = '';

  it('filters the history by who and by app, and pages it (C1, C2)', async () => {
    const S = spaces.maison!;
    const made = await json(
      await change(S, {
        ops: [
          { op: 'app.create', app: { name: 'Maison' } },
          {
            op: 'type.create',
            appOp: 0,
            type: { name: 'Achat', fields: [{ key: 'title', label: 'Titre', kind: 'text' }] },
          },
          { op: 'entry.create', typeOp: 1, type: null, values: { title: 'Lampe' } },
        ],
      }),
    );
    houseApp = made.effects[0].id;
    await change(S, {
      via: 'chat',
      access: 'Claude',
      ops: [{ op: 'entry.create', type: null, values: { text: 'idée' } }],
    });
    await change(
      S,
      { ops: [{ op: 'entry.create', type: null, values: { text: 'de pia' } }] },
      'pia',
    );
    const list = async (q: string) =>
      (await json(await call('GET', `/v1/spaces/${S}/changes?${q}`))).changes as Json[];

    expect(await list('')).toHaveLength(3);
    expect((await list('who=me')).map((c) => c.via)).toEqual(['console']);
    expect((await list('who=ai'))[0]).toMatchObject({ access: 'Claude', via: 'chat' });
    expect((await list('who=members'))[0]!.state).toBe('proposed');
    expect(await list('who=routines')).toEqual([]);
    expect(await list(`app=${houseApp}`)).toHaveLength(1);
    const all = await list('');
    expect(
      (await list(`before=${encodeURIComponent(all[0]!.createdAt)}`)).map((c) => c.id),
    ).toEqual(all.slice(1).map((c) => c.id));
    const sources = await json(await call('GET', `/v1/spaces/${S}/changes/sources`));
    expect(sources.sources).toEqual(['me', 'members', 'ai']);
  });

  it('exports everything readable as Markdown with the originals (C4)', async () => {
    const P = spaces.moi!;
    const up = await json(await drop(P, 'bail.txt', 'Bail signé le 2 mars'));
    const made = await json(
      await change(P, {
        ops: [
          { op: 'file.add', upload: up.upload },
          { op: 'app.create', app: { name: 'Logement' } },
          {
            op: 'type.create',
            appOp: 1,
            type: {
              name: 'Bail',
              fields: [
                { key: 'title', label: 'Titre', kind: 'text' },
                { key: 'rent', label: 'Loyer', kind: 'money', currency: 'EUR' },
                { key: 'docs', label: 'Documents', kind: 'file', multiple: true },
                { key: 'memo', label: 'Mémo', kind: 'text', long: true },
                { key: 'paid', label: 'Caution versée', kind: 'checkbox' },
              ],
            },
          },
          {
            op: 'entry.create',
            typeOp: 2,
            type: null,
            values: {
              title: 'Bail / atelier',
              rent: { amount: '850', currency: 'EUR' },
              docs: [{ fileOp: 0, role: 'signé' }],
              memo: 'Préavis de trois mois.',
              paid: true,
            },
            provenance: { rent: { how: 'read', from: 'bail.txt' } },
          },
          { op: 'entry.create', type: null, values: { text: 'Appeler la propriétaire' } },
          {
            op: 'skill.create',
            skill: {
              name: 'Relance',
              description: 'Le 1er du mois.',
              body: '1. Lire le bail',
              category: 'Logement',
            },
          },
        ],
      }),
    );
    expect(made.state).toBe('applied');
    await call('PUT', `/v1/spaces/${P}/looks`, { name: 'Zorglub', icon: 'box' });
    await call('POST', `/v1/spaces/${P}/habits`, { text: 'Les baux vont dans Maison' });

    const bails = made.effects[2].id as string;
    const viewed = await json(
      await change(P, {
        ops: [
          {
            op: 'view.create',
            view: { name: 'V', kind: 'table', tables: { [bails]: { summary: { rent: 'sum' } } } },
          },
        ],
      }),
    );
    expect(viewed.state).toBe('applied');

    const r = await call('GET', '/v1/me/export');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('application/zip');
    expect(r.headers.get('content-disposition')).toMatch(
      /attachment; filename="trame-export-\d{4}-\d{2}-\d{2}\.zip"/,
    );
    const zip = unzipSync(new Uint8Array(await r.arrayBuffer()));
    const names = Object.keys(zip);
    expect(names).toContain('README.md');
    const sheet = strFromU8(zip['Moi/Logement/Bail/Bail atelier.md']!);
    expect(sheet).toContain(`trame_id: ${made.effects[3].id}`);
    expect(sheet).toContain('# Bail / atelier');
    expect(sheet).toContain('- **Loyer** : 850.00 EUR');
    expect(sheet).toContain('[bail.txt](../../Fichiers/bail.txt) (signé)');
    expect(sheet).toContain('## Mémo\n\nPréavis de trois mois.');
    // A checkbox reads as a word, never « true » (spec 027).
    expect(sheet).toContain('- **Caution versée** : oui');
    expect(strFromU8(zip['Moi/Compétences/Relance.SKILL.md']!)).toBe(
      '---\nname: "Relance"\ndescription: "Le 1er du mois."\ncategory: "Logement"\n---\n\n1. Lire le bail\n',
    );
    // trame.json keeps everything as stored: fields, raw values, provenance, file places.
    const all = JSON.parse(strFromU8(zip['Moi/trame.json']!));
    expect(all).toMatchObject({ format: 'trame-export', version: 1, space: { name: 'Moi' } });
    const bail = all.collections.find((c: { name: string }) => c.name === 'Bail');
    expect(bail.fields.map((f: { kind: string }) => f.kind)).toEqual([
      'text',
      'money',
      'file',
      'text',
      'checkbox',
    ]);
    const kept = all.entries.find((e: { id: string }) => e.id === made.effects[3].id);
    expect(kept.values.paid).toBe(true);
    expect(kept.values.rent).toEqual({ amount: '850.00', currency: 'EUR' });
    expect(kept.provenance.rent).toEqual({ how: 'read', from: 'bail.txt' });
    expect(all.files[0]).toMatchObject({ name: 'bail.txt', place: 'Fichiers/bail.txt' });
    // The settings of a view are part of it (spec 034).
    expect(all.views).toContainEqual(
      expect.objectContaining({
        name: 'V',
        mode: null,
        tables: { [bails]: { summary: { rent: 'sum' } } },
      }),
    );
    expect(all.skills).toMatchObject([{ name: 'Relance', category: 'Logement' }]);
    expect([all.habits, all.looks[0].key]).toEqual([['Les baux vont dans Maison'], 'zorglub']);
    expect(strFromU8(zip['Moi/Fichiers/bail.txt']!)).toBe('Bail signé le 2 mars');
    expect(
      names.some((n) => n.startsWith('Moi/Notes/') && n.endsWith('Appeler la propriétaire.md')),
    ).toBe(true);
    expect(strFromU8(zip['Moi/Historique.md']!)).toContain('entry.create « Bail / atelier »');
    // Shared spaces the person reads are in it too; nothing from spaces they are not in.
    expect(names.some((n) => n.startsWith('Maison/Maison/Achat/'))).toBe(true);
    expect(names.some((n) => n.startsWith('Club/'))).toBe(true);
    expect((await call('GET', '/v1/me/export', undefined, 'nobody')).status).toBe(401);
  });

  it('128: exports some lists only, each in its format', async () => {
    const P = spaces.moi!;
    const get = async (query: string) => {
      const r = await call('GET', `/v1/me/export?${query}`);
      expect(r.status).toBe(200);
      return unzipSync(new Uint8Array(await r.arrayBuffer()));
    };
    const made = await json(
      await change(P, {
        ops: [
          { op: 'app.create', app: { name: 'Vente' } },
          {
            op: 'type.create',
            appOp: 0,
            type: {
              name: 'Achat',
              fields: [
                { key: 'title', label: 'Titre', kind: 'text' },
                { key: 'price', label: 'Prix', kind: 'money', currency: 'EUR' },
                { key: 'twice', label: 'Double', kind: 'formula', expr: 'price * 2' },
              ],
            },
          },
          {
            op: 'type.create',
            appOp: 0,
            type: {
              name: 'Lot',
              fields: [
                { key: 'title', label: 'Titre', kind: 'text' },
                { key: 'room', label: 'Pièce', kind: 'text' },
              ],
            },
          },
          {
            op: 'entry.create',
            typeOp: 1,
            type: null,
            values: { title: 'Lampe', price: { amount: '12.50', currency: 'EUR' } },
          },
        ],
      }),
    );
    expect(made.state, JSON.stringify(made)).toBe('applied');
    const [, bought, lot] = made.effects.map((e: Json) => e.id);

    // Two lists, one as a table and the other in both: nothing else of the space.
    const two = await get(`space=${P}&lists=${bought}:csv,${lot}:both`);
    expect(Object.keys(two).sort()).toEqual(['Moi/Vente/Achat.csv', 'Moi/Vente/Lot.csv']);
    // Amounts are bare, totals and formulas are in it.
    expect(strFromU8(two['Moi/Vente/Achat.csv']!)).toContain('Lampe;12,50;25,00');

    const both = await get(`space=${P}&lists=${bought}:both`);
    expect(Object.keys(both)).toContain('Moi/Vente/Achat/Lampe.md');
    expect(Object.keys(both)).toContain('Moi/Vente/Achat.csv');
    // The files of a chosen list come, and no other; the rest comes when asked.
    const bail = (await json(await call('GET', `/v1/spaces/${P}/structure`))).types.find(
      (t: Json) => t.name === 'Bail',
    );
    expect(Object.keys(await get(`space=${P}&lists=${bail.id}:csv`))).toContain(
      'Moi/Fichiers/bail.txt',
    );
    expect(Object.keys(both).some((n) => n.startsWith('Moi/Fichiers/'))).toBe(false);
    expect(Object.keys(await get(`space=${P}&lists=${bought}:md&rest=1`))).toEqual(
      expect.arrayContaining(['Moi/trame.json', 'Moi/Historique.md']),
    );
    // A whole space as tables, and a space one is not in.
    expect(Object.keys(await get(`space=${P}&as=csv`)).some((n) => n.startsWith('Maison'))).toBe(
      false,
    );
    expect((await call('GET', `/v1/me/export?space=${crypto.randomUUID()}`)).status).toBe(404);
    expect((await call('GET', `/v1/me/export?lists=${bought}:csv`)).status).toBe(400);
    expect((await call('GET', `/v1/me/export?space=${P}&lists=${bought}:pdf`)).status).toBe(400);
  });

  it('063: the copy in the Drive holds each sheet once, and writes only what changed', async () => {
    const drive = new Map<string, { name: string; path: string; text: string }>();
    const paths = new Map<string, string>();
    const calls: string[] = [];
    const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
    const client = {
      folder: async (_a: string, path: string[]) => {
        calls.push('folder');
        paths.set(path.join('/'), path.join('/'));
        return path.join('/');
      },
      upload: async (_a: string, f: { parent: string; name: string; bytes: Uint8Array }) => {
        const id = `d${drive.size + 1}`;
        calls.push('upload');
        drive.set(id, { name: f.name, path: f.parent, text: text(f.bytes) });
        return { id, link: '' };
      },
      rewrite: async (
        _a: string,
        id: string,
        f: { parent: string; name: string; bytes: Uint8Array },
      ) => {
        calls.push('rewrite');
        if (!drive.has(id)) return false;
        drive.set(id, { name: f.name, path: f.parent, text: text(f.bytes) });
        return true;
      },
      bin: async (_a: string, id: string) => void (calls.push('bin'), drive.delete(id)),
      refresh: async () => ({ accessToken: 'a', expiresAt: Date.now() + 3_600_000 }),
    } as unknown as DriveClient;
    const vault = createVault(Buffer.alloc(32, 7).toString('base64'));
    const deps = {
      db,
      originals: { kind: 'drive' as const, drive: client, vault },
      publicUrl: PUBLIC,
    };
    const ask = { accountId: ids.pia!, spaceId: spaces.club! };
    await expect(copySpace(deps, ask)).rejects.toMatchObject({ code: 'drive_not_connected' });
    await withSystem(db, (c) =>
      c.query("insert into drive_links (account_id, email, sealed) values ($1, 'p@x', $2)", [
        ids.pia,
        vault.seal('r', `drive:${ids.pia}`),
      ]),
    );
    const change = async (ops: Json[]) =>
      (await (
        await app.request(`/v1/spaces/${spaces.club}/changes`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin: PUBLIC, cookie: cookies.pia! },
          body: JSON.stringify({ ops }),
        })
      ).json()) as Json;
    const made = await change([
      { op: 'app.create', app: { name: 'Sorties' } },
      {
        op: 'type.create',
        appOp: 0,
        type: { name: 'Lieux', fields: [{ key: 'title', label: 'Nom', kind: 'text' }] },
      },
      { op: 'entry.create', type: null, typeOp: 1, values: { title: 'Lac' } },
      { op: 'entry.create', type: null, typeOp: 1, values: { title: 'Forêt' } },
    ]);
    const [lac, foret] = made.effects.slice(2).map((e: Json) => e.id as string);
    const first = await copySpace(deps, ask);
    expect(first.left).toBe(0);
    const places = () => [...drive.values()].map((f) => `${f.path}/${f.name}`);
    expect(places()).toEqual(
      expect.arrayContaining([
        'Trame/Copie/Club/README.md',
        'Trame/Copie/Club/Sorties/Lieux/Lac.md',
        'Trame/Copie/Club/Sorties/Lieux/Forêt.md',
      ]),
    );
    // Nothing changed: the Drive is not even asked for a folder.
    calls.length = 0;
    expect(await copySpace(deps, ask)).toEqual({ written: 0, removed: 0, left: 0 });
    expect(calls).toEqual([]);
    // Renamed: the same file, under its new name; deleted: in the bin.
    const count = drive.size;
    await change([
      { op: 'entry.update', entry: lac, values: { title: 'Grand lac' } },
      { op: 'entry.delete', entry: foret },
    ]);
    expect(await copySpace(deps, ask)).toEqual({ written: 1, removed: 1, left: 0 });
    expect(drive.size).toBe(count - 1);
    expect(places()).toContain('Trame/Copie/Club/Sorties/Lieux/Grand lac.md');
    // Taken away by the person in their Drive: written again when it changes.
    drive.clear();
    await change([{ op: 'entry.update', entry: lac, values: { title: 'Lac noir' } }]);
    expect((await copySpace(deps, ask)).written).toBe(1);
    expect(places()).toEqual(['Trame/Copie/Club/Sorties/Lieux/Lac noir.md']);
    // Someone outside the space copies nothing of it.
    await expect(
      copySpace(deps, { accountId: ids.pia!, spaceId: spaces.moi! }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('deletes the account only after the word, never a space others still share (C5, C6, C7)', async () => {
    const wrong = await json(await call('DELETE', '/v1/me', { confirm: 'oui' }));
    expect(wrong.error.code).toBe('confirm_mismatch');
    const blocked = await json(await call('DELETE', '/v1/me', { confirm: 'SUPPRIMER' }));
    expect(blocked.error).toMatchObject({
      code: 'account_last_owner',
      details: { spaces: ['Maison'] },
    });
    // Nothing was undone by the refusal.
    expect((await call('GET', '/v1/me')).status).toBe(200);

    await withSystem(db, (c) =>
      c.query("update members set role = 'owner' where space_id = $1 and account_id = $2", [
        spaces.maison,
        ids.pia,
      ]),
    );
    const done = await call('DELETE', '/v1/me', { confirm: 'SUPPRIMER' });
    expect(done.status).toBe(200);
    expect(await done.json()).toEqual({ removedSpaces: 1, leftSpaces: 2 });
    expect(done.headers.get('set-cookie')).toMatch(/trame_session=;/);
    expect((await call('GET', '/v1/me')).status).toBe(401);

    const state = await withSystem(db, async (c) => ({
      spaces: (await c.query('select name, created_by from spaces order by name')).rows,
      members: (
        await c.query('select count(*)::int as n from members where account_id = $1', [ids.ada])
      ).rows[0].n,
      account: (await c.query('select count(*)::int as n from accounts where id = $1', [ids.ada]))
        .rows[0].n,
      entries: (
        await c.query('select count(*)::int as n from entries where space_id = $1', [spaces.moi])
      ).rows[0].n,
      journal: (
        await c.query('select count(*)::int as n from journal where account_id = $1', [ids.ada])
      ).rows[0].n,
      deletions: (
        await c.query("select actor, account_id from journal where kind = 'account.deleted'")
      ).rows,
      actors: (
        await c.query(
          'select distinct actor from changes where space_id = $1 and account_id is null',
          [spaces.maison],
        )
      ).rows.map((r) => r.actor),
    }));
    expect(state.spaces).toEqual([
      { name: 'Club', created_by: ids.pia },
      { name: 'Maison', created_by: null },
    ]);
    expect(state).toMatchObject({ members: 0, account: 0, entries: 0, journal: 0, actors: [''] });
    expect(state.deletions).toEqual([{ actor: 'trame', account_id: null }]);
    // The journal still refuses any other change.
    await expect(
      withSystem(db, (c) => c.query('delete from journal where account_id = $1', [ids.pia])),
    ).rejects.toThrow(/append-only/);
    // The space's history no longer names the person.
    const history = await json(
      await call('GET', `/v1/spaces/${spaces.maison}/changes`, undefined, 'pia'),
    );
    expect(JSON.stringify(history)).not.toContain('ada@example.com');
    // Local originals of the removed space are gone from the store.
    const left = await readdir(dir, { recursive: true });
    expect(left.some((f) => String(f).endsWith('bail.txt'))).toBe(false);
  });
});
