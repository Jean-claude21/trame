import { checkPeopleIn } from '@trame/plans';
import { createHash, randomBytes } from 'node:crypto';
import { type Database, AppError, withSystem, recordJournal } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { InviteInput, type SpaceKind, inviteExpiry, type InviteRole } from './domain.ts';
import { inviteMail } from './mail.ts';
import type { Mailer } from './ports.ts';
import type { PendingInvitation } from './members.ts';
import { requireRole, journal } from './application.ts';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
/** The invitation a link opens: the one sent by e-mail, or one copied since. */
const OPENS = '(token_hash = $1 or $1 = any(link_hashes))';
/** The copied links kept for one invitation; an older one stops. */
const MAX_LINKS = 20;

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
