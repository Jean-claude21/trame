import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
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
import { STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ENTRIES_MIGRATIONS, entriesRoutes } from './index.ts';
import { localFiles } from '@trame/adapter-local-files';
import { FILES_MIGRATIONS, filesRoutes, type DriveClient, type Originals } from '@trame/files';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** A Drive in memory: what the adapter would do, with the calls kept for the checks. */
function fakeDrive() {
  const stored = new Map<string, { name: string; parent: string; bytes: Uint8Array }>();
  const folders = new Map<string, string>();
  const calls: string[] = [];
  const client: DriveClient = {
    authUrl: (state) =>
      `https://drive.test/auth?scope=drive.file&state=${encodeURIComponent(state)}`,
    exchange: async (code) => {
      calls.push(`exchange:${code}`);
      if (code !== 'good') throw new Error('bad code');
      return {
        refreshToken: 'refresh-1',
        accessToken: 'access-1',
        expiresAt: Date.now() + 3e6,
        email: 'pia@gmail.test',
      };
    },
    refresh: async (rt) => {
      calls.push(`refresh:${rt}`);
      return { accessToken: 'access-2', expiresAt: Date.now() + 3e6 };
    },
    revoke: async (rt) => {
      calls.push(`revoke:${rt}`);
    },
    folder: async (_access, path) => {
      const key = path.join('/');
      if (!folders.has(key)) folders.set(key, `folder-${folders.size + 1}`);
      return folders.get(key)!;
    },
    upload: async (_access, input) => {
      const id = `drive-${stored.size + 1}`;
      stored.set(id, { name: input.name, parent: input.parent, bytes: input.bytes });
      return { id, link: `https://drive.test/file/${id}` };
    },
    download: async (_access, id) => stored.get(id)?.bytes ?? null,
    folderLink: async (_access, name) =>
      folders.has(name) ? `https://drive.test/folders/${folders.get(name)}` : null,
    rewrite: async () => false,
    bin: async () => undefined,
  };
  return { client, stored, folders, calls };
}

