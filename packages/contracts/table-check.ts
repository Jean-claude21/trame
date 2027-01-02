import {
  type TableField,
  Where,
  COMPUTED,
  ME,
  TableSettings,
  type Linked,
  fieldAt,
  conditionOps,
  DATE_SPANS,
  type DateSpan,
  canGroup,
  canStage,
  canCover,
  summaryOps,
  Condition,
  type WhereRule,
} from './table.ts';
import { list, isComplete } from './table-rows.ts';

/**
 * What is wrong with the conditions of a rollup (spec 041): they read the stored fields of the linked
 * entries, never further links, computed values or « me », which would differ by reader.
 */
export function rollupWhereProblem(fields: TableField[], where: Where): TableProblem | null {
  const stored = fields.filter((f) => !COMPUTED.includes(f.kind));
  const problem = tableProblem(stored, { where });
  if (problem) return problem;
  const rules = where.rules.flatMap((r) => ('rules' in r ? r.rules : [r]));
  const mine = rules.find((c) => list(c.value).includes(ME));
  return mine ? { code: 'condition_value', field: mine.field } : null;
}

export type TableProblem = {
  code: 'unknown_field' | 'condition' | 'condition_value' | 'group' | 'summary' | 'stage' | 'cover';
  field: string;
};

/** What a saved setting asks that these fields cannot give, or null. */
export function tableProblem(
  fields: TableField[],
  settings: TableSettings,
  linked?: Linked,
): TableProblem | null {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const conditions = (settings.where?.rules ?? []).flatMap((r) => ('rules' in r ? r.rules : [r]));
  for (const c of conditions) {
    const field = fieldAt(fields, c.field, linked)?.field;
    if (!field) return { code: 'unknown_field', field: c.field };
    if (!conditionOps(field).includes(c.op)) return { code: 'condition', field: c.field };
    if (!isComplete(c)) return { code: 'condition_value', field: c.field };
    if (c.op === 'during' && !DATE_SPANS.includes(c.value as DateSpan))
      return { code: 'condition_value', field: c.field };
    if (
      field.kind === 'choice' &&
      (c.op === 'any' || c.op === 'none') &&
      list(c.value).some((v) => !(field.options ?? []).includes(v))
    )
      return { code: 'condition_value', field: c.field };
  }
  for (const key of [...(settings.sort ?? []).map((s) => s.field), ...(settings.columns ?? [])])
    if (!byKey.has(key)) return { code: 'unknown_field', field: key };
  for (const g of settings.group ?? []) {
    const field = byKey.get(g.field);
    if (!field) return { code: 'unknown_field', field: g.field };
    if (!canGroup(field)) return { code: 'group', field: g.field };
  }
  if (settings.chips !== undefined) {
    const field = byKey.get(settings.chips);
    if (field?.kind !== 'choice') return { code: 'unknown_field', field: settings.chips };
  }
  if (settings.stage !== undefined) {
    const field = byKey.get(settings.stage);
    if (!field) return { code: 'unknown_field', field: settings.stage };
    if (!canStage(field)) return { code: 'stage', field: settings.stage };
  }
  if (settings.cover) {
    const field = byKey.get(settings.cover);
    if (!field) return { code: 'unknown_field', field: settings.cover };
    if (!canCover(field)) return { code: 'cover', field: settings.cover };
  }
  for (const [key, op] of Object.entries(settings.summary ?? {})) {
    const field = byKey.get(key);
    if (!field) return { code: 'unknown_field', field: key };
    if (!summaryOps(field).includes(op)) return { code: 'summary', field: key };
  }
  return null;
}

/** The settings without what these fields no longer give: a field removed since is forgotten. */
export function pruneSettings(
  fields: TableField[],
  s: TableSettings,
  linked?: Linked,
): TableSettings {
  const has = (key: string) => fields.some((f) => f.key === key);
  const good = (c: Condition) =>
    tableProblem(fields, { where: { match: 'all', rules: [c] } }, linked) === null;
  const rules = (s.where?.rules ?? []).flatMap((r): WhereRule[] => {
    if (!('rules' in r)) return good(r) ? [r] : [];
    const kept = r.rules.filter(good);
    return kept.length ? [{ ...r, rules: kept }] : [];
  });
  const sort = (s.sort ?? []).filter((x) => has(x.field));
  const group = (s.group ?? []).filter((g) => tableProblem(fields, { group: [g] }) === null);
  const summary = Object.fromEntries(
    Object.entries(s.summary ?? {}).filter(
      ([key, op]) => tableProblem(fields, { summary: { [key]: op } }) === null,
    ),
  );
  const columns = (s.columns ?? []).filter(has);
  return {
    ...(rules.length ? { where: { match: s.where!.match, rules } } : {}),
    ...(sort.length ? { sort } : {}),
    ...(group.length ? { group } : {}),
    ...(Object.keys(summary).length ? { summary } : {}),
    ...(s.chips && tableProblem(fields, { chips: s.chips }) === null ? { chips: s.chips } : {}),
    ...(s.origin ? { origin: s.origin } : {}),
    ...(s.stage && tableProblem(fields, { stage: s.stage }) === null ? { stage: s.stage } : {}),
    ...(columns.length || s.columns?.length === 0 ? { columns } : {}),
    ...(s.cover === null || (s.cover && tableProblem(fields, { cover: s.cover }) === null)
      ? { cover: s.cover }
      : {}),
  };
}
