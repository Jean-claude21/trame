import type { Account } from '@trame/accounts';
import type { Change } from '@trame/entries';
import { AppError, recordJournal, withAccount, withSystem, type Database } from '@trame/platform';
import { listRoutines } from '@trame/routines';
import { requireRole } from '@trame/spaces';
import { readStructure, type Field } from '@trame/structure';
import { z } from 'zod';
import { addWhole } from './application.ts';
import { madeBy, type OfferedApp } from './domain.ts';
import { modelOf, type Model } from './model.ts';

/** What anyone with the link reads, before or without an account: a structure, and nothing else. */
export interface ModelShown {
  name: string;
  description: string;
  makes: OfferedApp['makes'];
  lists: { name: string; fields: { label: string; kind: string; options?: string[] }[] }[];
}
export interface GivenModel {
  id: string;
  appId: string;
  name: string;
  createdAt: Date;
  taken: number;
}

function shown({ name, description, ops }: Omit<Model, 'left'>): ModelShown {
  const lists = new Map<string, ModelShown['lists'][0]>();
  for (const op of ops) {
    const made = (
      op.op === 'type.create' ? op.type : op.op === 'type.update' ? op.values : null
    ) as { name?: string; fields?: Field[] } | null;
    if (!made?.fields) continue;
    const id = String(op.op === 'type.create' ? op.id : op.type);
    lists.set(id, {
      name: made.name ?? lists.get(id)?.name ?? '',
      fields: made.fields.map((f) => ({
        label: f.label,
        kind: f.kind,
        ...(f.kind === 'choice' ? { options: f.options } : {}),
      })),
    });
  }
  return { name, description, makes: madeBy(ops), lists: [...lists.values()] };
}

/** The topic as it would be given now; only who owns the space may give a part of it outside. */
async function made(db: Database, account: Account, spaceId: string, appId: string) {
  await requireRole(db, account.id, spaceId, 'manage');
  const structure = await readStructure(db, account, spaceId);
  const app = structure.apps.find((a) => a.id === appId);
  if (!app) throw new AppError('app_not_found', 404);
  const routines = await listRoutines(db, account, spaceId);
  return modelOf(
    structure,
    app,
    routines.filter((r) => r.accountId === account.id),
  );
}

/** What the model would hold, and what stays, before any link exists. */
export async function previewModel(
  db: Database,
  account: Account,
  spaceId: string,
  appId: string,
): Promise<ModelShown & { left: Model['left'] }> {
  const model = await made(db, account, spaceId, appId);
  return { ...shown(model), left: model.left };
}

const COLUMNS = 'id, app_id as "appId", name, created_at as "createdAt", taken';

/** Makes the model and its link: what the topic becomes afterwards does not change it. */
export async function giveModel(
  db: Database,
  account: Account,
  spaceId: string,
  appId: string,
): Promise<GivenModel> {
  const { name, description, ops } = await made(db, account, spaceId, appId);
  const body = { name, description, ops };
  return withSystem(db, async (c) => {
    const row = (
      await c.query<GivenModel>(
        `insert into models (space_id, account_id, app_id, name, body) values ($1, $2, $3, $4, $5)
         returning ${COLUMNS}`,
        [spaceId, account.id, appId, body.name, JSON.stringify(body)],
      )
    ).rows[0]!;
    await recordJournal(c, {
      accountId: account.id,
      actor: account.email,
      kind: 'models.given',
      subject: appId,
      data: { space: spaceId },
    });
    return row;
  });
}

export async function listModels(
  db: Database,
  account: Account,
  spaceId: string,
): Promise<GivenModel[]> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<GivenModel>(
          `select ${COLUMNS} from models where space_id = $1 and account_id = $2 and stopped_at is null
           order by created_at desc`,
          [spaceId, account.id],
        )
      ).rows,
  );
}

/** Its link opens nothing any more; what was already added elsewhere is theirs. */
export async function stopModel(db: Database, account: Account, id: string): Promise<void> {
  const done = await withSystem(db, (c) =>
    c.query(
      'update models set stopped_at = now() where id = $1 and account_id = $2 and stopped_at is null',
      [known(id), account.id],
    ),
  );
  if (!done.rowCount) throw new AppError('model_not_found', 404);
}

const known = (id: string) => {
  if (!z.uuid().safeParse(id).success) throw new AppError('model_not_found', 404);
  return id;
};
async function bodyOf(db: Database, id: string) {
  const row = (
    await withSystem(db, (c) =>
      c.query<{ body: Omit<Model, 'left'> }>(
        'select body from models where id = $1 and stopped_at is null',
        [known(id)],
      ),
    )
  ).rows[0];
  if (!row) throw new AppError('model_not_found', 404);
  return row.body;
}

export const readModel = async (db: Database, id: string): Promise<ModelShown> =>
  shown(await bodyOf(db, id));

/** Adds the model to a space of the person, in one Change; its buttons and routines wait to be turned on. */
export async function takeModel(
  db: Database,
  account: Account,
  spaceId: string,
  id: string,
  timeZone?: string,
): Promise<Change> {
  const change = await addWhole(db, account, spaceId, await bodyOf(db, id), timeZone);
  await withSystem(db, (c) => c.query('update models set taken = taken + 1 where id = $1', [id]));
  return change;
}
