import { checkPeopleIn, checkSpacesIn } from '@trame/plans';
import { z } from 'zod';
import { createHash, randomBytes } from 'node:crypto';
import {
  AppError,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
  type Scoped,
} from '@trame/platform';
import { photoOf, type Account, type Photo } from '@trame/accounts';
import {
  can,
  deletionConfirmed,
  InviteInput,
  inviteExpiry,
  keepsAnOwner,
  ROLES,
  SpaceName,
  type Action,
  type InviteRole,
  type Member,
  type Role,
  type Space,
  type SpaceKind,
} from './domain.ts';
import { inviteMail } from './mail.ts';
import type { Mailer } from './ports.ts';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
/** The invitation a link opens: the one sent by e-mail, or one copied since. */
const OPENS = '(token_hash = $1 or $1 = any(link_hashes))';
/** The copied links kept for one invitation; an older one stops. */
const MAX_LINKS = 20;

const PERSONAL_NAME = { fr: 'Personnel', en: 'Personal' } as const;

async function journal(c: Scoped, account: Account, kind: string, spaceId: string, data = {}) {
  await recordJournal(c, {
    accountId: account.id,
    actor: account.email,
    kind,
    subject: spaceId,
    data,
  });
}

/** The account's role in a space, or null when it is not a member. */
export const roleIn = (db: Database, accountId: string, spaceId: string): Promise<Role | null> =>
  withSystem(db, (c) => memberRoleIn(c, accountId, spaceId));

/** `roleIn` inside a caller's transaction. */
export async function memberRoleIn(
  c: Scoped,
  accountId: string,
  spaceId: string,
): Promise<Role | null> {
  const result = await c.query<{ role: Role }>(
    'select role from members where space_id = $1 and account_id = $2',
    [spaceId, accountId],
  );
  return result.rows[0]?.role ?? null;
}

/** Throws unless the account may do `action` in the space; a non-member learns nothing (404). */
export async function requireRole(
  db: Database,
  accountId: string,
  spaceId: string,
  action: Action,
): Promise<Role> {
  const role = await roleIn(db, accountId, spaceId);
  if (!role) throw new AppError('space_not_found', 404);
  if (!can(role, action)) throw new AppError('forbidden', 403);
  return role;
}

/** Every account has one personal space, made at its first visit; never shared, never deleted. */
export async function ensurePersonalSpace(db: Database, account: Account): Promise<string> {
  return withSystem(db, async (c) => {
    const found = await c.query<{ id: string }>(
      "select id from spaces where created_by = $1 and kind = 'personal'",
      [account.id],
    );
    if (found.rows[0]) return found.rows[0].id;
    const created = await c.query<{ id: string }>(
      `insert into spaces (name, kind, created_by) values ($1, 'personal', $2)
       on conflict (created_by) where kind = 'personal' do nothing returning id`,
      [PERSONAL_NAME[account.locale], account.id],
    );
    const id =
      created.rows[0]?.id ??
      (
        await c.query<{ id: string }>(
          "select id from spaces where created_by = $1 and kind = 'personal'",
          [account.id],
        )
      ).rows[0]!.id;
    await c.query(
      "insert into members (space_id, account_id, role) values ($1, $2, 'owner') on conflict do nothing",
      [id, account.id],
    );
    if (created.rows[0]) await journal(c, account, 'space.created', id, { kind: 'personal' });
    return id;
  });
}

/** The person's spaces, personal first; read under row level security as the person. */
export async function listSpaces(db: Database, account: Account): Promise<Space[]> {
  await ensurePersonalSpace(db, account);
  const mine = await withAccount(db, account.id, (c) =>
    c.query<{
      id: string;
      name: string;
      kind: SpaceKind;
      role: Role;
      captureTypeId: string | null;
    }>(
      `select s.id, s.name, s.kind, m.role, s.capture_type_id as "captureTypeId" from spaces s
       join members m on m.space_id = s.id and m.account_id = $1
       order by (s.kind = 'personal') desc, s.created_at`,
      [account.id],
    ),
  );
  const ids = mine.rows.map((row) => row.id);
  const counts = await withSystem(db, (c) =>
    c.query<{ space_id: string; n: string }>(
      'select space_id, count(*) as n from members where space_id = any($1) group by space_id',
      [ids],
    ),
  );
  const count = new Map(counts.rows.map((row) => [row.space_id, Number(row.n)]));
  return mine.rows.map((row) => ({ ...row, members: count.get(row.id) ?? 1 }));
}

