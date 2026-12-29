import { createHash, randomBytes } from 'node:crypto';
import type { Account } from '@trame/accounts';
import { AppError, recordJournal, withSystem, type Database, type Scoped } from '@trame/platform';
import { inviteExpiry, requireRole } from '@trame/spaces';
import type { SpacesMailer } from '@trame/spaces';
import {
  dayIn,
  firstFields,
  goodFields,
  PartOf,
  ShareInput,
  SharePatch,
  type FieldsShown,
  type PartKind,
  type ShareRight,
} from './domain.ts';
import { shareMail } from './mail.ts';
import { headOf, openPart, SHARE_COLUMNS, type Share } from './reading.ts';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');
/** The links kept for one share; an older one stops. */
const MAX_LINKS = 20;
/** The people-and-parts one space can be opened to. */
export const MAX_SHARES = 50;

export interface Options {
  publicUrl: string;
  now?: Date;
}
const linkOf = (options: Options, token: string) => `${options.publicUrl}/shared?token=${token}`;
const notFound = () => new AppError('share_not_found', 404);

const journal = (
  c: Scoped,
  account: Account,
  kind: string,
  share: Pick<Share, 'spaceId' | 'kind' | 'target'>,
  data: Record<string, unknown> = {},
) =>
  recordJournal(c, {
    accountId: account.id,
    actor: account.email,
    kind,
    subject: share.spaceId,
    data: { part: share.kind, target: share.target, ...data },
  });

export interface ShareRow {
  id: string;
  kind: PartKind;
  target: string;
  /** Null when what was shared is gone: nothing is shown any more. */
  name: string | null;
  email: string;
  right: ShareRight;
  fields: FieldsShown;
  state: 'pending' | 'expired' | 'open';
  createdAt: string;
}

type Dated = Share & { createdAt: Date; expiresAt: Date; acceptedAt: Date | null };
const DATED = `${SHARE_COLUMNS}, created_at as "createdAt", expires_at as "expiresAt", accepted_at as "acceptedAt"`;

async function rowOf(db: Database, share: Dated, now: Date): Promise<ShareRow> {
  const head = await headOf(db, share).catch(() => null);
  return {
    id: share.id,
    kind: share.kind,
    target: share.target,
    name: head?.name ?? null,
    email: share.email,
    right: share.right,
    fields: share.fields,
    state: share.acceptedAt ? 'open' : share.expiresAt <= now ? 'expired' : 'pending',
    createdAt: share.createdAt.toISOString(),
  };
}

/** Everything a space opened to people outside it, for its owners. */
export async function listShares(
  db: Database,
  account: Account,
  spaceId: string,
  now = new Date(),
): Promise<ShareRow[]> {
  await requireRole(db, account.id, spaceId, 'manage');
  const found = await withSystem(db, (c) =>
    c.query<Dated>(`select ${DATED} from shares where space_id = $1 order by created_at desc`, [
      spaceId,
    ]),
  );
  return Promise.all(found.rows.map((share) => rowOf(db, share, now)));
}

/** The share as asked, before it exists: checked, with the fields it would show. */
async function drafted(db: Database, account: Account, spaceId: string, input: unknown) {
  await requireRole(db, account.id, spaceId, 'manage');
  const part = PartOf.safeParse(input);
  if (!part.success) throw new AppError('invalid_input', 400);
  const more = ShareInput.pick({ fields: true, timeZone: true }).safeParse(input);
  if (!more.success) throw new AppError('invalid_input', 400);
  const share: Share = {
    id: '',
    spaceId,
    ...part.data,
    fields: {},
    email: '',
    right: 'read',
    sharedBy: account.id,
    timeZone: zoneOf(more.data.timeZone),
    accountId: null,
  };
  const head = await headOf(db, share);
  const fields = goodFields(
    head.whole,
    more.data.fields ?? firstFields(head.whole, head.view as never),
  );
  if (!Object.keys(fields).length) throw new AppError('share_empty', 400);
  return { share: { ...share, fields }, head };
}

function zoneOf(zone: string): string {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return zone;
  } catch {
    return 'UTC';
  }
}

export interface SharePreview {
  name: string;
  /** How many entries the person would see today. */
  entries: number;
  day: string;
  types: { id: string; name: string; fields: { key: string; label: string; shown: boolean }[] }[];
}

