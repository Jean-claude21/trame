import { looksOfTypes } from '@trame/contracts';
import { z } from 'zod';
import { accountById, type Account } from '@trame/accounts';
import {
  entriesNow,
  linkedEntries,
  listEntries,
  MAX_ENTRIES,
  nameOf,
  submitChange,
  undoChange,
  type Entry,
} from '@trame/entries';
import { fileContent, listFiles, type FileRow, type Originals } from '@trame/files';
import { AppError, withSystem, type Database } from '@trame/platform';
import { knownPreviews, previewPicture, type Preview } from '@trame/previews';
import { can, roleIn } from '@trame/spaces';
import { readStructure, type Structure, type Type, type View } from '@trame/structure';
import {
  canAddTo,
  dayIn,
  entriesOfPart,
  shownEntry,
  shownShape,
  typesOfPart,
  writable,
  type FieldsShown,
  type PartKind,
  type ShareRight,
} from './domain.ts';

export interface Share {
  id: string;
  spaceId: string;
  kind: PartKind;
  target: string;
  fields: FieldsShown;
  email: string;
  right: ShareRight;
  sharedBy: string;
  timeZone: string;
  accountId: string | null;
}
export const SHARE_COLUMNS = `id, space_id as "spaceId", kind, target, fields, email, access as "right",
  shared_by as "sharedBy", time_zone as "timeZone", account_id as "accountId"`;

const gone = () => new AppError('shared_not_found', 404);

/** What the guest gets: the same shapes as a space, holding only the part. */
export interface SharedPart {
  id: string;
  kind: PartKind;
  name: string;
  from: string;
  right: ShareRight;
  /** The collections where they may add. */
  adds: string[];
  /** The fields they may write, by collection. */
  writes: FieldsShown;
  structure: Structure;
  files: FileRow[];
  entries: Entry[];
  names: Record<string, string>;
}

/** The share, when it is this person's: any other answers as if it did not exist. */
async function mine(db: Database, account: Account, id: string): Promise<Share> {
  if (!z.uuid().safeParse(id).success) throw gone();
  const found = await withSystem(db, (c) =>
    c.query<Share>(`select ${SHARE_COLUMNS} from shares where id = $1 and account_id = $2`, [
      id,
      account.id,
    ]),
  );
  if (!found.rows[0]) throw gone();
  return found.rows[0];
}

/** The part itself, read by who shares: their right to the space is checked each time. */
export async function headOf(db: Database, share: Share) {
  const sharer = await accountById(db, share.sharedBy);
  if (!sharer || !can(await roleIn(db, sharer.id, share.spaceId), 'manage')) throw gone();
  const structure = await readStructure(db, sharer, share.spaceId);
  const alone =
    share.kind === 'entry'
      ? (await entriesNow(db, sharer, share.spaceId, [share.target]))[0]
      : undefined;
  const whole = typesOfPart<Type, View>(structure, share, alone?.typeId);
  const view =
    share.kind === 'view' ? structure.views.find((v) => v.id === share.target) : undefined;
  const name =
    share.kind === 'app'
      ? structure.apps.find((a) => a.id === share.target)?.name
      : share.kind === 'view'
        ? view?.name
        : share.kind === 'type'
          ? whole[0]?.name
          : alone && nameOf(share.fields[alone.typeId] ? shownEntry(alone, share.fields) : alone);
  if (name === undefined || !whole.length) throw gone();
  return { sharer, structure, whole, view, alone, name };
}