export async function createSpace(db: Database, account: Account, name: unknown): Promise<Space> {
  const parsed = SpaceName.safeParse(name);
  if (!parsed.success) throw new AppError('invalid_name', 400);
  return withSystem(db, async (c) => {
    await checkSpacesIn(c, account.id);
    const id = (
      await c.query<{ id: string }>(
        "insert into spaces (name, kind, created_by) values ($1, 'shared', $2) returning id",
        [parsed.data, account.id],
      )
    ).rows[0]!.id;
    await c.query("insert into members (space_id, account_id, role) values ($1, $2, 'owner')", [
      id,
      account.id,
    ]);
    await journal(c, account, 'space.created', id, { kind: 'shared', name: parsed.data });
    // The database gave the space its starting collection (structure migration 0003).
    const capture = await c.query<{ capture_type_id: string | null }>(
      'select capture_type_id from spaces where id = $1',
      [id],
    );
    return {
      id,
      name: parsed.data,
      kind: 'shared' as const,
      role: 'owner' as const,
      members: 1,
      captureTypeId: capture.rows[0]?.capture_type_id ?? null,
    };
  });
}

export async function renameSpace(db: Database, account: Account, spaceId: string, name: unknown) {
  await requireRole(db, account.id, spaceId, 'manage');
  const parsed = SpaceName.safeParse(name);
  if (!parsed.success) throw new AppError('invalid_name', 400);
  await withSystem(db, async (c) => {
    const before = await c.query<{ name: string }>('select name from spaces where id = $1', [
      spaceId,
    ]);
    await c.query('update spaces set name = $2 where id = $1', [spaceId, parsed.data]);
    await journal(c, account, 'space.renamed', spaceId, {
      before: before.rows[0]?.name,
      after: parsed.data,
    });
  });
}

/** Chooses the collection quick captures land in: one of the space's, or none. */
export async function setCapture(db: Database, account: Account, spaceId: string, typeId: unknown) {
  await requireRole(db, account.id, spaceId, 'manage');
  const id = typeId === null ? null : z.uuid().safeParse(typeId).data;
  if (id === undefined) throw new AppError('invalid_capture', 400);
  await withSystem(db, async (c) => {
    if (id) {
      const found = await c.query('select 1 from types where id = $1 and space_id = $2', [
        id,
        spaceId,
      ]);
      if (!found.rowCount) throw new AppError('type_not_found', 404);
    }
    const before = await c.query<{ capture_type_id: string | null }>(
      'select capture_type_id from spaces where id = $1',
      [spaceId],
    );
    await c.query('update spaces set capture_type_id = $2 where id = $1', [spaceId, id]);
    await journal(c, account, 'space.capture_set', spaceId, {
      before: before.rows[0]?.capture_type_id ?? null,
      after: id,
    });
  });
}

/** The collection quick captures land in; refused with a clear code when none is chosen. */
export async function captureTypeOf(db: Database, spaceId: string): Promise<string> {
  const row = await withSystem(db, (c) =>
    c.query<{ capture_type_id: string | null }>(
      'select capture_type_id from spaces where id = $1',
      [spaceId],
    ),
  );
  const id = row.rows[0]?.capture_type_id;
  if (!id) throw new AppError('capture_not_set', 409);
  return id;
}

/** Deletes a shared space and all it holds; the owner types its name again. */
export async function deleteSpace(db: Database, account: Account, spaceId: string, typed: unknown) {
  await requireRole(db, account.id, spaceId, 'manage');
  await withSystem(db, async (c) => {
    const space = (
      await c.query<{ name: string; kind: SpaceKind }>(
        'select name, kind from spaces where id = $1',
        [spaceId],
      )
    ).rows[0]!;
    if (space.kind === 'personal') throw new AppError('personal_space', 409);
    if (!deletionConfirmed(space.name, typed)) throw new AppError('confirm_name', 400);
    await c.query('delete from spaces where id = $1', [spaceId]);
    await journal(c, account, 'space.deleted', spaceId, { name: space.name });
  });
}

