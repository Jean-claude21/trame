import { z } from 'zod';

const ask = { key: z.string().regex(/^[a-z]+$/), label: z.string().max(120), hint: z.string().max(300).optional() }; // prettier-ignore
/** What a ready app asks before it is added, already answered (spec 138): its `"#key"` take the answer. */
export const Ask = z.discriminatedUnion('kind', [
  z.object({
    ...ask,
    kind: z.literal('amount'),
    value: z.number().positive(),
    currency: z.string(),
  }),
  z.object({ ...ask, kind: z.literal('options'), value: z.array(z.string().min(1)).min(2) }),
  /** Names the person gives, or none: « alone ». */
  z.object({ ...ask, kind: z.literal('names'), value: z.array(z.string()).max(0).default([]) }),
  /** Places of another tool that fill one of its lists, once it is made. */
  z.object({
    ...ask,
    kind: z.literal('source'),
    tool: z.string(),
    /** Which half of each place. */
    part: z.string().optional(),
    type: z.string(),
    /** Which field of the list takes each detail, whatever the language of the account. */
    fields: z.record(z.string(), z.string()).optional(),
  }),
]);
export type Ask = z.infer<typeof Ask>;

const Said = z.object({
  name: z.string().min(1).max(80),
  line: z.string().min(1).max(200),
  /** Sentences to begin with, whose parts in brackets are the person's to fill. */
  starts: z.array(z.string().min(1).max(300)).min(1).max(5),
  asks: z.array(Ask).max(6).default([]),
  ops: z.array(z.looseObject({ op: z.string() })).min(1),
});
export const Ready = z.object({ order: z.number(), fr: Said, en: Said });
export type Ready = z.infer<typeof Ready>;

export interface OfferedApp {
  id: string;
  name: string;
  line: string;
  starts: string[];
  /** Its questions; a source says which of the lists made it fills, by rank. */
  asks: (
    | Exclude<Ask, { kind: 'source' }>
    | (Omit<Extract<Ask, { kind: 'source' }>, 'type'> & { type: number })
  )[];
  /** What it makes, by its own names. */
  makes: { kind: 'type' | 'view' | 'skill' | 'routine'; name: string }[];
}

const KINDS = ['type', 'view', 'skill', 'routine'] as const;
/** What a person reads of a ready app before adding it. */
export function offered(id: string, app: Ready, locale: 'fr' | 'en'): OfferedApp {
  const { name, line, starts, ops, asks } = app[locale];
  const types = ops.filter((op) => op.op === 'type.create').map((op) => op.id);
  return {
    id,
    name,
    line,
    starts,
    asks: asks.map((a) => (a.kind === 'source' ? { ...a, type: types.indexOf(a.type) } : a)),
    makes: madeBy(ops),
  };
}

export const madeBy = (ops: Ready['fr']['ops']): OfferedApp['makes'] =>
  ops.flatMap((op) => {
    const kind = KINDS.find((k) => op.op === `${k}.create`);
    const made = kind && (op[kind] as { name?: string; what?: { name?: string; text?: string } });
    return made ? [{ kind, name: made.name ?? made.what?.name ?? made.what?.text ?? '' }] : [];
  });

const Answers = z.record(
  z.string(),
  z.union([
    z.object({ value: z.number().positive().max(1e9), currency: z.string().regex(/^[A-Z]{3}$/) }),
    z.array(z.string()).max(60),
  ]),
);
/** The operations with each answer in its place; what was not answered keeps what was proposed. */
export function withAnswers(app: Ready['fr'], input: unknown): Ready['fr']['ops'] | null {
  const parsed = Answers.safeParse(input ?? {});
  if (!parsed.success) return null;
  const said = new Map<string, unknown>();
  for (const a of app.asks) {
    const answer = parsed.data[a.key];
    if (a.kind === 'amount') {
      if (Array.isArray(answer)) return null;
      said.set(a.key, answer?.value ?? a.value).set(`${a.key}.currency`, answer?.currency ?? a.currency); // prettier-ignore
    } else if (a.kind === 'options') {
      if (answer && !Array.isArray(answer)) return null;
      // Only what was proposed, in its order: the rest is added in the list itself.
      const kept = answer ? a.value.filter((o) => answer.includes(o)) : a.value;
      if (kept.length < 2) return null;
      said.set(a.key, kept);
    } else if (a.kind === 'names') {
      if (answer && !Array.isArray(answer)) return null;
      const names = (answer ?? []).map((n) => n.replace(/\s+/g, ' ').trim());
      if (names.length > 8 || names.some((n) => !n || n.length > 60)) return null;
      said.set(a.key, [...new Map(names.map((n) => [n.toLowerCase(), n])).values()]);
    }
  }
  const written = JSON.stringify(app.ops).replace(/"#([a-z.]+)"/g, (as, key: string) =>
    said.has(key) ? JSON.stringify(said.get(key)) : as,
  );
  return JSON.parse(written) as Ready['fr']['ops'];
}

/** The operations with a real id for each `"$word"` they name: the same word, the same id. */
export function withIds(ops: Ready['fr']['ops'], newId: () => string): Record<string, unknown>[] {
  const ids = new Map<string, string>();
  const written = JSON.stringify(ops).replace(/"\$([a-z]+)"/g, (_, word: string) => {
    if (!ids.has(word)) ids.set(word, newId());
    return `"${ids.get(word)}"`;
  });
  return JSON.parse(written) as Record<string, unknown>[];
}

/** An app or a collection whose name is held takes a number, wherever the skill quotes it too. */
export function withFreeNames(
  ops: Record<string, unknown>[],
  taken: (kind: 'app' | 'type', name: string) => boolean,
): Record<string, unknown>[] {
  let written = JSON.stringify(ops);
  const named = ops.map((op) => {
    const kind = op.op === 'app.create' ? 'app' : op.op === 'type.create' ? 'type' : null;
    if (!kind) return null;
    const { name } = op[kind] as { name: string };
    let free = name;
    for (let n = 2; taken(kind, free); n++) free = `${name} ${n}`;
    if (kind === 'type')
      written = written
        .replaceAll(`« ${name} »`, `« ${free} »`)
        .replaceAll(`“${name}”`, `“${free}”`);
    return { kind, name: free };
  });
  return (JSON.parse(written) as Record<string, unknown>[]).map((op, i) => {
    const as = named[i];
    return as ? { ...op, [as.kind]: { ...(op[as.kind] as object), name: as.name } } : op;
  });
}
