import { AppError } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { readStructure, type Field, type Type } from '@trame/structure';
import { requireRole } from '@trame/spaces';
import { FitInput, type Detail } from './domain.ts';
import { detailsOf, toolOf, type SyncDeps } from './kept.ts';
import { problemOf } from './engine.ts';

const FIGURES = ['money', 'number'];
const unitOf = (d: Detail) => d.settings?.currency;
/** Whether a field can hold a detail: the same kind, and never an amount in another currency. */
export const fits = (d: Detail, f: Field): boolean =>
  FIGURES.includes(d.kind)
    ? f.kind === 'number' || (f.kind === 'money' && (!unitOf(d) || unitOf(d) === f.currency))
    : f.kind === d.kind;

export interface Fit {
  /** Each detail there, with the fields that could hold it. */
  details: { key: string; label: string; could: string[]; guessed: boolean }[];
  /** The proposal: the person confirms it or changes it. */
  fields: Record<string, string>;
  /** Fields the list cannot do without, and nothing fills. */
  missing: string[];
}

/** What nobody needs to be asked: the title, and the only field that could hold something. */
function sureOf(details: Detail[], fields: Field[]): Record<string, string> {
  const pairs: Record<string, string> = {};
  for (const d of details) {
    const could = fields.filter((f) => fits(d, f) && !Object.values(pairs).includes(f.key));
    const named = could.find((f) => f.label.toLowerCase() === d.label.toLowerCase());
    const rivals = details.filter(
      (o) =>
        o !== d &&
        FIGURES.includes(o.kind) === FIGURES.includes(d.kind) &&
        (o.kind === d.kind || FIGURES.includes(d.kind)),
    );
    const only = could.length === 1 && d.kind !== 'text' && !rivals.length ? could[0] : undefined;
    const field =
      d.key === 'title'
        ? fields.find((f) => f.key === 'title')
        : (named ?? (d.guessed ? undefined : only));
    if (field) pairs[d.key] = field.key;
  }
  return pairs;
}

/** Which field of a list could take what a place brings: rules first, the AI for what they leave. */
export async function fitPlace(
  deps: SyncDeps,
  account: Account,
  id: string,
  input: unknown,
): Promise<Fit> {
  const parsed = FitInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_sync', 400);
  const { space, place, type: typeId } = parsed.data;
  await requireRole(deps.db, account.id, space, 'apply');
  const type = (await readStructure(deps.db, account, space)).types.find((t) => t.id === typeId);
  if (!type) throw new AppError('type_not_found', 404);
  const tool = toolOf(deps, id);
  const details = await tool
    .access(account.id)
    .then((access) => detailsOf(tool, access, place, account.locale))
    .catch((error: unknown) => {
      throw error instanceof AppError ? error : new AppError(problemOf(error), 502);
    });
  const fields = sureOf(details, type.fields);
  const left = details.filter(
    (d) => !fields[d.key] && type.fields.some((f) => fits(d, f) && !used(fields, f)),
  );
  if (left.length && deps.fit) {
    const told = await deps
      .fit(account, { type, details: left, taken: Object.values(fields) })
      .catch((error: unknown) => {
        // Without it, the person chooses: the screen says the same thing.
        deps.onError?.(error);
        return {} as Record<string, string>;
      });
    for (const d of left) {
      const field = type.fields.find((f) => f.key === told[d.key]);
      if (field && fits(d, field) && !used(fields, field)) fields[d.key] = field.key;
    }
  }
  return {
    details: details.map((d) => ({
      key: d.key,
      label: d.label,
      guessed: d.guessed ?? false,
      could: type.fields
        .filter((f) => fits(d, f) && (d.key === 'title') === (f.key === 'title'))
        .map((f) => f.key),
    })),
    fields,
    missing: missingIn(type, fields),
  };
}
const used = (fields: Record<string, string>, f: Field) => Object.values(fields).includes(f.key);
export const missingIn = (type: Type, fields: Record<string, string>): string[] =>
  type.fields
    .filter((f) => f.required && f.key !== 'title' && !used(fields, f) && !hasDefault(f))
    .map((f) => f.label);
const hasDefault = (f: Field) => 'default' in f && f.default !== undefined;