export interface PendingInvitation {
  id: string;
  email: string;
  role: InviteRole;
  createdAt: Date;
  expiresAt: Date;
}

/** A member as entries name them: their name, else their e-mail (spec 037). */
export interface Person {
  id: string;
  name: string;
  email: string;
  /** Which photo they gave, or none (spec 119). */
  photo: string | null;
}

/** The members inside a caller's transaction; the caller has checked the right to read. */
export async function peopleIn(c: Scoped, spaceId: string): Promise<Person[]> {
  const rows = await c.query<Person>(
    `select a.id, coalesce(nullif(trim(a.name), ''), a.email) as name, a.email,
       (select p.version from account_photos p where p.account_id = a.id) as photo
     from members m join accounts a on a.id = m.account_id where m.space_id = $1 order by m.joined_at`,
    [spaceId],
  );
  return rows.rows;
}
/** The photo of a member, for another member of the same space. */
export async function memberPhoto(
  db: Database,
  account: Account,
  spaceId: string,
  personId: string,
): Promise<Photo | null> {
  await requireRole(db, account.id, spaceId, 'read');
  const people = await listPeople(db, spaceId);
  return people.some((p) => p.id === personId) ? photoOf(db, personId) : null;
}
export const listPeople = (db: Database, spaceId: string): Promise<Person[]> =>
  withSystem(db, (c) => peopleIn(c, spaceId));

/** The members of a space for any member; its pending invitations for its owners only. */
export async function listMembers(
  db: Database,
  account: Account,
  spaceId: string,
): Promise<{ members: Member[]; invitations: PendingInvitation[] }> {
  const role = await requireRole(db, account.id, spaceId, 'read');
  return withSystem(db, async (c) => {
    const members = await c.query<{
      account_id: string;
      email: string;
      role: Role;
      joined_at: Date;
    }>(
      `select m.account_id, a.email, m.role, m.joined_at from members m
       join accounts a on a.id = m.account_id where m.space_id = $1 order by m.joined_at`,
      [spaceId],
    );
    const invitations =
      role === 'owner'
        ? await c.query<{
            id: string;
            email: string;
            role: InviteRole;
            created_at: Date;
            expires_at: Date;
          }>(
            `select id, email, role, created_at, expires_at from invitations
             where space_id = $1 and accepted_at is null and declined_at is null and expires_at > now()
             order by created_at`,
            [spaceId],
          )
        : { rows: [] };
    return {
      members: members.rows.map((m) => ({
        accountId: m.account_id,
        email: m.email,
        role: m.role,
        joinedAt: m.joined_at,
      })),
      invitations: invitations.rows.map((i) => ({
        id: i.id,
        email: i.email,
        role: i.role,
        createdAt: i.created_at,
        expiresAt: i.expires_at,
      })),
    };
  });
}

