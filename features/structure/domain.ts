import { z } from 'zod';

/**
 * The kinds of field (the mockup's `NAT`, plus `link`: a value pointing to another entry, and
 * `checkbox`: yes or no, spec 022).
 */
export const KINDS = [
  'text',
  'date',
  'money',
  'number',
  'choice',
  'checkbox',
  'file',
  'link',
] as const;
export type Kind = (typeof KINDS)[number];

const Key = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/);
const Label = z.string().trim().min(1).max(60);
/** `required` left out: only the title is required. */
const base = { key: Key, label: Label, required: z.boolean().optional() };

export const Field = z.discriminatedUnion('kind', [
  z.object({
    ...base,
    kind: z.literal('text'),
    long: z.boolean().default(false),
    unique: z.boolean().default(false),
  }),
  z.object({
    ...base,
    kind: z.literal('date'),
    deadline: z.boolean().default(false),
    /** The value carries an hour and minute (spec 022). */
    time: z.boolean().default(false),
    /** The value has an end: `start/end`, as an ISO 8601 interval (spec 022). */
    end: z.boolean().default(false),
  }),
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
  z.object({ ...base, kind: z.literal('checkbox') }),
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

/** Whether an entry needs this value: as the field says, else only the title. */
export const isRequired = (field: { key: string; required?: boolean | undefined }) =>
  field.required ?? field.key === TITLE_KEY;

/**
 * What Trame does with a type's entries (the mockup's « Ce que Trame fait avec ce type »). Only the
 * rules that act today exist: the others come with their specs (reminders, file reading, calendar).
 */
export const TypeRules = z.object({
  /** Add up the money fields in tables and the overview. */
  sum: z.boolean().default(false),
  /** Show entries in columns, one per option of the type's stage field. */
  stages: z.boolean().default(false),
});
export type TypeRules = z.infer<typeof TypeRules>;

export const TypeInput = z.object({
  name: Label,
  aliases: z.array(Label).max(20).default([]),
  description: z.string().trim().max(400).default(''),
  appId: z.uuid().nullable().default(null),
  fields: z.array(Field).max(80),
  rules: TypeRules.default({ sum: false, stages: false }),
});
export type TypeInput = z.input<typeof TypeInput>;

/** A type's change: what it leaves out stays as it is (no defaults here, unlike `TypeInput`). */
export const TypePatch = z.object({
  name: Label,
  aliases: z.array(Label).max(20).optional(),
  description: z.string().trim().max(400).optional(),
  appId: z.uuid().nullable().optional(),
  fields: z.array(Field).max(80),
  rules: TypeRules.optional(),
});

/** The field whose options are a type's stages: its first single choice. */
export const stageField = (fields: Field[]) =>
  fields.find((f): f is Extract<Field, { kind: 'choice' }> => f.kind === 'choice' && !f.multiple) ??
  null;

/** A rule that cannot act on these fields, or null: sum needs an amount, stages a choice. */
export function ruleProblem(fields: Field[], rules: TypeRules): 'sum' | 'stages' | null {
  if (rules.sum && !fields.some((f) => f.kind === 'money')) return 'sum';
  if (rules.stages && !stageField(fields)) return 'stages';
  return null;
}

/** The layouts of a saved view (the mockup's `KINDS`). */
export const VIEW_KINDS = [
  'table',
  'kanban',
  'deadline',
  'calendar',
  'gallery',
  'overview',
] as const;
export type ViewKind = (typeof VIEW_KINDS)[number];

/** When a view's dated entries fall, against today. */
export const VIEW_WHEN = ['past', 'today', 'week', 'future'] as const;

/**
 * What a view keeps, read by field kind so it holds across collections: some collections only;
 * entries with a box left unticked; entries dated in a window (any date field counts).
 */
export const ViewFilter = z.object({
  types: z.array(z.uuid()).max(200).optional(),
  open: z.boolean().optional(),
  /** Keeps entries with a value read or deduced that no person confirmed yet (spec 026). */
  unsure: z.boolean().optional(),
  when: z.enum(VIEW_WHEN).optional(),
});
export type ViewFilter = z.infer<typeof ViewFilter>;

/**
 * A view shows an app's collections, one collection on its own (`typeId`), or the whole space
 * (neither). It may keep a filter and be pinned to the home page.
 */
export const ViewInput = z.object({
  appId: z.uuid().nullable().default(null),
  typeId: z.uuid().nullable().default(null),
  name: Label,
  kind: z.enum(VIEW_KINDS),
  filter: ViewFilter.default({}),
  pinned: z.boolean().default(false),
});
export type ViewInput = z.input<typeof ViewInput>;

/** A skill (spec 024): how to do one thing, in Markdown; its description says when to use it. */
export const SkillInput = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(400).default(''),
  body: z.string().max(100_000).default(''),
});
export type SkillInput = z.input<typeof SkillInput>;
/** A skill's change: what it leaves out stays as it is. */
export const SkillPatch = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(400).optional(),
  body: z.string().max(100_000).optional(),
});

/** A view's change: what it leaves out stays as it is (no default fills it in). */
export const ViewPatch = z.object({
  name: Label.optional(),
  kind: z.enum(VIEW_KINDS).optional(),
  filter: ViewFilter.optional(),
  pinned: z.boolean().optional(),
});

/**
 * The layouts an app's types make possible: a table and an overview always; columns when a type
 * tracks stages; by deadline and calendar with a date; a gallery with files.
 */
export function viewKindsFor(types: { fields: Field[]; rules: TypeRules }[]): ViewKind[] {
  const has = (kind: Kind) => types.some((t) => t.fields.some((f) => f.kind === kind));
  return VIEW_KINDS.filter(
    (k) =>
      k === 'table' ||
      k === 'overview' ||
      (k === 'kanban' && types.some((t) => t.rules.stages && stageField(t.fields))) ||
      ((k === 'deadline' || k === 'calendar') && has('date')) ||
      (k === 'gallery' && has('file')),
  );
}

export const AppInput = z.object({
  name: Label,
  description: z.string().trim().max(400).default(''),
  hue: z.number().int().min(0).max(359).default(250),
});
export type AppInput = z.input<typeof AppInput>;

/** An app's change: what it leaves out stays as it is. */
export const AppPatch = z.object({
  name: Label.optional(),
  description: z.string().trim().max(400).optional(),
  hue: z.number().int().min(0).max(359).optional(),
});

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
  checkbox: [],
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
