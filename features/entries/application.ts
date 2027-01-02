import { type Scoped, AppError, type Database, withSystem, withAccount } from '@trame/platform';
import type { z } from 'zod';
import { type Account, accountIn } from '@trame/accounts';
import { requireRole, can, memberRoleIn } from '@trame/spaces';
import { byService, type RoutineState, isPressed } from '@trame/routines';
import { uploadNamesIn, fileNamesIn } from '@trame/files';
import { ChangeInput, type Operation } from './operations.ts';
import { type ChangeState, type ChangeSource, CHANGE_SOURCES } from './domain.ts';
import {
  type ChangeRow,
  CHANGE_COLUMNS,
  type Change,
  type Impact,
  journal,
  toChange,
} from './kept.ts';
import { withImpact } from './impact.ts';
import { applyOps, followDates } from './applying.ts';
import { undoEffect } from './undo.ts';

async function lockedChange(
  c: Scoped,
  spaceId: string,
  changeId: string,
): Promise<ChangeRow & { account_id: string | null }> {
  const row = (
    await c.query<ChangeRow & { account_id: string | null }>(
      `select ${CHANGE_COLUMNS}, account_id from changes where id = $1 and space_id = $2 for update`,
      [changeId, spaceId],
    )
  ).rows[0];
  if (!row) throw new AppError('change_not_found', 404);
  return row;
}

/** Told once a write is kept, with its space and who wrote (spec 050: the agenda follows). */
type Follower = (space: string, accountId: string) => void;
const listeners = new Set<Follower>();
export function onWrite(then: Follower): () => void {
  listeners.add(then);
  return () => listeners.delete(then);
}
function told(change: Change, space: string, accountId: string): Change {
  if (change.state !== 'proposed') for (const tell of listeners) tell(space, accountId);
  return change;
}

/**
 * The single pipe: every write of a space. With the right to apply, the batch applies now (unless
 * a proposal is asked); with the right to propose, it is checked in full, then waits for approval.
 */
export async function submitChange(
  db: Database,
  account: Account,
  spaceId: string,
  input: unknown,
  /** `guest`: not a member, and already checked to write only the part shared with them (spec 086). */
  options: { internal?: boolean; guest?: boolean; unit?: string | undefined } = {},
): Promise<Change> {
  const role = options.guest ? 'edit' : await requireRole(db, account.id, spaceId, 'propose');
  const parsed = ChangeInput.safeParse(input);
  if (!parsed.success) {
    throw new AppError('invalid_change', 400, {
      path: parsed.error.issues[0]?.path.map(String).join('.') ?? '',
    });
  }
  const change = parsed.data;
  // Keys are given from their own routes, which make them (spec 016).
  const accessOp = change.ops.findIndex((op) => op.op.startsWith('access.'));
  if (accessOp >= 0 && !options.internal)
    throw new AppError('invalid_change', 400, { path: `ops.${accessOp}.op` });
  if (accessOp >= 0 && !can(role, 'apply')) throw new AppError('forbidden', 403);
  // What will use the person's services by itself waits for their own yes, whoever writes it (spec 092).
  const applyNow =
    can(role, 'apply') &&
    !change.propose &&
    (change.via === 'console' || !(await usesServices(db, spaceId, change.ops)));
  return told(
    await withSystem(db, async (c) => {
      const made = await writeChange(c, account, spaceId, change, applyNow);
      // The step of a work that wrote it (spec 104).
      if (options.unit)
        await c.query('update changes set unit_id = $2 where id = $1', [made.id, options.unit]);
      return made;
    }),
    spaceId,
    account.id,
  );
}

