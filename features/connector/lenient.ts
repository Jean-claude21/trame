import { conditionOps, SUMMARY_OPS, type TableField } from '@trame/contracts';

type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const keyOf = (fields: TableField[], said: unknown) =>
  typeof said === 'string'
    ? (fields.find((f) => f.key === said || f.label.toLowerCase() === said.toLowerCase())?.key ??
      said)
    : said;

/**
 * What an assistant meant (spec 051): a field by its label, « is » on a list of choices, one option
 * without its list. Only what has one possible meaning is put right; the rest is refused, and said.
 */
export function lenientWhere(fields: TableField[], where: unknown): unknown {
  // A single condition, or a bare list of them.
  if (Array.isArray(where)) return lenientWhere(fields, { match: 'all', rules: where });
  if (!isRaw(where)) return where;
  if (Array.isArray(where.rules))
    return {
      ...where,
      match: where.match ?? 'all',
      rules: where.rules.map((r: unknown) =>
        isRaw(r) && Array.isArray(r.rules) ? lenientWhere(fields, r) : rule(fields, r),
      ),
    };
  return 'field' in where ? { match: 'all', rules: [rule(fields, where)] } : where;
}

function rule(fields: TableField[], said: unknown): unknown {
  if (!isRaw(said)) return said;
  const field = fields.find((f) => f.key === keyOf(fields, said.field));
  if (!field) return said;
  const out: Raw = { ...said, field: field.key };
  const takes = conditionOps(field) as string[];
  if (takes.includes('any')) {
    if (['is', 'equals', 'contains', 'in'].includes(String(out.op))) out.op = 'any';
    if (['is_not', 'not_contains', 'not_in'].includes(String(out.op))) out.op = 'none';
    if (typeof out.value === 'string') out.value = [out.value];
    if (field.kind === 'choice' && Array.isArray(out.value))
      out.value = out.value.map(
        (v: unknown) =>
          (field.options ?? []).find((o) => o.toLowerCase() === String(v).toLowerCase()) ?? v,
      );
  }
  if (field.kind === 'checkbox' && typeof out.value === 'boolean') {
    out.op = out.value === (out.op !== 'is_not') ? 'checked' : 'unchecked';
    delete out.value;
  }
  return out;
}

/** `{sum: "cost"}` or `{field, op}` said for `{cost: "sum"}`. */
export function lenientSummary(fields: TableField[], summary: unknown): unknown {
  if (!isRaw(summary)) return summary;
  if (typeof summary.field === 'string' && typeof summary.op === 'string')
    return { [String(keyOf(fields, summary.field))]: summary.op };
  return Object.fromEntries(
    Object.entries(summary).map(([key, value]) =>
      (SUMMARY_OPS as readonly string[]).includes(key) &&
      !fields.some((f) => f.key === key) &&
      typeof value === 'string'
        ? [String(keyOf(fields, value)), key]
        : [String(keyOf(fields, key)), value],
    ),
  );
}

/** Moments said with seconds or a zone, or as bare hours; words alone are a reminder. */
export function lenientWhen(when: unknown): unknown {
  if (!isRaw(when) || !Array.isArray(when.moments)) return when;
  return {
    ...when,
    kind: when.kind ?? 'moments',
    moments: when.moments.map((moment: unknown) => {
      const at = typeof moment === 'string' ? { at: moment } : moment;
      return isRaw(at) && typeof at.at === 'string'
        ? { ...at, at: at.at.replace(' ', 'T').slice(0, 16) }
        : at;
    }),
  };
}
export const lenientWhat = (what: unknown): unknown =>
  isRaw(what) && what.kind === undefined && typeof what.text === 'string'
    ? { ...what, kind: 'remind' }
    : what;

/** A new collection whose name field has another key: its first text field is the title. */
function titled(ops: unknown[]): unknown[] {
  const was = new Map<number, string>();
  const named = ops.map((op, i) => {
    if (!isRaw(op) || op.op !== 'type.create' || !isRaw(op.type)) return op;
    const fields = op.type.fields;
    if (!Array.isArray(fields) || fields.some((f) => isRaw(f) && f.key === 'title')) return op;
    const first = fields.findIndex((f) => isRaw(f) && f.kind === 'text');
    if (first < 0) return op;
    was.set(i, String((fields[first] as Raw).key));
    const next = fields.map((f, n) => (n === first ? { ...(f as Raw), key: 'title' } : f));
    return { ...op, type: { ...op.type, fields: next } };
  });
  return named.map((op) => {
    const key = isRaw(op) && typeof op.typeOp === 'number' ? was.get(op.typeOp) : undefined;
    if (!key || !isRaw(op) || !isRaw(op.values) || !(key in op.values)) return op;
    const { [key]: title, ...rest } = op.values;
    return { ...op, values: { title, ...rest } };
  });
}

/** Entries said by the collection's name, the fields by their labels, an option in any case. */
export function lenientOps(
  types: { id: string; name: string; aliases: string[]; fields: TableField[] }[],
  ops: unknown[],
): unknown[] {
  return titled(ops).map((op) => {
    if (!isRaw(op) || op.op !== 'entry.create' || typeof op.type !== 'string') return op;
    const said = op.type.trim().toLowerCase();
    const type =
      types.find((t) => t.id === said) ??
      types.find((t) => [t.name, ...t.aliases].some((n) => n.toLowerCase() === said));
    if (!type) return op;
    if (!isRaw(op.values)) return { ...op, type: type.id };
    const values = Object.entries(op.values).map(([key, value]) => {
      const field = type.fields.find((f) => f.key === keyOf(type.fields, key));
      if (!field) return [key, value];
      const option =
        field.kind === 'choice' && typeof value === 'string'
          ? field.options?.find((o) => o.toLowerCase() === value.toLowerCase())
          : undefined;
      return [field.key, option ?? value];
    });
    return { ...op, type: type.id, values: Object.fromEntries(values) };
  });
}