/** Everything a share shows. */
export async function openPart(db: Database, share: Share) {
  const { sharer, structure, whole, view, alone, name } = await headOf(db, share);
  const shape = shownShape<Type, View>(structure, share, share.fields, alone?.typeId);
  const all = alone
    ? [alone]
    : (
        await Promise.all(
          shape.types.map((t) =>
            listEntries(db, sharer, share.spaceId, { type: t.id, limit: MAX_ENTRIES }),
          ),
        )
      ).flat();
  const around = await linkedEntries(db, sharer, share.spaceId, all);
  const values = new Map([...around, ...all].map((e) => [e.id, e.values]));
  const kept = entriesOfPart(
    all,
    whole.filter((t) => share.fields[t.id]),
    share,
    view,
    dayIn(share.timeZone),
    {
      fields: (id) => structure.types.find((t) => t.id === id)?.fields as never,
      values: (id) => values.get(id),
      me: sharer.id,
    },
  );
  const entries = kept
    .map((e) => shownEntry(e, share.fields))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  // Of what is linked, the name alone, and only from a field that is shown.
  const told = new Set(entries.flatMap((e) => Object.values(e.values).flat().map(String)));
  const names = Object.fromEntries(
    [...around, ...entries].filter((e) => told.has(e.id)).map((e) => [e.id, nameOf(e)]),
  );
  return { sharer, structure, whole, shape, entries, names, name };
}

export async function readShared(db: Database, account: Account, id: string): Promise<SharedPart> {
  const share = await mine(db, account, id);
  const { sharer, structure, whole, shape, entries, names, name } = await openPart(db, share);
  const held = new Set(
    entries.flatMap((e) =>
      Object.values(e.values).flatMap((v) =>
        Array.isArray(v) ? v.map((r) => (typeof r === 'object' ? r.file : r)) : [String(v)],
      ),
    ),
  );
  const edits = share.right === 'edit';
  return {
    id: share.id,
    kind: share.kind,
    name,
    from: sharer.name ?? sharer.email,
    right: share.right,
    adds:
      edits && share.kind !== 'entry'
        ? whole
            .filter((t) => share.fields[t.id] && canAddTo(t, shape.types, share.fields))
            .map((t) => t.id)
        : [],
    writes: edits
      ? Object.fromEntries(
          shape.types.map((t) => [
            t.id,
            t.fields.filter((f) => writable(f, shape.types)).map((f) => f.key),
          ]),
        )
      : {},
    structure: {
      apps: shape.app ? [{ ...shape.app, description: '' }] : [],
      types: shape.types,
      views: shape.views,
      skills: [],
      names: [],
      looks: looksOfTypes(shape.types, structure.looks),
      people: structure.people.filter((p) => held.has(p.id)).map((p) => ({ ...p, email: '' })),
    },
    files: filesShown(shape.types, entries).size
      ? (await listFiles(db, sharer, share.spaceId))
          .filter((f) => filesShown(shape.types, entries).has(f.id))
          .map((f) => ({
            ...f,
            store: 'local' as const,
            link: '',
            path: '',
            ownerId: null,
            versions: [],
            uses: 0,
          }))
      : [],
    entries,
    names,
  };
}

/** The files the shown fields hold. */
function filesShown(types: Type[], entries: Entry[]): Set<string> {
  return new Set(
    entries.flatMap((e) =>
      (types.find((t) => t.id === e.typeId)?.fields ?? [])
        .filter((f) => f.kind === 'file')
        .flatMap((f) => (Array.isArray(e.values[f.key]) ? (e.values[f.key] as unknown[]) : []))
        .map((r) => (typeof r === 'string' ? r : (r as { file: string }).file)),
    ),
  );
}

/** The bytes of a file a shown field holds; any other of the space does not exist for them. */
export async function sharedFile(
  db: Database,
  originals: Originals,
  account: Account,
  id: string,
  file: string,
) {
  const share = await mine(db, account, id);
  const { sharer, shape, entries } = await openPart(db, share);
  if (!filesShown(shape.types, entries).has(file)) throw new AppError('file_not_found', 404);
  return fileContent(db, originals, sharer, share.spaceId, file);
}

/** The previews, already read, of the web addresses the shown fields hold; no page is opened for a guest. */
export async function sharedPreviews(
  db: Database,
  account: Account,
  id: string,
): Promise<{ spaceId: string; previews: Preview[] }> {
  const share = await mine(db, account, id);
  const { shape, entries } = await openPart(db, share);
  const held = entries.flatMap((e) =>
    (shape.types.find((t) => t.id === e.typeId)?.fields ?? [])
      .filter((f) => f.kind === 'text' && f.format === 'url')
      .flatMap((f) => (typeof e.values[f.key] === 'string' ? [e.values[f.key] as string] : [])),
  );
  return {
    spaceId: share.spaceId,
    previews: await knownPreviews(db, share.spaceId, [...new Set(held)]),
  };
}