describe.skipIf(!adminUrl)(
  'files: originals in the Drive, referenced by entries (spec 008)',
  () => {
    let test: TestDatabase;
    let db: Database;
    let dir: string;
    const cookies: Record<string, string> = {};
    const ids: Record<string, string> = {};
    let space = '';
    let leaseType = '';
    let app: Hono;

    function server(originals: Originals) {
      const h = new Hono();
      h.route(
        '/',
        accountsRoutes({
          db,
          mailer: { send: async () => {} },
          admins: [],
          publicUrl: PUBLIC,
          log: createLogger('error'),
        }),
      );
      h.route('/', entriesRoutes({ db }));
      h.route('/', filesRoutes({ db, originals, publicUrl: PUBLIC }));
      h.onError((error, c) => {
        const { status, body } = toErrorBody(error);
        return c.json(body, status as 400);
      });
      return h;
    }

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
      dir = await mkdtemp(join(tmpdir(), 'trame-files-'));
      app = server({ kind: 'local', local: localFiles(dir) });
      for (const name of ['ada', 'pia', 'leo']) {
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
          "insert into members (space_id, account_id, role) values ($1, $2, 'owner'), ($1, $3, 'propose'), ($1, $4, 'read')",
          [id, ids.ada, ids.pia, ids.leo],
        );
        return id;
      });
    });

    afterAll(async () => {
      await db?.end();
      await test?.drop();
      if (dir) await rm(dir, { recursive: true, force: true });
    });

    const json = async (r: Response) => (await r.json()) as Json;
    function call(method: string, path: string, body?: unknown, who = 'ada', on = app) {
      return on.request(path, {
        method,
        headers: { 'content-type': 'application/json', origin: PUBLIC, cookie: cookies[who]! },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    }
    function drop(name: string, type: string, text: string, who = 'ada', on = app, appId?: string) {
      const form = new FormData();
      form.set('file', new File([text], name, { type }));
      if (appId) form.set('app', appId);
      return on.request(`/v1/spaces/${space}/uploads`, {
        method: 'POST',
        headers: { origin: PUBLIC, cookie: cookies[who]!, 'x-trame-upload': '1' },
        body: form,
      });
    }
    const change = (body: unknown, who = 'ada') =>
      call('POST', `/v1/spaces/${space}/changes`, body, who);
    const files = async (who = 'ada') =>
      (await json(await call('GET', `/v1/spaces/${space}/files`, undefined, who))).files as Json[];

    it('drops an original and files it with an entry in one undoable Change (C2, C3, C5, C6)', async () => {
      const made = await json(
        await change({
          ops: [
            { op: 'app.create', app: { name: 'Logement' } },
            {
              op: 'type.create',
              appOp: 0,
              type: {
                name: 'Bail',
                fields: [
                  { key: 'title', label: 'Titre', kind: 'text' },
                  { key: 'docs', label: 'Documents', kind: 'file', multiple: true },
                ],
              },
            },
          ],
        }),
      );
      leaseType = made.effects[1].id;
      const appId = made.effects[0].id;

      const dropped = await drop(
        'bail.txt',
        'text/plain',
        'Bail signé le 3 mars, loyer 850 €',
        'ada',
        app,
        appId,
      );
      expect(dropped.status).toBe(201);
      const up = await json(dropped);
      expect(up).toMatchObject({
        name: 'bail.txt',
        size: Buffer.byteLength('Bail signé le 3 mars, loyer 850 €'),
      });
      expect(up.sha256).toMatch(/^[0-9a-f]{64}$/);
      // Held, not yet a file of the space.
      expect(await files()).toEqual([]);

      const filed = await json(
        await change({
          ops: [
            { op: 'file.add', upload: up.upload },
            {
              op: 'entry.create',
              type: leaseType,
              values: { title: 'Bail rue Haute', docs: [{ fileOp: 0, role: 'bail signé' }] },
            },
          ],
        }),
      );
      expect(filed.state).toBe('applied');
      const list = await files();
      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({
        name: 'bail.txt',
        path: 'Trame › Logement',
        uses: 1,
        store: 'local',
      });

      const one = await json(await call('GET', `/v1/spaces/${space}/files/${list[0]!.id}`));
      expect(one.text).toBe('Bail signé le 3 mars, loyer 850 €');
      expect(one.usedBy[0]).toMatchObject({ key: 'docs', role: 'bail signé' });

      // The same upload cannot be filed twice.
      const again = await json(await change({ ops: [{ op: 'file.add', upload: up.upload }] }));
      expect(again.error).toMatchObject({ code: 'upload_not_found', details: { op: 0 } });

      // Undo: the entry goes, then the file.
      expect((await call('POST', `/v1/spaces/${space}/changes/${filed.id}/undo`)).status).toBe(200);
      expect(await files()).toEqual([]);
    });

    it('serves a sound or a video in parts, and never runs what it serves (spec 035, C8)', async () => {
      const up = await json(await drop('clip.mp4', 'video/mp4', '0123456789'));
      const filed = await json(await change({ ops: [{ op: 'file.add', upload: up.upload }] }));
      const id = filed.effects[0].id as string;
      const get = (range?: string) =>
        app.request(`/v1/spaces/${space}/files/${id}/content`, {
          headers: { cookie: cookies.ada!, ...(range ? { range } : {}) },
        });
      const whole = await get();
      expect(whole.status).toBe(200);
      expect(whole.headers.get('content-type')).toBe('video/mp4');
      expect(whole.headers.get('accept-ranges')).toBe('bytes');
      expect(whole.headers.get('content-security-policy')).toContain('sandbox');
      for (const [asked, text, said] of [
        ['bytes=2-4', '234', 'bytes 2-4/10'],
        ['bytes=7-', '789', 'bytes 7-9/10'],
        ['bytes=-3', '789', 'bytes 7-9/10'],
        ['bytes=5-99', '56789', 'bytes 5-9/10'],
      ] as const) {
        const part = await get(asked);
        expect(part.status).toBe(206);
        expect(part.headers.get('content-range')).toBe(said);
        expect(await part.text()).toBe(text);
      }
      expect((await get('bytes=10-')).status).toBe(416);
      await change({ ops: [{ op: 'file.forget', file: id }] });
    });

    it('never duplicates a content, refuses unknown references and forgetting a used file (C4, C6, C9)', async () => {
      const up = await json(await drop('photo.png', 'image/png', 'PNG-bytes-1'));
      const filed = await json(await change({ ops: [{ op: 'file.add', upload: up.upload }] }));
      const fileId = filed.effects[0].id as string;
      const twin = await json(await drop('copie.png', 'image/png', 'PNG-bytes-1'));
      expect(twin).toEqual({ duplicate: fileId, name: 'photo.png' });

      const unknown = await json(
        await change({
          ops: [
            {
              op: 'entry.create',
              type: leaseType,
              values: {
                title: 'X',
                docs: [{ file: '00000000-0000-4000-8000-000000000000', role: '' }],
              },
            },
          ],
        }),
      );
      expect(unknown.error.code).toBe('value_file_invalid');

      const used = await json(
        await change({
          ops: [
            { op: 'entry.create', type: leaseType, values: { title: 'Photos', docs: [fileId] } },
          ],
        }),
      );
      const refused = await json(await change({ ops: [{ op: 'file.forget', file: fileId }] }));
      expect(refused.error).toMatchObject({ code: 'file_in_use', details: { count: 1 } });

      await change({ ops: [{ op: 'entry.delete', entry: used.effects[0].id }] });
      const forgot = await json(await change({ ops: [{ op: 'file.forget', file: fileId }] }));
      expect(forgot.state).toBe('applied');
      expect(forgot.ops[0]).toMatchObject({ name: 'photo.png' });
      expect((await files()).some((f) => f.id === fileId)).toBe(false);
      await call('POST', `/v1/spaces/${space}/changes/${forgot.id}/undo`);
      expect((await files()).some((f) => f.id === fileId)).toBe(true);
    });

    it('keeps versions, undoable, and serves content safely (C7, C8)', async () => {
      const first = await json(await drop('note.txt', 'text/plain', 'version une'));
      const fileId = (await json(await change({ ops: [{ op: 'file.add', upload: first.upload }] })))
        .effects[0].id as string;
      const second = await json(await drop('note-v2.txt', 'text/plain', 'version deux'));
      const versioned = await json(
        await change({ ops: [{ op: 'file.version', file: fileId, upload: second.upload }] }),
      );
      let one = await json(await call('GET', `/v1/spaces/${space}/files/${fileId}`));
      expect(one.file.name).toBe('note-v2.txt');
      expect(one.file.versions).toHaveLength(1);
      expect(one.file.versions[0]).toMatchObject({ name: 'note.txt', size: 11 });
      expect(one.text).toBe('version deux');

      const content = await call('GET', `/v1/spaces/${space}/files/${fileId}/content`);
      expect(content.headers.get('content-type')).toBe('text/plain');
      expect(content.headers.get('content-disposition')).toMatch(/^inline/);
      expect(content.headers.get('content-security-policy')).toContain('sandbox');
      expect(await content.text()).toBe('version deux');

      await call('POST', `/v1/spaces/${space}/changes/${versioned.id}/undo`);
      one = await json(await call('GET', `/v1/spaces/${space}/files/${fileId}`));
      expect(one.file).toMatchObject({ name: 'note.txt', versions: [] });

      // HTML could run in the page: it is only ever downloaded.
      const page = await json(await drop('page.html', 'text/html', '<script>alert(1)</script>'));
      const pageId = (await json(await change({ ops: [{ op: 'file.add', upload: page.upload }] })))
        .effects[0].id as string;
      const served = await call('GET', `/v1/spaces/${space}/files/${pageId}/content`);
      expect(served.headers.get('content-type')).toBe('application/octet-stream');
      expect(served.headers.get('content-disposition')).toMatch(/^attachment/);
    });

    it('stores a PDF whole even when its reader takes over the bytes (C2, C5)', async () => {
      // pdf.js transfers the buffer it reads: the original must not be stored empty afterwards.
      const greedy = server({
        kind: 'local',
        local: localFiles(dir),
        pdf: async (bytes) => {
          structuredClone(bytes.buffer, { transfer: [bytes.buffer as ArrayBuffer] });
          return 'Devis cuisine 4 800 EUR';
        },
      });
      const body = '%PDF-1.4 un devis';
      const up = await json(await drop('devis.pdf', 'application/pdf', body, 'ada', greedy));
      expect(up.size).toBe(body.length);
      const fileId = (await json(await change({ ops: [{ op: 'file.add', upload: up.upload }] })))
        .effects[0].id as string;
      const one = await json(
        await call('GET', `/v1/spaces/${space}/files/${fileId}`, undefined, 'ada', greedy),
      );
      expect(one.text).toBe('Devis cuisine 4 800 EUR');
      const served = await call(
        'GET',
        `/v1/spaces/${space}/files/${fileId}/content`,
        undefined,
        'ada',
        greedy,
      );
      expect(served.headers.get('content-type')).toBe('application/pdf');
      expect(await served.text()).toBe(body);
    });

    it('lets a proposer drop and propose, a reader only read (C3, C11)', async () => {
      const up = await json(await drop('devis.txt', 'text/plain', 'Devis plombier 240 €', 'pia'));
      const proposed = await json(
        await change({ ops: [{ op: 'file.add', upload: up.upload }] }, 'pia'),
      );
      expect(proposed.state).toBe('proposed');
      // Whoever decides reads which file it is.
      expect(proposed.ops[0]).toMatchObject({ op: 'file.add', name: 'devis.txt' });
      expect((await files()).some((f) => f.name === 'devis.txt')).toBe(false);
      const accepted = await json(
        await call('POST', `/v1/spaces/${space}/changes/${proposed.id}/accept`),
      );
      expect(accepted.state).toBe('applied');
      const devis = (await files('leo')).find((f) => f.name === 'devis.txt')!;
      expect(devis.ownerId).toBe(ids.pia);

      expect((await drop('x.txt', 'text/plain', 'lecture', 'leo')).status).toBe(403);
      expect(
        (await call('GET', `/v1/spaces/${space}/files/${devis.id}/content`, undefined, 'leo'))
          .status,
      ).toBe(200);
    });

    it('connects a Drive with a sealed token, stores there, and disconnects (C1, C2, C8)', async () => {
      const fake = fakeDrive();
      const vault = createVault(Buffer.alloc(32, 7).toString('base64'));
      const both = { on: true };
      const drive = server({
        kind: 'drive',
        drive: fake.client,
        vault,
        shared: async (_id, email) => both.on && email === 'pia@gmail.test',
      });

      expect(await json(await call('GET', '/v1/me/drive', undefined, 'pia', drive))).toEqual({
        store: 'drive',
        connected: false,
        email: '',
      });
      const refused = await json(await drop('a.txt', 'text/plain', 'sans drive', 'pia', drive));
      expect(refused.error.code).toBe('drive_not_connected');

      const { url } = await json(
        await call('POST', '/v1/me/drive/connect', { back: '/s/x/settings' }, 'pia', drive),
      );
      expect(url).toContain('scope=drive.file');
      const state = decodeURIComponent(/state=([^&]+)/.exec(url)![1]!);

      // One character changed inside the sealed state: the vault refuses it.
      const tampered = `${state.slice(0, 12)}${state[12] === 'A' ? 'B' : 'A'}${state.slice(13)}`;
      const forged = await drive.request(
        `/auth/drive/callback?code=good&state=${encodeURIComponent(tampered)}`,
        { headers: { cookie: cookies.pia! } },
      );
      expect(forged.headers.get('location')).toBe(`${PUBLIC}/?drive=failed`);
      const back = await drive.request(
        `/auth/drive/callback?code=good&state=${encodeURIComponent(state)}`,
        { headers: { cookie: cookies.pia! } },
      );
      expect(back.status).toBe(302);
      expect(back.headers.get('location')).toBe(`${PUBLIC}/s/x/settings?drive=connected`);
      expect(await json(await call('GET', '/v1/me/drive', undefined, 'pia', drive))).toMatchObject({
        connected: true,
        email: 'pia@gmail.test',
      });
      // The refresh token is never kept in clear.
      const sealed = await withSystem(
        db,
        async (c) =>
          (await c.query('select sealed from drive_links where account_id = $1', [ids.pia])).rows[0]
            .sealed as string,
      );
      expect(sealed).not.toContain('refresh-1');

      const up = await json(
        await drop('facture.txt', 'text/plain', 'Facture eau 42 €', 'pia', drive),
      );
      expect(fake.folders.has('Trame')).toBe(true);
      const stored = [...fake.stored.values()].at(-1)!;
      expect(stored.name).toBe('facture.txt');
      const filed = await json(
        await change({ ops: [{ op: 'file.add', upload: up.upload }] }, 'pia'),
      );
      // pia proposes; ada accepts, and the original stays in pia's Drive.
      await call('POST', `/v1/spaces/${space}/changes/${filed.id}/accept`, undefined, 'ada', drive);
      const fileId = (await files()).find((f) => f.name === 'facture.txt')!.id as string;
      const read = await call(
        'GET',
        `/v1/spaces/${space}/files/${fileId}/content`,
        undefined,
        'ada',
        drive,
      );
      expect(await read.text()).toBe('Facture eau 42 €');

      // Gone from the Drive: marked missing, entries keep the reference.
      fake.stored.clear();
      const gone = await json(
        await call('GET', `/v1/spaces/${space}/files/${fileId}/content`, undefined, 'ada', drive),
      );
      expect(gone.error.code).toBe('file_missing');
      expect((await files()).find((f) => f.id === fileId)!.missingSince).toBeTruthy();

      const folder = async () =>
        (await json(await call('GET', '/v1/me/drive/folder', undefined, 'pia', drive))).url;
      fake.folders.clear();
      expect(await folder()).toBeNull();
      fake.folders.set('Trame', 'folder-1');
      expect(await folder()).toBe('https://drive.test/folders/folder-1');

      // Another link rests on the same consent (spec 076, D1): it is not withdrawn there.
      expect((await call('DELETE', '/v1/me/drive', undefined, 'pia', drive)).status).toBe(204);
      expect(fake.calls).not.toContain('revoke:refresh-1');
      expect(await folder()).toBeNull();
      both.on = false;
      const again = await json(await call('POST', '/v1/me/drive/connect', {}, 'pia', drive));
      const proof = /state=([^&]+)/.exec(again.url)![1]!;
      await call('GET', `/auth/drive/callback?code=good&state=${proof}`, undefined, 'pia', drive);
      expect((await call('DELETE', '/v1/me/drive', undefined, 'pia', drive)).status).toBe(204);
      expect(fake.calls).toContain('revoke:refresh-1');
      expect(
        (await json(await call('GET', '/v1/me/drive', undefined, 'pia', drive))).connected,
      ).toBe(false);
    });

    it('searches by words across entries, notes and files, accents ignored (spec 010)', async () => {
      const find = async (q: string, who = 'ada') =>
        json(
          await call(
            'GET',
            `/v1/spaces/${space}/search?q=${encodeURIComponent(q)}`,
            undefined,
            who,
          ),
        );
      const made = await json(
        await change({
          ops: [
            {
              op: 'type.create',
              type: {
                name: 'Local',
                fields: [
                  { key: 'title', label: 'Titre', kind: 'text' },
                  { key: 'notes', label: 'Notes', kind: 'text' },
                ],
              },
            },
            { op: 'entry.create', type: leaseType, values: { title: 'Bail de l’atelier' } },
            {
              op: 'entry.create',
              typeOp: 0,
              type: null,
              values: { title: 'Cave', notes: 'bail atelier' },
            },
            { op: 'entry.create', type: null, values: { text: 'Acheter des LÉGUMES pour Œuvre' } },
          ],
        }),
      );
      expect(made.error).toBeUndefined();
      const [, atelier, cave, note] = made.effects.map((e: Json) => e.id as string);
      const up = await json(
        await drop(
          'facture-électricité.txt',
          'text/plain',
          'Facture EDF : consommation de l’hiver, 84 kWh au compteur.',
        ),
      );
      expect(
        (await json(await change({ ops: [{ op: 'file.add', upload: up.upload }] }))).state,
      ).toBe('applied');

      // Every word, accents and case ignored; titles first.
      const both = await find('BAIL atelier');
      expect(both.error).toBeUndefined();
      expect(both.entries.map((e: Json) => e.id).slice(0, 2)).toEqual([atelier, cave]);
      expect((await find('legumes oeuvre')).entries.map((e: Json) => e.id)).toEqual([note]);
      expect((await find('atelier zebre')).entries).toEqual([]);
      // The type's name is searched too.
      expect((await find('bail')).entries.length).toBeGreaterThanOrEqual(2);

      // Files: by name and by read text, with a snippet around the word.
      const byName = await find('electricite');
      expect(byName.files.map((f: Json) => f.name)).toContain('facture-électricité.txt');
      const byText = await find('compteur');
      expect(byText.files[0]).toMatchObject({ name: 'facture-électricité.txt' });
      expect(byText.files[0].snippet).toContain('84 kWh au compteur');

      // Members only; deleted entries do not come back.
      expect((await find('atelier', 'leo')).entries.length).toBe(2);
      const outsider = await app.request('/auth/sign-up', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: PUBLIC },
        body: JSON.stringify({
          email: 'zoe@example.com',
          password: PASSWORD,
          confirm: PASSWORD,
          terms: true,
          locale: 'fr',
        }),
      });
      cookies.zoe = `trame_session=${/trame_session=([^;]+)/.exec(outsider.headers.get('set-cookie')!)![1]}`;
      expect(
        (await call('GET', `/v1/spaces/${space}/search?q=bail`, undefined, 'zoe')).status,
      ).toBe(404);
      await change({ ops: [{ op: 'entry.delete', entry: cave }] });
      expect((await find('atelier')).entries.map((e: Json) => e.id)).toEqual([atelier]);
      expect(await find('   ')).toEqual({ entries: [], files: [] });
    });
  },
);