/** Exactly what someone would see, before anything is sent. */
export async function previewShare(
  db: Database,
  account: Account,
  spaceId: string,
  input: unknown,
): Promise<SharePreview> {
  const { share, head } = await drafted(db, account, spaceId, input);
  const open = await openPart(db, share);
  return {
    name: open.name,
    entries: open.entries.length,
    day: dayIn(share.timeZone),
    types: head.whole.map((t) => ({
      id: t.id,
      name: t.name,
      fields: t.fields.map((f) => ({
        key: f.key,
        label: f.label,
        shown: Boolean(share.fields[t.id]?.includes(f.key)),
      })),
    })),
  };
}

/** Shows a part to one person, by e-mail; nothing opens before they come with that address. */
export async function createShare(
  db: Database,
  mailer: SpacesMailer,
  account: Account,
  spaceId: string,
  input: unknown,
  options: Options,
): Promise<ShareRow & { mailed: boolean }> {
  const { share: draft, head } = await drafted(db, account, spaceId, input);
  const parsed = ShareInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_email', 400);
  const { email, right } = parsed.data;
  const now = options.now ?? new Date();
  const token = newToken();
  const share = await withSystem(db, async (c) => {
    // One at a time per space, so that the count holds.
    await c.query('select 1 from spaces where id = $1 for update', [spaceId]);
    const member = await c.query(
      'select 1 from members m join accounts a on a.id = m.account_id where m.space_id = $1 and lower(a.email) = $2',
      [spaceId, email],
    );
    if (member.rowCount) throw new AppError('already_member', 409);
    // Asked again before it was opened: the new one takes its place.
    await c.query(
      'delete from shares where space_id = $1 and kind = $2 and target = $3 and lower(email) = $4 and accepted_at is null',
      [spaceId, draft.kind, draft.target, email],
    );
    const held = await c.query<{ n: number; same: number }>(
      `select count(*)::int as n,
              (count(*) filter (where kind = $2 and target = $3 and lower(email) = $4))::int as same
       from shares where space_id = $1`,
      [spaceId, draft.kind, draft.target, email],
    );
    if (held.rows[0]!.same) throw new AppError('already_shared', 409);
    if (held.rows[0]!.n >= MAX_SHARES)
      throw new AppError('too_many_shares', 409, { max: MAX_SHARES });
    const row = await c.query<Dated>(
      `insert into shares (space_id, kind, target, fields, email, access, shared_by, time_zone, link_hashes, expires_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, array[$9], $10) returning ${DATED}`,
      [
        spaceId,
        draft.kind,
        draft.target,
        JSON.stringify(draft.fields),
        email,
        right,
        account.id,
        draft.timeZone,
        hash(token),
        inviteExpiry(now),
      ],
    );
    await journal(c, account, 'share.created', draft, { email, right });
    return row.rows[0]!;
  });
  // Refused by the mail service, the share holds: its link can be given another way.
  const mailed = await mailer
    .send(
      shareMail({
        to: email,
        from: account.name ?? account.email,
        part: head.name,
        right,
        link: linkOf(options, token),
        locale: account.locale,
      }),
    )
    .then(
      () => true,
      () => false,
    );
  return { ...(await rowOf(db, share, now)), mailed };
}

async function ofSpace(c: Scoped, spaceId: string, id: string): Promise<Share> {
  const found = await c.query<Share>(
    `select ${SHARE_COLUMNS} from shares where id::text = $1 and space_id = $2 for update`,
    [id, spaceId],
  );
  if (!found.rows[0]) throw notFound();
  return found.rows[0];
}

/** One more link, to give by hand; it opens for seven days, for the same address only. */
export async function linkShare(
  db: Database,
  account: Account,
  spaceId: string,
  id: string,
  options: Options,
): Promise<{ link: string }> {
  await requireRole(db, account.id, spaceId, 'manage');
  const token = newToken();
  await withSystem(db, async (c) => {
    const share = await ofSpace(c, spaceId, id);
    await c.query(
      `update shares set expires_at = $3,
              link_hashes = (link_hashes || $2::text)[greatest(1, cardinality(link_hashes) + 2 - ${MAX_LINKS}):]
       where id = $1`,
      [share.id, hash(token), inviteExpiry(options.now ?? new Date())],
    );
  });
  return { link: linkOf(options, token) };
}

