import type { Field, Structure, Type } from '@trame/structure';

type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** The details a person fills in a new collection, its title aside, before it asks too much. */
export const SMALL = 5;
const filledByHand = (f: { key: string; kind: string }) =>
  f.key !== 'title' && f.kind !== 'rollup' && f.kind !== 'formula';

const words = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((w) => w.replace(/[sx]$/, ''))
    .filter((w) => w.length > 3);
const shape = (fields: { key: string; kind: string; label: string }[]) =>
  new Set(fields.filter(filledByHand).map((f) => `${words(f.label).join(' ') || f.label.toLowerCase()}:${f.kind}`)); // prettier-ignore

/**
 * The collection already there that a new one looks like (spec 111): one name inside the other, with a
 * detail in common, or most of their details the same. Wider than the guard of types, which refuses for
 * good: this only asks the assistant to look first.
 */
export function resembles(
  made: { name: string; aliases?: string[]; fields: Pick<Field, 'key' | 'kind' | 'label'>[] },
  types: Type[],
): Type | null {
  const mine = shape(made.fields);
  for (const type of types) {
    const theirs = shape(type.fields);
    const shared = [...mine].filter((s) => theirs.has(s)).length;
    const least = Math.min(mine.size, theirs.size);
    if (shared >= 2 && shared / least >= 0.6) return type;
    const named = [made.name, ...(made.aliases ?? [])].map(words).filter((w) => w.length);
    const inside = [type.name, ...type.aliases]
      .map(words)
      .filter((w) => w.length)
      .some((a) =>
        named.some((b) => a.every((w) => b.includes(w)) || b.every((w) => a.includes(w))),
      );
    if (inside && (shared >= 1 || !least)) return type;
  }
  return null;
}

/** Examples said inside the collection instead of beside it: the same thing is meant. */
export const withExamples = (said: unknown[]): unknown[] =>
  said.map((op) => {
    if (!isRaw(op) || op.op !== 'type.create' || !isRaw(op.type)) return op;
    const { examples, ...type } = op.type;
    const given = op.examples ?? examples;
    return {
      ...op,
      type,
      ...(Array.isArray(given) && given.length
        ? { examples: given.filter(isRaw).slice(0, 3) }
        : {}),
    };
  });

/** What a new collection must say before the person is shown it: all of it at once, in one answer. */
export function topicGap(ops: Raw[], known: Structure, large: boolean): string | null {
  const made = ops.filter((o) => o.op === 'type.create' && isRaw(o.type) && !(isRaw(o.decision) && o.decision.use)); // prettier-ignore
  if (!made.length) return null;
  const wrong: string[] = [];
  /** Said with the rest, never a reason by itself to send a proposal back. */
  const empty: string[] = [];
  for (const op of made) {
    const type = op.type as unknown as { name: string; aliases?: string[]; fields?: Field[] };
    // The same collection completed further down the list counts whole.
    const later = ops.findLast((o) => o.op === 'type.update' && o.type === op.id);
    const fields = ((later?.values as Raw | undefined)?.fields ?? type.fields ?? []) as Field[];
    if (!Array.isArray(fields) || typeof type.name !== 'string') continue;
    const near = op.decision
      ? null
      : resembles(
          { ...type, fields: fields.filter((f) => f?.key && f.label && f.kind) },
          known.types,
        );
    if (near)
      wrong.push(
        `« ${type.name} » looks like the collection « ${near.name} » (${near.id}), already there. Reuse first: to show it in the topic, drop that type.create and make a view of the app with filter:{types:["${near.id}"]}: same entries, nothing copied; if something is missing in it, add it there with type.update or a link. Only if it is truly another thing, keep the type.create with decision:{keepBoth:"why, in the person’s words"}.`,
      );
    const many = fields.filter((f) => f && filledByHand(f));
    if (!large && many.length > SMALL)
      wrong.push(
        `« ${type.name} » asks the person to fill ${many.length} details. Start with the ${SMALL} that matter most: the rest is added later in one sentence. Keep them all, with large:true, only when the person named them or a document holds them.`,
      );
    const filed = ops.some((o) => String(o.op).startsWith('entry.') && o.type === op.id);
    if (!filed && !Array.isArray(op.examples))
      empty.push(
        `« ${type.name} » would be shown empty. Add to its type.create examples:[{<field key>: value}, 2 or 3 rows], made up and plausible, in the person’s language: they see it filled before they say yes, and nothing of them is ever written.`,
      );
  }
  return wrong.length
    ? `Nothing was proposed yet. Send the same list again with this put right:\n- ${[...wrong, ...empty].join('\n- ')}`
    : null;
}

/** A made-up value as its cell reads; what it cannot hold is left empty. */
export function exampleCell(field: Field, value: unknown): string {
  if (value === undefined || value === null || isRaw(value)) return '';
  if (Array.isArray(value)) return value.map((v) => exampleCell(field, v)).filter(Boolean).join(', ').slice(0, 120); // prettier-ignore
  if (field.kind === 'checkbox') return value === true ? '✓' : '';
  if (field.kind === 'money') return `${String(value)} ${field.currency}`.slice(0, 120);
  if (field.kind === 'number') return [String(value), field.unit].filter(Boolean).join(' ').slice(0, 120); // prettier-ignore
  return String(value).slice(0, 120);
}

const PLAN: Record<string, (max: unknown) => string> = {
  plan_apps: (max) =>
    `their free plan holds ${String(max)} topics in a space, and this one is full. Offer the two ways out: put these lists in a topic they have, or remove one they no longer use; with Plus there is no limit (Settings, plan).`,
  plan_spaces: (max) =>
    `their free plan makes ${String(max)} spaces at most. With Plus there is no limit (Settings, plan).`,
  plan_people: (max) =>
    `their free plan holds ${String(max)} people in a space. With Plus there is no limit (Settings, plan).`,
  plan_plus: () => 'this comes with Plus (Settings, plan).',
};

/** A limit of their plan is no mistake to put right: it is said as it is, never tried again (spec 126). */
export function planSays(error: {
  code: string;
  details?: Record<string, unknown> | undefined;
}): string | null {
  const said = PLAN[error.code]?.(error.details?.max);
  return said
    ? `Refused: ${error.code}. Nothing was written, and sending it again changes nothing: ${said} Tell them exactly that, in their language, never « a technical limit ».`
    : null;
}