/** Whether an operation sets, or changes, a routine that uses the person's services. */
async function usesServices(db: Database, spaceId: string, ops: Operation[]): Promise<boolean> {
  // One made of rules does nothing when made: it is its start that waits for a yes (spec 104). A button
  // works as soon as it is there (spec 111).
  const acts = (what: { kind: string }) => byService(what) && what.kind !== 'rule';
  const button = ({ when, what, paused }: RoutineState) =>
    what.kind === 'rule' && isPressed(when) && !paused;
  if (
    ops.some((op) => op.op === 'routine.create' && (acts(op.routine.what) || button(op.routine as RoutineState))) // prettier-ignore
  )
    return true;
  const changed = ops.flatMap((op) =>
    // Stopping one is never held back.
    op.op === 'routine.update' && Object.keys(op.values).some((key) => key !== 'paused')
      ? [op.routine]
      : [],
  );
  const started = ops.flatMap((op) =>
    op.op === 'routine.update' && op.values.paused !== true ? [op.routine] : [],
  );
  if (!changed.length && !started.length) return false;
  if (ops.some((op) => op.op === 'routine.update' && op.values.what && acts(op.values.what)))
    return true;
  const rows = await withSystem(db, (c) =>
    c.query(
      `select 1 from routines where space_id = $1
         and ((id = any($2::uuid[]) and action->>'kind' in ('bring', 'act'))
           or (id = any($3::uuid[]) and action->>'kind' = 'rule'))`,
      [spaceId, changed, started],
    ),
  );
  return Boolean(rows.rowCount);
}

/** Holds the space's writes until the transaction ends: one Change at a time. */
export const lockChanges = (c: Scoped, spaceId: string) =>
  c.query('select pg_advisory_xact_lock(hashtext($1))', [`changes:${spaceId}`]);

/**
 * What a routine writes (spec 037): one entry from a template, by the person it belongs to, through
 * the same pipe, inside the routine's own transaction so it is written once.
 */
export async function createByRoutineIn(
  c: Scoped,
  ask: { accountId: string; spaceId: string; type: string; template: string; today: string },
): Promise<void> {
  const account = await accountIn(c, ask.accountId);
  const role = account && (await memberRoleIn(c, account.id, ask.spaceId));
  if (!account || !role || !can(role, 'apply')) throw new AppError('forbidden', 403);
  const { type, template, today } = ask;
  const change = ChangeInput.parse({
    via: 'routine',
    ops: [{ op: 'entry.create', type, template, today, values: {} }],
  });
  // Whoever follows waits a moment, long after this transaction ends.
  told(await writeChange(c, account, ask.spaceId, change, true), ask.spaceId, account.id);
}