/** Changes what is shown, or what the person may do; at once. */
export async function changeShare(
  db: Database,
  account: Account,
  spaceId: string,
  id: string,
  input: unknown,
): Promise<ShareRow> {
  await requireRole(db, account.id, spaceId, 'manage');
  const patch = SharePatch.safeParse(input);
  if (!patch.success) throw new AppError('invalid_input', 400);
  const before = await withSystem(db, (c) => ofSpace(c, spaceId, id));
  let fields = before.fields;
  if (patch.data.fields) {
    fields = goodFields((await headOf(db, before)).whole, patch.data.fields);
    if (!Object.keys(fields).length) throw new AppError('share_empty', 400);
  }
  const right = patch.data.right ?? before.right;
  const row = await withSystem(db, async (c) => {
    const done = await c.query<Dated>(
      `update shares set fields = $2, access = $3 where id = $1 returning ${DATED}`,
      [before.id, JSON.stringify(fields), right],
    );
    if (!done.rows[0]) throw notFound();
    await journal(c, account, 'share.changed', before, { email: before.email, right });
    return done.rows[0];
  });
  return rowOf(db, row, new Date());
}

/** Stops showing it, at once: by an owner of the space, or by the person who received it. */
export async function removeShare(
  db: Database,
  account: Account,
  where: { spaceId: string } | 'mine',
  id: string,
): Promise<void> {
  if (where !== 'mine') await requireRole(db, account.id, where.spaceId, 'manage');
  await withSystem(db, async (c) => {
    const gone = await c.query<Share>(
      `delete from shares where id::text = $1 and ${where === 'mine' ? 'account_id' : 'space_id'} = $2
       returning ${SHARE_COLUMNS}`,
      [id, where === 'mine' ? account.id : where.spaceId],
    );
    if (!gone.rows[0]) throw notFound();
    await journal(c, account, where === 'mine' ? 'share.left' : 'share.removed', gone.rows[0], {
      email: gone.rows[0].email,
    });
  });
}

export interface ShareInfo {
  name: string;
  from: string;
  email: string;
  right: ShareRight;
  state: 'pending' | 'expired' | 'open';
}

const byToken = async (c: Scoped, token: string) =>
  (await c.query<Dated>(`select ${DATED} from shares where $1 = any(link_hashes)`, [hash(token)]))
    .rows[0];

/** What a link says before anyone signs in. */
export async function shareInfo(db: Database, token: string, now = new Date()): Promise<ShareInfo> {
  const share = await withSystem(db, (c) => byToken(c, token));
  if (!share) throw new AppError('shared_not_found', 404);
  const head = await headOf(db, share);
  return {
    name: head.name,
    from: head.sharer.name ?? head.sharer.email,
    email: share.email,
    right: share.right,
    state: share.acceptedAt ? 'open' : share.expiresAt <= now ? 'expired' : 'pending',
  };
}

/** Opens the share for this account, when it has the address it was sent to. */
export async function acceptShare(
  db: Database,
  account: Account,
  token: string,
  now = new Date(),
): Promise<{ share: string }> {
  return withSystem(db, async (c) => {
    const share = await byToken(c, token);
    if (!share) throw new AppError('shared_not_found', 404);
    if (share.accountId === account.id) return { share: share.id };
    if (share.accountId || share.expiresAt <= now) throw new AppError('share_invalid', 400);
    if (share.email.toLowerCase() !== account.email.toLowerCase())
      throw new AppError('share_other_email', 403);
    const done = await c.query(
      'update shares set account_id = $2, accepted_at = $3 where id = $1 and account_id is null',
      [share.id, account.id, now],
    );
    if (!done.rowCount) throw new AppError('share_invalid', 400);
    await journal(c, account, 'share.accepted', share);
    return { share: share.id };
  });
}

export interface SharedRow {
  id: string;
  kind: PartKind;
  name: string;
  from: string;
  right: ShareRight;
}

/** What others showed to this person; what is gone or no longer theirs to show is left out. */
export async function listShared(db: Database, account: Account): Promise<SharedRow[]> {
  const found = await withSystem(db, (c) =>
    c.query<Share>(
      `select ${SHARE_COLUMNS} from shares where account_id = $1 order by accepted_at`,
      [account.id],
    ),
  );
  const rows = await Promise.all(
    found.rows.map(async (share): Promise<SharedRow[]> => {
      const head = await headOf(db, share).catch((error: unknown) => {
        if (error instanceof AppError) return null;
        throw error;
      });
      if (!head) return [];
      const { id, kind, right } = share;
      return [{ id, kind, right, name: head.name, from: head.sharer.name ?? head.sharer.email }];
    }),
  );
  return rows.flat();
}
