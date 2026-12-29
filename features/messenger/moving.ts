import { AppError, withAccount, type Database } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { listSpaces, roleIn, type Space } from '@trame/spaces';
import { refuseChange, submitChange, undoChange } from '@trame/entries';
import { readStructure } from '@trame/structure';
import { holdElsewhere } from '@trame/files';
import { moveData } from './domain.ts';

/** At most this many spaces under a kept message. */
const MAX_PLACES = 12;

/** The operation that keeps words as a note of a space, or null when nothing there receives them. */
export async function noteIn(db: Database, account: Account, space: Space, text: string) {
  const structure = await readStructure(db, account, space.id);
  const capture = structure.types.find((t) => t.id === space.captureTypeId);
  if (!capture) return null;
  // The long text of the collection for quick notes, or its title.
  const field =
    capture.fields.find((f) => f.kind === 'text' && f.long) ??
    capture.fields.find((f) => f.key === 'title')!;
  return { op: 'entry.create', type: capture.id, values: { [field.key]: text } };
}

/** The other spaces where the person may write what they just sent, a button each. */
export async function placesFor(
  db: Database,
  account: Account,
  kept: { change: string; space: string; text: boolean },
): Promise<{ label: string; data: string }[]> {
  return (await listSpaces(db, account))
    .filter((s) => s.id !== kept.space && s.role !== 'read' && (s.captureTypeId || !kept.text))
    .slice(0, MAX_PLACES)
    .map((s) => ({ label: s.name, data: moveData(kept.change, s.id) }));
}

interface KeptOp {
  op: string;
  upload?: string;
  values?: Record<string, unknown>;
}

/** Undone when it was written, withdrawn when it only waited. */
const takeBack = (db: Database, account: Account, space: string, id: string, state: string) =>
  (state === 'proposed' ? refuseChange : undoChange)(db, account, space, id);

/**
 * What the person sent goes to another space (spec 085): written there first, then undone where it was,
 * so that nothing is ever lost on the way. Null when it can no longer move: filed, corrected or moved since.
 */
export async function moveKept(
  db: Database,
  account: Account,
  changeId: string,
  toSpace: string,
): Promise<{ change: string; space: Space; text: boolean } | null> {
  const kept = await withAccount(db, account.id, (c) =>
    c.query<{ space: string; state: string; ops: KeptOp[]; said: string }>(
      `select space_id as space, state, ops, said from changes
       where id = $1 and account_id = $2 and via = 'messenger' and state in ('applied', 'proposed')`,
      [changeId, account.id],
    ),
  );
  const from = kept.rows[0];
  const space = (await listSpaces(db, account)).find((s) => s.id === toSpace);
  const role = await roleIn(db, account.id, toSpace);
  if (!from || !space || !role || role === 'read' || from.space === toSpace) return null;
  const ops: unknown[] = [];
  let text = false;
  for (const op of from.ops) {
    if (op.op === 'file.add' && op.upload) {
      const upload = await holdElsewhere(db, account, op.upload, toSpace);
      if (upload) ops.push({ op: 'file.add', upload });
    }
    const words = Object.values(op.values ?? {}).find((v) => typeof v === 'string');
    if (op.op === 'entry.create' && typeof words === 'string') {
      const note = await noteIn(db, account, space, words);
      if (!note) return null;
      ops.push(note);
      text = true;
    }
  }
  if (!ops.length) return null;
  const made = await submitChange(db, account, toSpace, {
    ops: ops as never,
    via: 'messenger',
    said: from.said,
    propose: role === 'propose',
  });
  try {
    await takeBack(db, account, from.space, changeId, from.state);
  } catch (error) {
    await takeBack(db, account, toSpace, made.id, made.state);
    if (error instanceof AppError) return null;
    throw error;
  }
  return { change: made.id, space, text };
}