/** Writes a checked Change inside the caller's transaction: applied, or kept as a proposal. */
async function writeChange(
  c: Scoped,
  account: Account,
  spaceId: string,
  change: z.output<typeof ChangeInput>,
  applyNow: boolean,
): Promise<Change> {
  await lockChanges(c, spaceId);
  // A file op carries the upload's name: the proposal and the history say which file it is.
  const names = await uploadNamesIn(
    c,
    spaceId,
    change.ops.flatMap((op) =>
      op.op === 'file.add' || op.op === 'file.version' ? [op.upload] : [],
    ),
  );
  const gone = await fileNamesIn(
    c,
    spaceId,
    change.ops.flatMap((op) => (op.op === 'file.forget' ? [op.file] : [])),
  );
  for (const op of change.ops) {
    const name =
      op.op === 'file.add' || op.op === 'file.version'
        ? names.get(op.upload)
        : op.op === 'file.forget'
          ? gone.get(op.file)
          : undefined;
    if (op.op === 'file.add' || op.op === 'file.version' || op.op === 'file.forget') {
      if (name) op.name = name;
      else delete op.name;
    }
  }
  const id = (
    await c.query<{ id: string }>(
      `insert into changes (space_id, state, account_id, actor, access, via, said, ops)
         values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
      [
        spaceId,
        applyNow ? 'applied' : 'proposed',
        account.id,
        account.name ?? account.email,
        change.access ?? null,
        change.via,
        change.said,
        JSON.stringify(change.ops),
      ],
    )
  ).rows[0]!.id;
  let impact: Impact[] = [];
  if (applyNow) {
    const { done: effects, impact: elsewhere } = await withImpact(c, spaceId, change.ops, () =>
      applyOps(c, account, spaceId, id, change.ops),
    );
    impact = elsewhere;
    await c.query(
      'update changes set effects = $2, decided_by = $3, decided_at = now() where id = $1',
      [id, JSON.stringify(effects), account.id],
    );
  } else {
    // A proposal is checked in full now, then nothing of it is kept until it is accepted.
    await c.query('savepoint proposal');
    await applyOps(c, account, spaceId, id, change.ops);
    await c.query('rollback to savepoint proposal');
  }
  await journal(c, account, applyNow ? 'change.applied' : 'change.proposed', id, {
    space: spaceId,
    ops: change.ops.length,
    via: change.via,
    ...(change.access ? { access: change.access } : {}),
  });
  const row = (
    await c.query<ChangeRow>(`select ${CHANGE_COLUMNS} from changes where id = $1`, [id])
  ).rows[0]!;
  return { ...toChange(row), impact };
}

/** Accepts a proposal: checked again against the space as it is now, then applied. */
export async function acceptChange(
  db: Database,
  account: Account,
  spaceId: string,
  changeId: string,
): Promise<Change> {
  await requireRole(db, account.id, spaceId, 'apply');
  const change = await withSystem(db, async (c) => {
    await lockChanges(c, spaceId);
    const row = await lockedChange(c, spaceId, changeId);
    if (row.state !== 'proposed') throw new AppError('change_not_proposed', 409);
    const { done: effects, impact } = await withImpact(c, spaceId, row.ops, () =>
      applyOps(c, account, spaceId, changeId, row.ops),
    );
    const updated = (
      await c.query<ChangeRow>(
        `update changes set state = 'applied', effects = $2, decided_by = $3, decided_at = now() where id = $1 returning ${CHANGE_COLUMNS}`,
        [changeId, JSON.stringify(effects), account.id],
      )
    ).rows[0]!;
    await journal(c, account, 'change.accepted', changeId, { space: spaceId });
    return { ...toChange(updated), impact };
  });
  return told(change, spaceId, account.id);
}

/** Refuses a proposal: someone who can apply, or its author withdrawing it. */
export async function refuseChange(
  db: Database,
  account: Account,
  spaceId: string,
  changeId: string,
): Promise<Change> {
  const role = await requireRole(db, account.id, spaceId, 'read');
  return withSystem(db, async (c) => {
    const row = await lockedChange(c, spaceId, changeId);
    if (!can(role, 'apply') && row.account_id !== account.id) throw new AppError('forbidden', 403);
    if (row.state !== 'proposed') throw new AppError('change_not_proposed', 409);
    const updated = (
      await c.query<ChangeRow>(
        `update changes set state = 'refused', decided_by = $2, decided_at = now() where id = $1 returning ${CHANGE_COLUMNS}`,
        [changeId, account.id],
      )
    ).rows[0]!;
    await journal(c, account, 'change.refused', changeId, { space: spaceId });
    return toChange(updated);
  });
}

/** Undoes an applied Change in full, last operation first; refused when something changed since. */
export async function undoChange(
  db: Database,
  account: Account,
  spaceId: string,
  changeId: string,
): Promise<Change> {
  await requireRole(db, account.id, spaceId, 'apply');
  const change = await withSystem(db, async (c) => {
    await lockChanges(c, spaceId);
    const row = await lockedChange(c, spaceId, changeId);
    if (row.state !== 'applied') throw new AppError('change_not_applied', 409);
    const { impact } = await withImpact(c, spaceId, row.effects, async () => {
      for (const effect of [...row.effects].reverse())
        await undoEffect(c, account, spaceId, effect);
    });
    await followDates(c, spaceId, row.effects);
    const updated = (
      await c.query<ChangeRow>(
        `update changes set state = 'undone', undone_by = $2, undone_at = now() where id = $1 returning ${CHANGE_COLUMNS}`,
        [changeId, account.id],
      )
    ).rows[0]!;
    await journal(c, account, 'change.undone', changeId, { space: spaceId });
    return { ...toChange(updated), impact };
  });
  return told(change, spaceId, account.id);
}

/** The Changes of a space, newest first: proposed ones are « À valider », all are the history. */
export async function listChanges(
  db: Database,
  account: Account,
  spaceId: string,
  options: {
    state?: ChangeState;
    limit?: number;
    /** Whose Changes (spec 011): the person, other members, accesses, routines. */
    who?: ChangeSource;
    /** Only Changes that touched this app, its types or their entries. */
    app?: string;
    /** Only what one access wrote for this person, by the name it signs with. */
    by?: string;
    /** Only Changes made before this time (« Voir plus »). */
    before?: string;
  } = {},
): Promise<Change[]> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) => {
    const rows = await c.query<ChangeRow>(
      `select ${CHANGE_COLUMNS} from changes ch where space_id = $1 and ($2::text is null or state = $2)
       and ($4::timestamptz is null or created_at < $4)
       and (case $5::text
         when 'me' then account_id = $6 and access is null and via = 'console'
         when 'members' then account_id is distinct from $6 and access is null and via = 'console'
         when 'ai' then access is not null or via in ('chat', 'api')
         when 'routines' then via in ('routine', 'messenger', 'calendar')
         else true end)
       and ($7::uuid is null or exists (
         select 1 from jsonb_array_elements(ch.effects) ef
         where ef ->> 'id' = $7::text
           or ef ->> 'id' in (select id::text from types where app_id = $7)
           or ef ->> 'id' in (select e.id::text from entries e join types t on t.id = e.type_id
                              where t.app_id = $7)))
       and ($8::text is null or access = $8 and account_id = $6)
       order by created_at desc, id limit $3`,
      [
        spaceId,
        options.state ?? null,
        Math.min(options.limit ?? 50, 200),
        options.before ?? null,
        options.who ?? null,
        account.id,
        options.app ?? null,
        options.by ?? null,
      ],
    );
    return rows.rows.map(toChange);
  });
}

export interface DeletedEntry {
  id: string;
  title: string;
  typeId: string;
  type: string;
  deletedAt: Date;
  /** The Change that removed it: undoing it brings the entry back. */
  change: string | null;
}
/** What was removed and can come back, the latest first (spec 081). */
export async function listDeleted(
  db: Database,
  account: Account,
  spaceId: string,
  before?: string,
): Promise<DeletedEntry[]> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<DeletedEntry>(
          `select e.id, coalesce(e.values ->> 'title', '') as title, e.type_id as "typeId", t.name as type,
             e.deleted_at as "deletedAt", (
               select ch.id from changes ch where ch.space_id = $1 and ch.state = 'applied'
                 and ch.effects @> jsonb_build_array(jsonb_build_object('kind', 'entry.deleted', 'id', e.id))
               order by ch.created_at desc limit 1) as change
           from entries e join types t on t.id = e.type_id
           where e.space_id = $1 and e.deleted_at is not null
             and ($2::timestamptz is null or e.deleted_at < $2)
           order by e.deleted_at desc, e.id limit 50`,
          [spaceId, before ?? null],
        )
      ).rows,
  );
}

/** Which kinds of Changes a space has, to show only the history filters that find something. */
export async function changeSources(
  db: Database,
  account: Account,
  spaceId: string,
): Promise<ChangeSource[]> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) => {
    const row = (
      await c.query<Record<ChangeSource, boolean>>(
        `select bool_or(account_id = $2 and access is null and via = 'console') as me,
           bool_or(account_id is distinct from $2 and access is null and via = 'console') as members,
           bool_or(access is not null or via in ('chat', 'api')) as ai,
           bool_or(via in ('routine', 'messenger', 'calendar')) as routines
         from changes where space_id = $1`,
        [spaceId, account.id],
      )
    ).rows[0]!;
    return CHANGE_SOURCES.filter((k) => row[k]);
  });
}
