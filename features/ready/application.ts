import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Account } from '@trame/accounts';
import { submitChange, type Change } from '@trame/entries';
import { AppError, type Database } from '@trame/platform';
import { guardType, readStructure } from '@trame/structure';
import { offered, Ready, withAnswers, withFreeNames, withIds, type OfferedApp } from './domain.ts';

const DIR = join(import.meta.dirname, 'apps');
let held: Map<string, Ready> | undefined;
const all = () =>
  (held ??= new Map(
    readdirSync(DIR)
      .filter((file) => file.endsWith('.json'))
      .map((file): [string, Ready] => [
        file.slice(0, -5),
        Ready.parse(JSON.parse(readFileSync(join(DIR, file), 'utf8'))),
      ])
      .sort(([, a], [, b]) => a.order - b.order),
  ));

export const offeredApps = (locale: 'fr' | 'en'): OfferedApp[] =>
  [...all()].map(([id, app]) => offered(id, app, locale));

/** Adds a ready app to a space, in one Change. What it names itself gets a real id each time. */
export async function takeReady(
  db: Database,
  account: Account,
  spaceId: string,
  id: string,
  {
    timeZone,
    locale = account.locale,
    answers,
  }: { timeZone?: string | undefined; locale?: 'fr' | 'en'; answers?: unknown } = {},
): Promise<Change> {
  const app = all().get(id)?.[locale];
  if (!app) throw new AppError('not_found', 404);
  const ops = withAnswers(app, answers);
  if (!ops) throw new AppError('invalid_input', 400, { path: 'answers' });
  return addWhole(db, account, spaceId, { name: app.name, ops }, timeZone);
}

/** A whole topic written by others, in one Change: its own ids, and names that are free there. */
export async function addWhole(
  db: Database,
  account: Account,
  spaceId: string,
  app: { name: string; ops: Ready['fr']['ops'] },
  timeZone?: string,
): Promise<Change> {
  const { apps, types } = await readStructure(db, account, spaceId);
  const written = withFreeNames(withIds(app.ops, randomUUID), (kind, name) =>
    kind === 'app'
      ? apps.some((a) => a.name.toLowerCase() === name.toLowerCase())
      : guardType({ name, fields: [] }, types).verdict === 'taken',
  );
  const ops = written.map((op) => {
    // A look-alike already there is kept beside it: the person asked for the whole app.
    if (op.op === 'type.create') return { ...op, decision: { keepBoth: app.name } };
    if (op.op === 'routine.create' && timeZone)
      return { ...op, routine: { ...(op.routine as object), timeZone } };
    return op;
  });
  return submitChange(db, account, spaceId, { ops, said: app.name });
}
