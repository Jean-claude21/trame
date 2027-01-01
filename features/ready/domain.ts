import { z } from 'zod';

const Said = z.object({
  name: z.string().min(1).max(80),
  line: z.string().min(1).max(200),
  /** Sentences to begin with, whose parts in brackets are the person's to fill. */
  starts: z.array(z.string().min(1).max(300)).min(1).max(5),
  ops: z.array(z.looseObject({ op: z.string() })).min(1),
});
export const Ready = z.object({ order: z.number(), fr: Said, en: Said });
export type Ready = z.infer<typeof Ready>;

export interface OfferedApp {
  id: string;
  name: string;
  line: string;
  starts: string[];
  /** What it makes, by its own names. */
  makes: { kind: 'type' | 'view' | 'skill' | 'routine'; name: string }[];
}

const KINDS = ['type', 'view', 'skill', 'routine'] as const;
/** What a person reads of a ready app before adding it. */
export function offered(id: string, app: Ready, locale: 'fr' | 'en'): OfferedApp {
  const { name, line, starts, ops } = app[locale];
  return { id, name, line, starts, makes: madeBy(ops) };
}

export const madeBy = (ops: Ready['fr']['ops']): OfferedApp['makes'] =>
  ops.flatMap((op) => {
    const kind = KINDS.find((k) => op.op === `${k}.create`);
    const made = kind && (op[kind] as { name?: string; what?: { name?: string; text?: string } });
    return made ? [{ kind, name: made.name ?? made.what?.name ?? made.what?.text ?? '' }] : [];
  });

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
