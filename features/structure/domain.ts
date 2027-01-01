import { z } from 'zod';
import {
  DATE_STEPS,
  rollupWhereProblem,
  TableSettings,
  TOPIC_ICONS,
  VIEW_KINDS,
  ViewLayout,
  Where,
} from '@trame/contracts';
import { formulasProblem, ROLLUP_OPS, type FormulaProblem } from './domain-formula.ts';

/**
 * The kinds of field (the mockup's `NAT`, plus `link`: a value pointing to another entry,
 * `checkbox`: yes or no, spec 022, and `person`: a member of the space, spec 037).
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
  'person',
  'rollup',
  'formula',
] as const;
export type Kind = (typeof KINDS)[number];

const Key = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/);
const Label = z.string().trim().min(1).max(60);
/** `required` left out: only the title is required. */
const base = { key: Key, label: Label, required: z.boolean().optional() };

/** Colours a choice option can show (spec 029); the console maps them to its palette. */
export const OPTION_COLORS = ['gray', 'blue', 'green', 'orange', 'red', 'violet'] as const;

/**
 * How a number, an amount or a date shows (spec 029): display only, the stored value never
 * changes. Rollups and formulas take the settings of the kind of their result.
 */
const shown = {
  /** Number or amount: digits after the decimal point. */
  decimals: z.number().int().min(0).max(4).optional(),
  /** Number: plain, as a percentage (25 → 25 %), or as a bar up to `max`. */
  style: z.enum(['plain', 'percent', 'bar']).optional(),
  max: z.number().positive().max(1e12).optional(),
  /** Amount: a sign and a colour for negative and positive amounts. */
  signed: z.boolean().optional(),
  /** Date: short, long or relative (« in 3 days »). */
  display: z.enum(['short', 'long', 'relative']).optional(),
  unit: z.string().trim().max(12).optional(),
};

/** What a number or an amount may be (spec 035), limits included. */
const bounds = {
  atLeast: z.number().optional(),
  atMost: z.number().optional(),
};

const Toward = z.object({ field: z.string().min(1).max(60), down: z.boolean().optional() });

/**
 * Each kind with its settings. `default` (spec 035) is the value a new entry starts with when none
 * is given.
 */
