import { z } from 'zod';

/** The kinds of field (the mockup's `NAT`, plus `link`: a value pointing to another entry). */
export const KINDS = ['text', 'date', 'money', 'number', 'choice', 'file', 'link'] as const;
export type Kind = (typeof KINDS)[number];

const Key = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/);
const Label = z.string().trim().min(1).max(60);
const base = { key: Key, label: Label };

export const Field = z.discriminatedUnion('kind', [
  z.object({
    ...base,
    kind: z.literal('text'),
    long: z.boolean().default(false),
    unique: z.boolean().default(false),
  }),
  z.object({ ...base, kind: z.literal('date'), deadline: z.boolean().default(false) }),
  z.object({
    ...base,
    kind: z.literal('money'),
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .default('EUR'),
  }),
  z.object({ ...base, kind: z.literal('number'), unit: z.string().trim().max(12).optional() }),
  z.object({
    ...base,
    kind: z.literal('choice'),
    options: z.array(z.string().trim().min(1).max(60)).min(1).max(60),
    multiple: z.boolean().default(false),
  }),
  z.object({ ...base, kind: z.literal('file'), multiple: z.boolean().default(true) }),
  z.object({
    ...base,
    kind: z.literal('link'),
    target: z.uuid(),
    multiple: z.boolean().default(false),
  }),
]);
export type Field = z.infer<typeof Field>;
export type FieldInput = z.input<typeof Field>;

/** Every type has this field; it can be renamed, never removed or changed to another kind. */
export const TITLE_KEY = 'title';

export const TypeInput = z.object({
  name: Label,
  aliases: z.array(Label).max(20).default([]),
  description: z.string().trim().max(400).default(''),
  appId: z.uuid().nullable().default(null),
  fields: z.array(Field).max(80),
});
export type TypeInput = z.input<typeof TypeInput>;

export const AppInput = z.object({
  name: Label,
  description: z.string().trim().max(400).default(''),
  hue: z.number().int().min(0).max(359).default(250),
});
export type AppInput = z.input<typeof AppInput>;

export type FieldProblem =
  | { code: 'title_missing' }
  | { code: 'duplicate_key'; key: string }
  | { code: 'duplicate_option'; key: string; option: string }
  | { code: 'link_outside_space'; key: string };

/**
 * Checks fields beyond their shape: one title, unique keys, options without duplicates, links to a
 * type of the same space (`typesInSpace`). Returns the first problem, or null.
 */
export function fieldsProblem(
  fields: Field[],
  typesInSpace: ReadonlySet<string>,
): FieldProblem | null {
  const title = fields.find((f) => f.key === TITLE_KEY);
  if (!title || title.kind !== 'text') return { code: 'title_missing' };
  const seen = new Set<string>();
  for (const field of fields) {
    if (seen.has(field.key)) return { code: 'duplicate_key', key: field.key };
    seen.add(field.key);
    if (field.kind === 'choice') {
      const options = new Set<string>();
      for (const option of field.options) {
        const n = normalize(option);
        if (options.has(n)) return { code: 'duplicate_option', key: field.key, option };
        options.add(n);
      }
    }
    if (field.kind === 'link' && !typesInSpace.has(field.target)) {
      return { code: 'link_outside_space', key: field.key };
    }
  }
  return null;
}

/** Kinds whose values carry over: text and choice, number and money. Others need a new field. */
const COMPATIBLE: Record<Kind, readonly Kind[]> = {
  text: ['choice'],
  choice: ['text'],
  number: ['money'],
  money: ['number'],
  date: [],
  file: [],
  link: [],
};

export function kindChangeAllowed(from: Kind, to: Kind): boolean {
  return from === to || COMPATIBLE[from].includes(to);
}

/** A stable key from a label: lower case, no accents, words joined by `_`. */
export function keyFrom(label: string, taken: ReadonlySet<string> = new Set()): string {
  const stem =
    label
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .replace(/^(\d)/, 'f_$1')
      .slice(0, 36) || 'field';
  let key = stem;
  for (let i = 2; taken.has(key); i++) key = `${stem}_${i}`;
  return key;
}

/** Names compare without accents, case, spaces at the ends or a final plural `s` / `x`. */
export function normalize(name: string): string {
  const n = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return n.length > 3 ? n.replace(/(s|x)$/, '') : n;
}

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[b.length]!;
}

export interface KnownType {
  id: string;
  name: string;
  aliases: string[];
  fields: Pick<Field, 'key' | 'kind' | 'label'>[];
}

export type GuardResult =
  | { verdict: 'free' }
  | { verdict: 'taken'; type: KnownType; name: string }
  | { verdict: 'close'; type: KnownType; reason: 'name' | 'fields'; detail: string };

/** The fields' signature, title aside: what the entries of a type hold. */
function signature(fields: KnownType['fields']): Set<string> {
  return new Set(
    fields.filter((f) => f.key !== TITLE_KEY).map((f) => `${normalize(f.label)}:${f.kind}`),
  );
}

/**
 * The guard of types (schemas, section 14): never two names for the same thing. It compares names
 * and other names, then fields. It never guesses meaning: that is the AI's work, from the names
 * the map gives it. `except` leaves out the type being edited.
 */
export function guardType(
  candidate: { name: string; aliases?: string[]; fields: KnownType['fields'] },
  known: KnownType[],
  except?: string,
): GuardResult {
  const others = known.filter((t) => t.id !== except);
  const asked = [candidate.name, ...(candidate.aliases ?? [])];
  for (const type of others) {
    const names = [type.name, ...type.aliases].map(normalize);
    const hit = asked.find((name) => names.includes(normalize(name)));
    if (hit) return { verdict: 'taken', type, name: hit };
  }
  for (const type of others) {
    for (const name of [type.name, ...type.aliases]) {
      const a = normalize(candidate.name);
      const b = normalize(name);
      const gap = distance(a, b);
      if (Math.min(a.length, b.length) >= 4 && gap <= (Math.min(a.length, b.length) >= 8 ? 2 : 1)) {
        return { verdict: 'close', type, reason: 'name', detail: name };
      }
    }
  }
  const mine = signature(candidate.fields);
  if (mine.size >= 2) {
    for (const type of others) {
      const theirs = signature(type.fields);
      const shared = [...mine].filter((s) => theirs.has(s)).length;
      const union = new Set([...mine, ...theirs]).size;
      if (shared >= 2 && shared / union >= 0.75) {
        return { verdict: 'close', type, reason: 'fields', detail: `${shared}/${union}` };
      }
    }
  }
  return { verdict: 'free' };
}