/** Invites an address with a role and sends the link; a new invitation replaces a pending one. */
export async function invite(
  db: Database,
  mailer: Mailer,
  account: Account,
  spaceId: string,
  input: unknown,
  options: { publicUrl: string; now?: Date },
): Promise<PendingInvitation & { mailed: boolean }> {
  await requireRole(db, account.id, spaceId, 'manage');
  const parsed = InviteInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_email', 400);
  const { email, role } = parsed.data;
  const now = options.now ?? new Date();
  const token = randomBytes(32).toString('base64url');
  const { invitation, spaceName } = await withSystem(db, async (c) => {
    const space = (
      await c.query<{ name: string; kind: SpaceKind }>(
        'select name, kind from spaces where id = $1',
        [spaceId],
      )
    ).rows[0]!;
    if (space.kind === 'personal') throw new AppError('personal_space', 409);
    const already = await c.query(
      'select 1 from members m join accounts a on a.id = m.account_id where m.space_id = $1 and lower(a.email) = $2',
      [spaceId, email],
    );
    if (already.rowCount) throw new AppError('already_member', 409);
    await c.query(
      'delete from invitations where space_id = $1 and lower(email) = $2 and accepted_at is null',
      [spaceId, email],
    );
    await checkPeopleIn(c, spaceId);
    const row = (
      await c.query<{ id: string; created_at: Date; expires_at: Date }>(
        `insert into invitations (space_id, email, role, token_hash, invited_by, expires_at)
         values ($1, $2, $3, $4, $5, $6) returning id, created_at, expires_at`,
        [spaceId, email, role, hash(token), account.id, inviteExpiry(now)],
      )
    ).rows[0]!;
    await journal(c, account, 'space.invited', spaceId, { email, role });
    return {
      invitation: { id: row.id, email, role, createdAt: row.created_at, expiresAt: row.expires_at },
      spaceName: space.name,
    };
  });
  // Refused by the mail service, the invitation holds: its link can be given another way.
  const mailed = await mailer
    .send(
      inviteMail({
        to: email,
        from: account.name ?? account.email,
        space: spaceName,
        role,
        link: `${options.publicUrl}/invite?token=${token}`,
        locale: account.locale,
      }),
    )
    .then(
      () => true,
      () => false,
    );
  return { ...invitation, mailed };
}

/** One more link to a pending invitation, to send by hand; the others still open it. */
export async function linkInvitation(
  db: Database,
  account: Account,
  spaceId: string,
  invitationId: string,
  options: { publicUrl: string; now?: Date },
): Promise<{ link: string }> {
  await requireRole(db, account.id, spaceId, 'manage');
  const token = randomBytes(32).toString('base64url');
  const kept = await withSystem(db, (c) =>
    c.query(
      `update invitations
       set link_hashes = (array_prepend($3::text, link_hashes))[1:${MAX_LINKS}]
       where id = $1 and space_id = $2 and accepted_at is null and declined_at is null and expires_at > $4`,
      [invitationId, spaceId, hash(token), options.now ?? new Date()],
    ),
  );
  if (!kept.rowCount) throw new AppError('invitation_not_found', 404);
  return { link: `${options.publicUrl}/invite?token=${token}` };
}

export async function cancelInvitation(
  db: Database,
  account: Account,
  spaceId: string,
  id: string,
) {
  await requireRole(db, account.id, spaceId, 'manage');
  await withSystem(db, async (c) => {
    const removed = await c.query<{ email: string }>(
      'delete from invitations where id = $1 and space_id = $2 and accepted_at is null returning email',
      [id, spaceId],
    );
    if (!removed.rowCount) throw new AppError('invitation_not_found', 404);
    await journal(c, account, 'space.invitation_cancelled', spaceId, {
      email: removed.rows[0]!.email,
    });
  });
}

async function owners(c: Scoped, spaceId: string): Promise<number> {
  const result = await c.query<{ n: string }>(
    "select count(*) as n from members where space_id = $1 and role = 'owner'",
    [spaceId],
  );
  return Number(result.rows[0]!.n);
}

async function targetRole(c: Scoped, spaceId: string, accountId: string): Promise<Role> {
  const result = await c.query<{ role: Role }>(
    'select role from members where space_id = $1 and account_id = $2 for update',
    [spaceId, accountId],
  );
  if (!result.rows[0]) throw new AppError('member_not_found', 404);
  return result.rows[0].role;
}

/** The owner changes a member's role; the last owner is never demoted. */
export async function setRole(
  db: Database,
  account: Account,
  spaceId: string,
  memberId: string,
  role: unknown,
) {
  await requireRole(db, account.id, spaceId, 'manage');
  if (!ROLES.includes(role as Role)) throw new AppError('invalid_role', 400);
  await withSystem(db, async (c) => {
    const before = await targetRole(c, spaceId, memberId);
    const losesOwner = before === 'owner' && role !== 'owner';
    if (!keepsAnOwner(await owners(c, spaceId), losesOwner)) throw new AppError('last_owner', 409);
    await c.query('update members set role = $3 where space_id = $1 and account_id = $2', [
      spaceId,
      memberId,
      role,
    ]);
    await journal(c, account, 'space.role_changed', spaceId, {
      member: memberId,
      before,
      after: role,
    });
  });
}

