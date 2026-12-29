import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  createLogger,
  PLATFORM_MIGRATIONS,
  readJournal,
  runMigrations,
  toErrorBody,
  withAccount,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, accountsRoutes, type OutgoingMail } from '@trame/accounts';
import { SPACES_MIGRATIONS, spacesRoutes } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';

describe.skipIf(!adminUrl)('spaces on a real Postgres', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const outbox: OutgoingMail[] = [];
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS, SPACES_MIGRATIONS]);
    const mailer = {
      send: async (mail: OutgoingMail) => {
        if (mail.to === 'silent@example.com') throw new Error('refused');
        outbox.push(mail);
      },
    };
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
    for (const [name, locale] of [
      ['ada', 'fr'],
      ['bob', 'en'],
      ['eve', 'fr'],
    ] as const) {
      const response = await send('POST', '/auth/sign-up', {
        email: `${name}@example.com`,
        password: PASSWORD,
        confirm: PASSWORD,
        terms: true,
        locale,
      });
      cookies[name] =
        `trame_session=${/trame_session=([^;]+)/.exec(response.headers.get('set-cookie')!)![1]}`;
      ids[name] = ((await response.json()) as { id: string }).id;
    }
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  function send(method: string, path: string, body?: unknown, who?: string) {
    return app.request(path, {
      method,
      headers: {
        'content-type': 'application/json',
        origin: PUBLIC,
        cookie: who ? cookies[who]! : '',
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }
  const json = async <T>(response: Response) => (await response.json()) as T;
  const code = async (response: Response) =>
    (await json<{ error: { code: string } }>(response)).error.code;
  type Spaces = {
    spaces: { id: string; name: string; kind: string; role: string; members: number }[];
  };
  let family = '';
  let invitationToken = '';

  it('gives every account one personal space, never shared or deleted (C1)', async () => {
    const first = await json<Spaces>(await send('GET', '/v1/spaces', undefined, 'ada'));
    const again = await json<Spaces>(await send('GET', '/v1/spaces', undefined, 'ada'));
    expect(first.spaces).toEqual([
      expect.objectContaining({ name: 'Personnel', kind: 'personal', role: 'owner' }),
    ]);
    expect(again.spaces).toHaveLength(1);
    const personal = first.spaces[0]!.id;
    expect(
      await code(
        await send(
          'POST',
          `/v1/spaces/${personal}/invitations`,
          { email: 'bob@example.com', role: 'read' },
          'ada',
        ),
      ),
    ).toBe('personal_space');
    expect(
      await code(await send('DELETE', `/v1/spaces/${personal}`, { confirm: 'Personnel' }, 'ada')),
    ).toBe('personal_space');
    const bobs = await json<Spaces>(await send('GET', '/v1/spaces', undefined, 'bob'));
    expect(bobs.spaces[0]!.name).toBe('Personal');
  });

  it('creates a shared space owned by its creator, and renames it (C2)', async () => {
    const created = await send('POST', '/v1/spaces', { name: 'Foyer' }, 'ada');
    expect(created.status).toBe(201);
    family = (await json<{ id: string }>(created)).id;
    expect((await send('PATCH', `/v1/spaces/${family}`, { name: 'Famille' }, 'ada')).status).toBe(
      204,
    );
    const list = await json<Spaces>(await send('GET', '/v1/spaces', undefined, 'ada'));
    expect(list.spaces.map((s) => [s.name, s.kind, s.role])).toEqual([
      ['Personnel', 'personal', 'owner'],
      ['Famille', 'shared', 'owner'],
    ]);
  });

  it('invites by address with a role and sends a seven-day link in the inviter language (C3)', async () => {
    const response = await send(
      'POST',
      `/v1/spaces/${family}/invitations`,
      { email: 'Bob@Example.com', role: 'propose' },
      'ada',
    );
    expect(response.status).toBe(201);
    const mail = outbox.at(-1)!;
    expect(mail.to).toBe('bob@example.com');
    expect(mail.subject).toContain('« Famille »');
    expect(mail.text).toContain('proposer');
    invitationToken = /invite\?token=([\w-]+)/.exec(mail.text)![1]!;
    const stored = await withSystem(db, (c) =>
      c.query('select extract(epoch from expires_at - now())::int as life from invitations'),
    );
    expect(Math.abs(stored.rows[0].life - 7 * 24 * 3600)).toBeLessThan(120);
    expect(
      await code(
        await send(
          'POST',
          `/v1/spaces/${family}/invitations`,
          { email: 'x@example.com', role: 'owner' },
          'ada',
        ),
      ),
    ).toBe('invalid_email');
  });

  it('shows the invitation before any sign-in (C4)', async () => {
    const info = await json<Record<string, string>>(
      await send('POST', '/v1/invitations/read', { token: invitationToken }),
    );
    expect(info).toEqual({
      space: 'Famille',
      from: 'ada@example.com',
      email: 'bob@example.com',
      role: 'propose',
      state: 'pending',
    });
  });

  it('gives links to copy, each opening the same invitation, to its manager only (077 I2, I3, I4)', async () => {
    const pending = (
      await json<{ invitations: { id: string; email: string }[] }>(
        await send('GET', `/v1/spaces/${family}/members`, undefined, 'ada'),
      )
    ).invitations[0]!;
    const path = `/v1/spaces/${family}/invitations/${pending.id}/link`;
    const token = async () =>
      new URL(
        (await json<{ link: string }>(await send('POST', path, {}, 'ada'))).link,
      ).searchParams.get('token')!;
    const [one, two] = [await token(), await token()];
    for (const t of [invitationToken, one, two])
      expect(
        await json<{ email: string }>(await send('POST', '/v1/invitations/read', { token: t })),
      ).toMatchObject({ email: 'bob@example.com', state: 'pending' });
    expect(await code(await send('POST', '/v1/invitations/accept', { token: one }, 'eve'))).toBe(
      'invitation_other_email',
    );
    // Someone outside the space learns nothing of it, and gets no link.
    expect((await send('POST', path, {}, 'eve')).status).toBeGreaterThanOrEqual(403);

    const silent = await json<{ id: string; mailed: boolean }>(
      await send(
        'POST',
        `/v1/spaces/${family}/invitations`,
        { email: 'silent@example.com', role: 'read' },
        'ada',
      ),
    );
    expect(silent.mailed).toBe(false);
    const { link } = await json<{ link: string }>(
      await send('POST', `/v1/spaces/${family}/invitations/${silent.id}/link`, {}, 'ada'),
    );
    expect(link).toMatch(/^https:\/\/console\.test\/invite\?token=[\w-]{43}$/);
    await send('DELETE', `/v1/spaces/${family}/invitations/${silent.id}`, undefined, 'ada');
    expect(
      (await send('POST', `/v1/spaces/${family}/invitations/${silent.id}/link`, {}, 'ada')).status,
    ).toBe(404);
  });

  it('joins only with the invited address, once (C5)', async () => {
    expect(
      await code(await send('POST', '/v1/invitations/accept', { token: invitationToken }, 'eve')),
    ).toBe('invitation_other_email');
    expect(
      (await send('POST', '/v1/invitations/accept', { token: invitationToken }, 'bob')).status,
    ).toBe(200);
    expect(
      await code(await send('POST', '/v1/invitations/accept', { token: invitationToken }, 'bob')),
    ).toBe('invitation_invalid');
    const bobs = await json<Spaces>(await send('GET', '/v1/spaces', undefined, 'bob'));
    expect(bobs.spaces.find((s) => s.name === 'Famille')).toMatchObject({
      role: 'propose',
      members: 2,
    });
  });

  it('refuses a declined or expired invitation (C5)', async () => {
    await send(
      'POST',
      `/v1/spaces/${family}/invitations`,
      { email: 'eve@example.com', role: 'read' },
      'ada',
    );
    const declined = /invite\?token=([\w-]+)/.exec(outbox.at(-1)!.text)![1]!;
    expect((await send('POST', '/v1/invitations/decline', { token: declined })).status).toBe(204);
    expect(
      await code(await send('POST', '/v1/invitations/accept', { token: declined }, 'eve')),
    ).toBe('invitation_invalid');
    await send(
      'POST',
      `/v1/spaces/${family}/invitations`,
      { email: 'eve@example.com', role: 'read' },
      'ada',
    );
    const expired = /invite\?token=([\w-]+)/.exec(outbox.at(-1)!.text)![1]!;
    await withSystem(db, (c) =>
      c.query(
        "update invitations set expires_at = now() - interval '1 minute' where email = 'eve@example.com' and declined_at is null",
      ),
    );
    const info = await json<{ state: string }>(
      await send('POST', '/v1/invitations/read', { token: expired }),
    );
    expect(info.state).toBe('expired');
    expect(
      await code(await send('POST', '/v1/invitations/accept', { token: expired }, 'eve')),
    ).toBe('invitation_invalid');
  });

  it('lets the owner change roles, remove, cancel; a member leaves; the last owner stays (C6)', async () => {
    expect(
      await code(
        await send('PUT', `/v1/spaces/${family}/members/${ids.ada}`, { role: 'edit' }, 'ada'),
      ),
    ).toBe('last_owner');
    expect(
      await code(await send('DELETE', `/v1/spaces/${family}/members/${ids.ada}`, undefined, 'ada')),
    ).toBe('last_owner');
    expect(
      await code(
        await send('PUT', `/v1/spaces/${family}/members/${ids.ada}`, { role: 'read' }, 'bob'),
      ),
    ).toBe('forbidden');
    expect(
      (await send('PUT', `/v1/spaces/${family}/members/${ids.bob}`, { role: 'edit' }, 'ada'))
        .status,
    ).toBe(204);
    const members = await json<{
      members: { email: string; role: string }[];
      invitations: unknown[];
    }>(await send('GET', `/v1/spaces/${family}/members`, undefined, 'bob'));
    expect(members.members.map((m) => [m.email, m.role])).toEqual([
      ['ada@example.com', 'owner'],
      ['bob@example.com', 'edit'],
    ]);
    expect(members.invitations).toEqual([]);
    const invited = await json<{ id: string }>(
      await send(
        'POST',
        `/v1/spaces/${family}/invitations`,
        { email: 'carl@example.com', role: 'read' },
        'ada',
      ),
    );
    expect(
      (await send('DELETE', `/v1/spaces/${family}/invitations/${invited.id}`, undefined, 'ada'))
        .status,
    ).toBe(204);
    expect(
      (await send('DELETE', `/v1/spaces/${family}/members/${ids.bob}`, undefined, 'bob')).status,
    ).toBe(204);
    expect((await send('GET', `/v1/spaces/${family}/members`, undefined, 'bob')).status).toBe(404);
  });

  it('deletes a shared space only for its owner who types its name (C7)', async () => {
    expect(
      await code(await send('DELETE', `/v1/spaces/${family}`, { confirm: 'famille' }, 'ada')),
    ).toBe('confirm_name');
    expect(
      await code(await send('DELETE', `/v1/spaces/${family}`, { confirm: 'Famille' }, 'eve')),
    ).toBe('space_not_found');
    expect(
      (await send('DELETE', `/v1/spaces/${family}`, { confirm: 'Famille' }, 'ada')).status,
    ).toBe(204);
    const list = await json<Spaces>(await send('GET', '/v1/spaces', undefined, 'ada'));
    expect(list.spaces.map((s) => s.name)).toEqual(['Personnel']);
  });

  it('shows a person only their spaces and their own memberships under row level security (C8)', async () => {
    await send('GET', '/v1/spaces', undefined, 'eve');
    const shared = await json<{ id: string }>(
      await send('POST', '/v1/spaces', { name: 'Atelier' }, 'ada'),
    );
    const seen = async (who: string) =>
      withAccount(db, ids[who]!, async (c) => {
        await c.query(`set local role ${test.restrictedRole}`);
        const spaces = await c.query<{ name: string }>('select name from spaces order by name');
        const members = await c.query<{ account_id: string }>('select account_id from members');
        const role = await c.query<{ role: string | null }>(
          'select trame_member_role($1) as role',
          [shared.id],
        );
        return {
          spaces: spaces.rows.map((r) => r.name),
          members: members.rows.length,
          role: role.rows[0]!.role,
        };
      });
    expect(await seen('ada')).toEqual({
      spaces: ['Atelier', 'Personnel'],
      members: 2,
      role: 'owner',
    });
    expect(await seen('eve')).toEqual({ spaces: ['Personnel'], members: 1, role: null });
    await expect(
      withAccount(db, ids.eve!, async (c) => {
        await c.query(`set local role ${test.restrictedRole}`);
        await c.query("insert into members (space_id, account_id, role) values ($1, $2, 'owner')", [
          shared.id,
          ids.eve,
        ]);
      }),
    ).rejects.toThrow(/row-level security/);
  });

  it('writes every gesture in the journal (C9)', async () => {
    const kinds = await withSystem(db, async (c) => (await readJournal(c, 200)).map((e) => e.kind));
    for (const kind of [
      'space.created',
      'space.renamed',
      'space.invited',
      'space.joined',
      'space.invitation_declined',
      'space.role_changed',
      'space.invitation_cancelled',
      'space.left',
      'space.deleted',
    ]) {
      expect(kinds, kind).toContain(kind);
    }
  });
});