/** Where the picture of one of those previews is; any other does not exist for them. */
export async function sharedPicture(db: Database, account: Account, id: string, preview: string) {
  const { spaceId, previews } = await sharedPreviews(db, account, id);
  if (!previews.some((p) => p.picture === preview)) throw new AppError('preview_not_found', 404);
  return previewPicture(db, spaceId, preview);
}

const Values = z.record(z.string().min(1).max(60), z.unknown());
/** All a guest may ask: to add an entry, or to correct one. */
const Write = z.object({
  ops: z
    .array(
      z.discriminatedUnion('op', [
        z.object({
          op: z.literal('entry.create'),
          type: z.uuid(),
          values: Values,
          today: z.iso.date().optional(),
        }),
        z.object({ op: z.literal('entry.update'), entry: z.uuid(), values: Values }),
      ]),
    )
    .min(1)
    .max(50),
});

/** Writes through the same pipe, under the guest's name; whoever shares can undo it. */
export async function writeShared(db: Database, account: Account, id: string, input: unknown) {
  const share = await mine(db, account, id);
  if (share.right !== 'edit') throw new AppError('forbidden', 403);
  const parsed = Write.safeParse(input);
  if (!parsed.success) throw new AppError('shared_not_allowed', 403);
  const { sharer, whole, shape, entries } = await openPart(db, share);
  const here = new Set(entries.map((e) => e.id));
  const ops = parsed.data.ops.map((op) => {
    const typeId =
      op.op === 'entry.create' ? op.type : entries.find((e) => e.id === op.entry)?.typeId;
    const type = shape.types.find((t) => t.id === typeId);
    const all = whole.find((t) => t.id === typeId);
    if (!type || !all) throw new AppError('entry_not_found', 404);
    if (
      op.op === 'entry.create' &&
      (share.kind === 'entry' || !canAddTo(all, shape.types, share.fields))
    )
      throw new AppError('shared_not_allowed', 403);
    for (const [key, value] of Object.entries(op.values)) {
      const field = type.fields.find((f) => f.key === key);
      // Emptied by a form that starts from every field: nothing is asked.
      if (!field || !writable(field, shape.types)) {
        if (value === null && op.op === 'entry.create') continue;
        throw new AppError('shared_not_allowed', 403);
      }
      if (
        field.kind === 'link' &&
        value !== null &&
        ![value].flat().every((v) => here.has(String(v)))
      )
        throw new AppError('shared_not_allowed', 403);
    }
    if (op.op === 'entry.update') return op;
    // A person set by default is someone of the space: a guest is not.
    const nobody = all.fields.filter((f) => f.kind === 'person').map((f) => [f.key, null]);
    const given = Object.entries(op.values).filter(([key]) =>
      type.fields.some((f) => f.key === key && writable(f, shape.types)),
    );
    return { ...op, values: Object.fromEntries([...nobody, ...given]) };
  });
  const change = await submitChange(
    db,
    account,
    share.spaceId,
    { ops, via: 'console' },
    { guest: true },
  ).catch((error: unknown) => {
    // A refusal never names what is not shown.
    if (error instanceof AppError) throw new AppError(error.code, error.status);
    throw error;
  });
  const made = change.effects.filter((e) => e.kind === 'entry.created').map((e) => e.id);
  if (made.length) {
    const after = new Set((await openPart(db, share)).entries.map((e) => e.id));
    if (!made.every((e) => after.has(e))) {
      await undoChange(db, sharer, share.spaceId, change.id);
      throw new AppError('shared_outside', 409);
    }
  }
  return {
    id: change.id,
    state: change.state,
    effects: change.effects.map((e) => ({ kind: e.kind, id: e.id })),
  };
}
