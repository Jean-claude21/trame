import { type Scoped, type Database, withSystem, AppError } from '@trame/platform';
import { type Account, type Photo, photoOf } from '@trame/accounts';
import {
  type InviteRole,
  type Member,
  type Role,
  ROLES,
  keepsAnOwner,
  type SpaceKind,
} from './domain.ts';
import { requireRole, journal } from './application.ts';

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