export const Field = z.discriminatedUnion('kind', [
  z.object({
    ...base,
    kind: z.literal('text'),
    long: z.boolean().default(false),
    unique: z.boolean().default(false),
    /** Short text: shown as plain text, or as an e-mail, phone, web address or place to open. */
    format: z.enum(['plain', 'email', 'phone', 'url', 'place']).optional(),
    default: z.string().trim().min(1).max(500).optional(),
  }),
  z.object({
    ...base,
    kind: z.literal('date'),
    deadline: z.boolean().default(false),
    /** The value carries an hour and minute (spec 022). */
    time: z.boolean().default(false),
    /** The value has an end: `start/end`, as an ISO 8601 interval (spec 022). */
    end: z.boolean().default(false),
    display: shown.display,
    /** The day the entry is made. */
    default: z.literal('today').optional(),
  }),
  z.object({
    ...base,
    kind: z.literal('money'),
    /** The figure of the same entry this one must reach (spec 106); `down`: by going under it. */
    toward: Toward.optional(),
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .default('EUR'),
    decimals: shown.decimals,
    signed: shown.signed,
    default: z
      .string()
      .regex(/^-?\d{1,12}(\.\d{1,2})?$/)
      .optional(),
    ...bounds,
  }),
  z.object({
    ...base,
    kind: z.literal('number'),
    /** The figure of the same entry this one must reach (spec 106); `down`: by going under it. */
    toward: Toward.optional(),
    unit: shown.unit,
    decimals: shown.decimals,
    style: shown.style,
    max: shown.max,
    default: z.number().optional(),
    ...bounds,
  }),
  z.object({
    ...base,
    kind: z.literal('choice'),
    options: z.array(z.string().trim().min(1).max(60)).min(1).max(60),
    multiple: z.boolean().default(false),
    /** A colour per option, by its text. */
    colors: z.record(z.string(), z.enum(OPTION_COLORS)).optional(),
    /** One of the options. */
    default: z.string().trim().min(1).max(60).optional(),
    /** The option that means done, or null when none does (spec 043). Left out, Trame guesses. */
    done: z.string().trim().min(1).max(60).nullable().optional(),
  }),
  z.object({ ...base, kind: z.literal('checkbox'), default: z.boolean().optional() }),
  z.object({ ...base, kind: z.literal('file'), multiple: z.boolean().default(true) }),
  z.object({
    ...base,
    kind: z.literal('link'),
    target: z.uuid(),
    multiple: z.boolean().default(false),
  }),
  /** Members of the space (spec 037); `me` is whoever makes the entry. */
  z.object({
    ...base,
    kind: z.literal('person'),
    multiple: z.boolean().default(false),
    default: z.literal('me').optional(),
  }),
  /**
   * A value computed over linked entries (spec 029): those this entry's link `from.link` points
   * to, or, with `from.type`, those of that collection whose link `from.link` points here.
   */
  z.object({
    ...base,
    kind: z.literal('rollup'),
    /** The figure of the same entry this one must reach (spec 106); `down`: by going under it. */
    toward: Toward.optional(),
    from: z.object({
      link: Key,
      type: z.uuid().optional(),
      /**
       * Entries that point to the same thing as this one instead of to this one (spec 070): the key
       * of this entry's own link.
       */
      via: Key.optional(),
      /** And only those of the same period: their date, this entry's date, and the span. */
      during: z.object({ field: Key, by: Key, span: z.enum(DATE_STEPS) }).optional(),
    }),
    op: z.enum(ROLLUP_OPS),
    /** The field of the linked entries it reads; none to count them. */
    of: Key.optional(),
    /** Reads only the linked entries that meet these conditions (spec 041). */
    where: Where.optional(),
    /** What one unit of another currency is worth in the total's own (spec 070): { USD: 0.92 }. */
    rates: z.record(z.string().regex(/^[A-Z]{3}$/), z.number().positive()).optional(),
    ...shown,
  }),
  /** A value computed from the entry's own fields (spec 029), in Trame's small formula language. */
  z.object({
    ...base,
    kind: z.literal('formula'),
    expr: z.string().trim().min(1).max(400),
    ...shown,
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
 * A template (spec 037): the values an entry may start from. A date may be `today` or `today+5`; a
 * text may hold `{date}`, `{month}` or `{year}`; a person may be `me`. They are worked out the day
 * it is used.
 */
export const Template = z.object({
  key: Key,
  name: Label,
  values: z.record(Key, z.unknown()),
});
export type Template = z.infer<typeof Template>;
const Templates = z
  .array(Template)
  .max(30)
  .refine((list) => new Set(list.map((t) => t.key)).size === list.length, 'duplicate key');

export const TypeInput = z.object({
  name: Label,
  aliases: z.array(Label).max(20).default([]),
  description: z.string().trim().max(400).default(''),
  appId: z.uuid().nullable().default(null),
  fields: z.array(Field).max(80),
  templates: Templates.default([]),
});
export type TypeInput = z.input<typeof TypeInput>;

/**
 * A type's change: what it leaves out stays as it is (no defaults here, unlike `TypeInput`). A
 * `fields` list, when sent, replaces the whole list (spec 030).
 */
export const TypePatch = z.object({
  name: Label.optional(),
  aliases: z.array(Label).max(20).optional(),
  description: z.string().trim().max(400).optional(),
  appId: z.uuid().nullable().optional(),
  fields: z.array(Field).max(80).optional(),
  /** The whole list, when sent (spec 037). */
  templates: Templates.optional(),
});

export { VIEW_KINDS, viewKindsFor, type ViewKind, type ViewLayout } from '@trame/contracts';

/** How a calendar view opens (spec 034); without one, each person's last choice. */
export const CALENDAR_MODES = ['day', 'week', 'month', 'list'] as const;
export type CalendarMode = (typeof CALENDAR_MODES)[number];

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
 * How a view reads each of its collections (spec 033), by collection: conditions, order, groups,
 * summaries, columns, stages. The conditions hold in every layout; the rest is for tables, the stage
 * for columns and the overview.
 */
export const ViewTables = z.record(z.uuid(), TableSettings);
export type ViewTables = z.infer<typeof ViewTables>;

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
  tables: ViewTables.default({}),
  mode: z.enum(CALENDAR_MODES).nullable().default(null),
  /** What its layout needs besides: a chart, the blocks of a dashboard (spec 042). */
  layout: ViewLayout.default({}),
  pinned: z.boolean().default(false),
});
export type ViewInput = z.input<typeof ViewInput>;

/** A skill (spec 024): how to do one thing, in Markdown; its description says when to use it. */
export const SkillInput = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(400).default(''),
  body: z.string().max(100_000).default(''),
  /** A word of the person's own to find it under (spec 080); empty: none. */
  category: z.string().trim().max(40).default(''),
});
export type SkillInput = z.input<typeof SkillInput>;
/** A skill's change: what it leaves out stays as it is. */
export const SkillPatch = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(400).optional(),
  body: z.string().max(100_000).optional(),
  category: z.string().trim().max(40).optional(),
});

/** A view's change: what it leaves out stays as it is (no default fills it in). */
export const ViewPatch = z.object({
  name: Label.optional(),
  kind: z.enum(VIEW_KINDS).optional(),
  filter: ViewFilter.optional(),
  /** Collections named here take these settings; the others keep theirs. */
  tables: ViewTables.optional(),
  mode: z.enum(CALENDAR_MODES).nullable().optional(),
  layout: ViewLayout.optional(),
  pinned: z.boolean().optional(),
});

export const AppInput = z.object({
  name: Label,
  description: z.string().trim().max(400).default(''),
  /** Left out, the next colour of the space's topics. */
  hue: z.number().int().min(0).max(359).optional(),
  /** Its picture; none: its first letter. */
  icon: z.enum(TOPIC_ICONS).nullable().default(null),
});
export type AppInput = z.input<typeof AppInput>;

