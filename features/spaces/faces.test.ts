import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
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
import { ACCOUNTS_MIGRATIONS, accountsRoutes, type OutgoingMail } from '@trame/accounts';
import { listPeople, SPACES_MIGRATIONS, spacesRoutes } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';
/** The first bytes of a JPEG, then nothing of interest. */
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7)]);

describe.skipIf(!adminUrl)('photos of people (spec 119)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let space: string;
  const outbox: OutgoingMail[] = [];
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};

  const send = (method: string, path: string, who?: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(who ? { cookie: cookies[who]! } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const adasPhoto = (who?: string) =>
    send('GET', `/v1/spaces/${space}/people/${ids.ada}/photo`, who);

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS, SPACES_MIGRATIONS]);
    const mailer = { send: async (mail: OutgoingMail) => void outbox.push(mail) };
    app = new Hono();
    app.route(
      '/',
      accountsRoutes({ db, mailer, admins: [], publicUrl: PUBLIC, log: createLogger('error') }),
    );
    app.route('/', spacesRoutes({ db, mailer, publicUrl: PUBLIC }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    for (const name of ['ada', 'bob', 'eve']) {
      const response = await send('POST', '/auth/sign-up', undefined, {
        email: `${name}@example.com`,
        password: PASSWORD,
        confirm: PASSWORD,
        terms: true,
        locale: 'fr',
      });
      cookies[name] =
        `trame_session=${/trame_session=([^;]+)/.exec(response.headers.get('set-cookie')!)![1]}`;
      ids[name] = ((await response.json()) as { id: string }).id;
    }
    space = await withSystem(db, async (c) => {
      const made = await c.query<{ id: string }>(
        "insert into spaces (name, kind) values ('Chez nous', 'shared') returning id",
      );
      const id = made.rows[0]!.id;
      await c.query(
        "insert into members (space_id, account_id, role) values ($1, $2, 'owner'), ($1, $3, 'read')",
        [id, ids.ada, ids.bob],
      );
      return id;
    });
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('F1: shows a photo to its owner and to a member', async () => {
    const photo = JPEG.toString('base64');
    expect((await send('POST', '/v1/me/photo', 'ada', { photo })).status).toBe(204);
    for (const seen of [await send('GET', '/v1/me/photo', 'ada'), await adasPhoto('bob')]) {
      expect(seen.status).toBe(200);
      expect(seen.headers.get('content-type')).toBe('image/jpeg');
      expect(seen.headers.get('x-content-type-options')).toBe('nosniff');
      expect(Buffer.from(await seen.arrayBuffer()).equals(JPEG)).toBe(true);
    }
    const people = await listPeople(db, space);
    expect(people.map((p) => Boolean(p.photo))).toEqual([true, false]);
    const me = (await (await send('GET', '/v1/me', 'ada')).json()) as { photo: string };
    expect(me.photo).toBe(people[0]!.photo);
  });

  it('F2: shows nothing to anyone else', async () => {
    expect((await adasPhoto('eve')).status).toBe(404);
    expect((await adasPhoto()).status).toBe(401);
    // A member asks for someone who is not in the space.
    const photo = JPEG.toString('base64');
    await send('POST', '/v1/me/photo', 'eve', { photo });
    const other = await send('GET', `/v1/spaces/${space}/people/${ids.eve}/photo`, 'bob');
    expect(other.status).toBe(404);
  });

  it('F3: refuses what is not a picture, and what is too heavy', async () => {
    const give = async (bytes: Buffer) => {
      const r = await send('POST', '/v1/me/photo', 'bob', { photo: bytes.toString('base64') });
      return [r.status, ((await r.json()) as { error: { code: string } }).error.code];
    };
    expect(await give(Buffer.from('<svg onload="alert(1)"/>'))).toEqual([400, 'invalid_photo']);
    expect(await give(Buffer.concat([JPEG, Buffer.alloc(200_000)]))).toEqual([
      413,
      'photo_too_big',
    ]);
  });

  it('F4: removed, or the account gone, nothing is left', async () => {
    const changed = (await listPeople(db, space))[0]!.photo;
    await send('POST', '/v1/me/photo', 'ada', { photo: JPEG.toString('base64') });
    expect((await listPeople(db, space))[0]!.photo).not.toBe(changed);
    expect((await send('POST', '/v1/me/photo', 'ada', { photo: null })).status).toBe(204);
    expect((await adasPhoto('bob')).status).toBe(404);
    const left = await withSystem(db, async (c) => {
      await c.query('delete from accounts where id = $1', [ids.eve]);
      return c.query('select 1 from account_photos');
    });
    expect(left.rowCount).toBe(0);
  });

  it('F5: each person chooses whether the faces show', async () => {
    const faces = async () =>
      ((await (await send('GET', '/v1/me', 'bob')).json()) as { faces: boolean }).faces;
    expect(await faces()).toBe(true);
    expect((await send('POST', '/v1/me/faces', 'bob', { on: false })).status).toBe(204);
    expect(await faces()).toBe(false);
    expect((await send('POST', '/v1/me/faces', 'bob', { on: 'yes' })).status).toBe(400);
  });
});