/** The owner removes a member, or a member leaves; the last owner can do neither. */
export async function removeMember(
  db: Database,
  account: Account,
  spaceId: string,
  memberId: string,
) {
  const leaving = memberId === account.id;
  await requireRole(db, account.id, spaceId, leaving ? 'read' : 'manage');
  await withSystem(db, async (c) => {
    const kind = (
      await c.query<{ kind: SpaceKind }>('select kind from spaces where id = $1', [spaceId])
    ).rows[0]!;
    if (kind.kind === 'personal') throw new AppError('personal_space', 409);
    const before = await targetRole(c, spaceId, memberId);
    if (!keepsAnOwner(await owners(c, spaceId), before === 'owner'))
      throw new AppError('last_owner', 409);
    await c.query('delete from members where space_id = $1 and account_id = $2', [
      spaceId,
      memberId,
    ]);
    await journal(c, account, leaving ? 'space.left' : 'space.member_removed', spaceId, {
      member: memberId,
    });
  });
}

export interface InvitationInfo {
  space: string;
  from: string;
  email: string;
  role: InviteRole;
  state: 'pending' | 'accepted' | 'declined' | 'expired';
}

/** What the invitation screen shows, before any sign-in: the link itself is the proof. */
export async function invitationInfo(
  db: Database,
  token: string,
  now = new Date(),
): Promise<InvitationInfo> {
  const result = await withSystem(db, (c) =>
    c.query<{
      space: string;
      from_name: string | null;
      from_email: string;
      email: string;
      role: InviteRole;
      accepted_at: Date | null;
      declined_at: Date | null;
      expires_at: Date;
    }>(
      `select s.name as space, a.name as from_name, a.email as from_email, i.email, i.role,
              i.accepted_at, i.declined_at, i.expires_at
       from invitations i join spaces s on s.id = i.space_id join accounts a on a.id = i.invited_by
       where ${OPENS}`,
      [hash(token)],
    ),
  );
  const row = result.rows[0];
  if (!row) throw new AppError('invitation_not_found', 404);
  const state = row.accepted_at
    ? 'accepted'
    : row.declined_at
      ? 'declined'
      : row.expires_at <= now
        ? 'expired'
        : 'pending';
  return {
    space: row.space,
    from: row.from_name ?? row.from_email,
    email: row.email,
    role: row.role,
    state,
  };
}

/** Joins the space: a live link, and an account with the invited address. */
export async function acceptInvitation(
  db: Database,
  account: Account,
  token: string,
  now = new Date(),
) {
  return withSystem(db, async (c) => {
    const found = await c.query<{ id: string; space_id: string; email: string; role: InviteRole }>(
      `select id, space_id, email, role from invitations
       where ${OPENS} and accepted_at is null and declined_at is null and expires_at > $2 for update`,
      [hash(token), now],
    );
    const row = found.rows[0];
    if (!row) throw new AppError('invitation_invalid', 400);
    if (row.email.toLowerCase() !== account.email.toLowerCase())
      throw new AppError('invitation_other_email', 403);
    await c.query('update invitations set accepted_at = $2 where id = $1', [row.id, now]);
    await c.query(
      'insert into members (space_id, account_id, role) values ($1, $2, $3) on conflict do nothing',
      [row.space_id, account.id, row.role],
    );
    await journal(c, account, 'space.joined', row.space_id, { role: row.role });
    return { spaceId: row.space_id };
  });
}

/** Declines with the link alone: no account needed to say no. */
export async function declineInvitation(db: Database, token: string, now = new Date()) {
  await withSystem(db, async (c) => {
    const found = await c.query<{ id: string; space_id: string; email: string }>(
      `update invitations set declined_at = $2
       where ${OPENS} and accepted_at is null and declined_at is null and expires_at > $2
       returning id, space_id, email`,
      [hash(token), now],
    );
    const row = found.rows[0];
    if (!row) throw new AppError('invitation_invalid', 400);
    await recordJournal(c, {
      accountId: null,
      actor: row.email,
      kind: 'space.invitation_declined',
      subject: row.space_id,
    });
  });
}