/** An app's change: what it leaves out stays as it is. */
export const AppPatch = z.object({
  name: Label.optional(),
  description: z.string().trim().max(400).optional(),
  hue: z.number().int().min(0).max(359).optional(),
  icon: z.enum(TOPIC_ICONS).nullable().optional(),
});

export type FieldProblem =
  | { code: 'title_missing' }
  | { code: 'duplicate_key'; key: string }
  | { code: 'duplicate_option'; key: string; option: string }
  | { code: 'link_outside_space'; key: string }
  | {
      code: 'rollup_link' | 'rollup_of' | 'rollup_where' | 'default' | 'done' | 'bounds';
      key: string;
    }
  | (FormulaProblem & { key: string });

/**
 * Checks fields beyond their shape: one title, unique keys, options without duplicates, links to a
 * type of the same space (`typesInSpace`). Returns the first problem, or null.
 */
export function fieldsProblem(
  fields: Field[],
  typesInSpace: ReadonlySet<string>,
  /** The fields of each type of the space, to check rollups; `self` is this type's id, if any. */
  others: ReadonlyMap<string, Field[]> = new Map(),
  self?: string,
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
    if (field.kind === 'number' || field.kind === 'money') {
      const { atLeast = -Infinity, atMost = Infinity } = field;
      if (atLeast > atMost) return { code: 'bounds', key: field.key };
      const start = field.default === undefined ? undefined : Number(field.default);
      if (start !== undefined && (start < atLeast || start > atMost))
        return { code: 'default', key: field.key };
    }
    if (field.kind === 'choice' && field.default && !field.options.includes(field.default))
      return { code: 'default', key: field.key };
    if (field.kind === 'choice' && field.done && !field.options.includes(field.done))
      return { code: 'done', key: field.key };
    if (field.kind === 'link' && !typesInSpace.has(field.target)) {
      return { code: 'link_outside_space', key: field.key };
    }
    if (field.kind === 'rollup') {
      const problem = rollupProblem(field, fields, others, self);
      if (problem) return { code: problem, key: field.key };
    }
  }
  const formula = formulasProblem(fields);
  if (formula) return formula;
  return null;
}

/**
 * The fields of a collection as a copy of it holds them (spec 037): links to itself point to the
 * copy. What reads other collections back through a link of theirs has nothing to read there, and
 * is left out, with whatever was computed from it.
 */
export function copiedFields(
  fields: Field[],
  from: string,
  to: string,
  typesInSpace: ReadonlySet<string>,
  others: ReadonlyMap<string, Field[]>,
): Field[] {
  let out = fields.map((f): Field => {
    if (f.kind === 'link' && f.target === from) return { ...f, target: to };
    if (f.kind === 'rollup' && f.from.type === from) return { ...f, from: { ...f.from, type: to } };
    return f;
  });
  const ids = new Set([...typesInSpace, to]);
  for (;;) {
    const problem = fieldsProblem(out, ids, others, to);
    if (!problem || !('key' in problem)) return out;
    const left = out.filter((f) => f.key !== problem.key);
    if (left.length === out.length || problem.key === TITLE_KEY) return out;
    out = left;
  }
}

/** Kinds a rollup can read: amounts and numbers; dates for the minimum and the maximum. */
function rollupProblem(
  field: Extract<Field, { kind: 'rollup' }>,
  fields: Field[],
  others: ReadonlyMap<string, Field[]>,
  self: string | undefined,
): 'rollup_link' | 'rollup_of' | 'rollup_where' | null {
  let source: Field[] | undefined;
  if (field.from.type) {
    // Entries of another collection pointing here through their link.
    source = field.from.type === self ? fields : others.get(field.from.type);
    const link = source?.find((f) => f.key === field.from.link);
    if (!link || link.kind !== 'link') return 'rollup_link';
    const { via, during } = field.from;
    if (via) {
      const own = fields.find((f) => f.key === via);
      if (own?.kind !== 'link' || own.target !== link.target) return 'rollup_link';
    } else if (!self || link.target !== self) return 'rollup_link';
    if (during) {
      const theirs = source?.find((f) => f.key === during.field);
      const ours = fields.find((f) => f.key === during.by);
      if (theirs?.kind !== 'date' || ours?.kind !== 'date') return 'rollup_link';
    }
  } else {
    if (field.from.via || field.from.during) return 'rollup_link';
    const link = fields.find((f) => f.key === field.from.link);
    if (!link || link.kind !== 'link') return 'rollup_link';
    source = link.target === self ? fields : others.get(link.target);
  }
  if (field.op === 'share' && !field.where?.rules.length) return 'rollup_where';
  if (field.where && rollupWhereProblem(source ?? [], field.where)) return 'rollup_where';
  if (field.op === 'count' || field.op === 'share') return null;
  const of = source?.find((f) => f.key === field.of);
  if (!of) return 'rollup_of';
  if (of.kind === 'money' || of.kind === 'number') return null;
  if (of.kind === 'date' && (field.op === 'min' || field.op === 'max')) return null;
  return 'rollup_of';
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
  person: [],
  rollup: [],
  formula: [],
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
