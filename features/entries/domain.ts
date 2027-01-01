import { z } from 'zod';
import { expected, fillTemplate, ME, meant } from '@trame/contracts';

/**
 * The shape of a field this domain reads: the structure feature's `Field`, described here so the
 * domain stays pure (it matches it field for field).
 */
type Base = { key: string; label: string; required?: boolean | undefined };
type Bounds = { atLeast?: number | undefined; atMost?: number | undefined };
export type Field = Base &
  (
    | { kind: 'text'; long: boolean; unique: boolean; default?: string | undefined }
    | {
        kind: 'date';
        deadline: boolean;
        time?: boolean;
        end?: boolean;
        default?: 'today' | undefined;
      }
    | { kind: 'checkbox'; default?: boolean | undefined }
    | ({ kind: 'money'; currency: string; default?: string | undefined } & Bounds)
    | ({ kind: 'number'; unit?: string | undefined; default?: number | undefined } & Bounds)
    | { kind: 'choice'; options: string[]; multiple: boolean; default?: string | undefined }
    | { kind: 'file'; multiple: boolean }
    | { kind: 'link'; target: string; multiple: boolean }
    | { kind: 'person'; multiple: boolean; default?: 'me' | undefined }
    /** Computed on each read (spec 029): never written, never stored. */
    | { kind: 'rollup' }
    | { kind: 'formula' }
  );

/** Whether an entry needs this value: as the field says, else only the title. */
export const isRequired = (field: Base) => field.required ?? field.key === 'title';

/** A value as stored: JSON only. A cleared value is removed, never stored as null. */
export type Value =
  | string
  | number
  | boolean
  | string[]
  | { amount: string; currency: string }
  | { file: string; role: string }[];
export type Values = Record<string, Value>;

/**
 * Where a value comes from (schemas, section 3): said, read in a file, or deduced; `confirmed` is a
 * read or deduced value a person checked (spec 026), its source kept.
 */
export const PROVENANCE_HOW = ['said', 'read', 'deduced', 'confirmed'] as const;
/** How a computed value is marked when read (spec 029); never given by a writer. */
export const COMPUTED_HOW = 'computed';
/** Values a person has not checked yet: read in a file or deduced by an assistant. */
export const UNSURE_HOW = ['read', 'deduced'] as const;
export const Provenance = z.object({
  how: z.enum(PROVENANCE_HOW),
  from: z.string().max(80).optional(),
  quote: z.string().max(400).optional(),
});
export type Provenance = z.infer<typeof Provenance>;
export const ProvenanceMap = z.record(z.string(), Provenance);

export type ValueProblem =
  | { code: 'unknown_field'; key: string }
  | { code: 'bad_value'; key: string; kind: string; expected?: string | undefined }
  | { code: 'required'; key: string }
  | { code: 'computed'; key: string }
  | {
      code: 'out_of_bounds';
      key: string;
      atLeast?: number | undefined;
      atMost?: number | undefined;
    };

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MOMENT = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const m = DATE.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return (
    d.getUTCFullYear() === Number(m[1]) &&
    d.getUTCMonth() === Number(m[2]) - 1 &&
    d.getUTCDate() === Number(m[3])
  );
}

/** One end of a date value: a day, or a day with its hour and minute when the field has `time`. */
function moment(raw: string, time: boolean): string | undefined {
  if (!time) return isCalendarDate(raw) ? raw : undefined;
  // A day alone is taken at midnight, so a date written without its hour still fits.
  if (isCalendarDate(raw)) return `${raw}T00:00`;
  const m = MOMENT.exec(raw);
  return m && isCalendarDate(m[1]) ? raw : undefined;
}

/**
 * A date value (spec 022): `2026-12-21`, `2026-12-21T09:30` with `time`, and `start/end` with
 * `end` (an ISO 8601 interval; the end may be left out, never before the start). Strings sort in
 * time order, and their first ten characters are always the day.
 */
export function checkDate(
  field: { time?: boolean | undefined; end?: boolean | undefined },
  raw: unknown,
): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const [first, last, extra] = raw.trim().split('/');
  if (extra !== undefined || (last !== undefined && !field.end)) return undefined;
  const start = moment(first!, field.time ?? false);
  if (!start) return undefined;
  if (last === undefined || last === '') return start;
  const end = moment(last, field.time ?? false);
  return end && end >= start ? `${start}/${end}` : undefined;
}

/** The day a date value starts on (its first ten characters). */
export const dayOf = (value: string) => value.slice(0, 10);

/** An exact amount as a decimal string with at most two decimals: never a float that rounds. */
export function exactAmount(value: unknown): string | null {
  const text =
    typeof value === 'number'
      ? Number.isFinite(value)
        ? String(value)
        : ''
      : typeof value === 'string'
        ? value.trim().replace(',', '.')
        : '';
  const m = /^(-?)(\d{1,12})(?:\.(\d{1,2}))?$/.exec(text);
  if (!m) return null;
  return `${m[1]}${m[2]!.replace(/^0+(?=\d)/, '')}.${(m[3] ?? '').padEnd(2, '0')}`;
}

/** Checks one value against its field; returns the stored form, or undefined when invalid. */
export function checkValue(field: Field, raw: unknown): Value | undefined {
  switch (field.kind) {
    case 'text': {
      if (typeof raw !== 'string') return undefined;
      const text = field.long ? raw.replace(/\r\n/g, '\n').trim() : raw.trim();
      return text.length > 0 && text.length <= (field.long ? 20000 : 500) ? text : undefined;
    }
    case 'date':
      return checkDate(field, raw);
    case 'checkbox':
      return typeof raw === 'boolean' ? raw : undefined;
    case 'money': {
      const source =
        typeof raw === 'object' && raw !== null && 'amount' in raw
          ? (raw as { amount: unknown }).amount
          : raw;
      const currency =
        typeof raw === 'object' && raw !== null && 'currency' in raw
          ? (raw as { currency: unknown }).currency
          : field.currency;
      const amount = exactAmount(source);
      return amount !== null && typeof currency === 'string' && /^[A-Z]{3}$/.test(currency)
        ? { amount, currency }
        : undefined;
    }
    case 'number':
      return typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined;
    case 'choice': {
      const list = field.multiple ? raw : [raw];
      if (!Array.isArray(list) || list.length === 0) return undefined;
      const picked: string[] = [];
      for (const item of list) {
        const option =
          typeof item === 'string' ? field.options.find((o) => o === item.trim()) : undefined;
        if (!option) return undefined;
        if (!picked.includes(option)) picked.push(option);
      }
      return field.multiple ? picked : picked[0]!;
    }
    case 'file': {
      if (!Array.isArray(raw) || raw.length === 0 || (!field.multiple && raw.length > 1))
        return undefined;
      const refs: { file: string; role: string }[] = [];
      for (const item of raw) {
        const ref = typeof item === 'string' ? { file: item, role: '' } : item;
        if (typeof ref !== 'object' || ref === null || !UUID.test(String(ref.file)))
          return undefined;
        const role = typeof ref.role === 'string' ? ref.role.trim().slice(0, 40) : '';
        refs.push({ file: String(ref.file).toLowerCase(), role });
      }
      return refs;
    }
    case 'rollup':
    case 'formula':
      return undefined;
    case 'link':
    case 'person': {
      const list = field.multiple ? raw : [raw];
      if (
        !Array.isArray(list) ||
        list.length === 0 ||
        !list.every((id) => typeof id === 'string' && UUID.test(id))
      )
        return undefined;
      const ids = [...new Set((list as string[]).map((id) => id.toLowerCase()))];
      return field.multiple ? ids : ids[0]!;
    }
  }
}

/**
 * Applies a patch of values to the current ones, field by field: `null` clears a value. Returns the
 * new values or the first problem. A new entry needs every required value; an update may not clear
 * one (an entry made before a field became required stays as it is until someone fills it).
 */
export function mergeValues(
  fields: Field[],
  current: Values,
  patch: Record<string, unknown>,
  creating = false,
): { values: Values } | { problem: ValueProblem } {
  const next: Values = { ...current };
  for (const [key, raw] of Object.entries(patch)) {
    const field = fields.find((f) => f.key === key);
    if (!field) return { problem: { code: 'unknown_field', key } };
    if (field.kind === 'rollup' || field.kind === 'formula')
      return { problem: { code: 'computed', key } };
    if (raw === null) {
      delete next[key];
      continue;
    }
    // As it is stored, else what it can only mean (spec 098).
    const value = checkValue(field, raw) ?? checkValue(field, meant(field, raw));
    if (value === undefined)
      return { problem: { code: 'bad_value', key, kind: field.kind, expected: expected(field) } };
    if (field.kind === 'number' || field.kind === 'money') {
      const n = Number(typeof value === 'object' ? (value as { amount: string }).amount : value);
      const { atLeast, atMost } = field;
      if (n < (atLeast ?? -Infinity) || n > (atMost ?? Infinity))
        return { problem: { code: 'out_of_bounds', key, atLeast, atMost } };
    }
    next[key] = value;
  }
  // Values of fields removed from the type since stay readable but are not required.
  for (const field of fields.filter(isRequired))
    if (next[field.key] === undefined && (creating || field.key in patch))
      return { problem: { code: 'required', key: field.key } };
  return { values: next };
}

/**
 * The values a new entry starts with (spec 035): the default of each field that was given nothing.
 * A field given `null` was left empty on purpose, and stays so.
 */
export function withDefaults(
  fields: Field[],
  given: Record<string, unknown>,
  today: string,
): Record<string, unknown> {
  const out = { ...given };
  for (const field of fields) {
    if (!('default' in field) || field.default === undefined || field.key in given) continue;
    out[field.key] =
      field.kind === 'date'
        ? today
        : 'multiple' in field && field.multiple
          ? [field.default]
          : field.default;
  }
  return out;
}

/** The people an entry's person fields name, to check they are members. */
export function personTargets(
  fields: Field[],
  values: Record<string, unknown>,
): { key: string; ids: string[] }[] {
  return fields.flatMap((f) => {
    const v = f.kind === 'person' ? values[f.key] : undefined;
    return v == null ? [] : [{ key: f.key, ids: (Array.isArray(v) ? v : [v]).map(String) }];
  });
}

/** `me` and a member's e-mail, in a person field, become the member (spec 037). */
export function namePeople(
  fields: Field[],
  values: Record<string, unknown>,
  people: { id: string; email: string }[],
  me: string,
): Record<string, unknown> {
  const one = (raw: unknown) => {
    if (typeof raw !== 'string') return raw;
    const said = raw.trim().toLowerCase();
    return said === ME ? me : (people.find((p) => p.email.toLowerCase() === said)?.id ?? raw);
  };
  const out = { ...values };
  for (const f of fields)
    if (f.kind === 'person' && out[f.key] != null)
      out[f.key] = Array.isArray(out[f.key]) ? (out[f.key] as unknown[]).map(one) : one(out[f.key]);
  return out;
}

/**
 * What a template may not hold (spec 037): a field that is gone or that nobody writes, or a value
 * its field refuses. Files are given when the entry is made, never by a template. Returns the key.
 */
export function templateProblem(
  fields: Field[],
  values: Record<string, unknown>,
): { key: string } | null {
  const day = { today: '2026-01-01', locale: 'en' };
  const someone = '00000000-0000-4000-8000-000000000000';
  for (const [key, raw] of Object.entries(values)) {
    const field = fields.find((f) => f.key === key);
    if (!field || field.kind === 'file') return { key };
    const filled = fillTemplate(fields, { [key]: raw }, day);
    // Who is a member is known when it is used: here, a person only has to look like one.
    const said =
      field.kind === 'person'
        ? JSON.parse(
            JSON.stringify(filled, (_, v: unknown) =>
              typeof v === 'string' && (v === ME || v.includes('@')) ? someone : v,
            ),
          )
        : filled;
    if (raw === null || 'problem' in mergeValues([{ ...field, required: false }], {}, said))
      return { key };
  }
  return null;
}

/** The templates once the fields changed: what a field no longer takes is forgotten. */
export const prunedTemplates = <T extends { values: Record<string, unknown> }>(
  fields: Field[],
  templates: T[],
): T[] =>
  templates.map((t) => ({
    ...t,
    values: Object.fromEntries(
      Object.entries(t.values).filter(([k, v]) => !templateProblem(fields, { [k]: v })),
    ),
  }));

/** The keys of link values, by field, to check their targets in the space. */
export function linkTargets(
  fields: Field[],
  values: Values,
): { key: string; target: string; ids: string[] }[] {
  return fields.flatMap((f) => {
    if (f.kind !== 'link' || values[f.key] === undefined) return [];
    const v = values[f.key]!;
    return [
      { key: f.key, target: f.target, ids: Array.isArray(v) ? (v as string[]) : [v as string] },
    ];
  });
}

/** The files an entry's file fields reference. */
export function fileTargets(fields: Field[], values: Values): string[] {
  return fields.flatMap((f) =>
    f.kind === 'file' && Array.isArray(values[f.key])
      ? (values[f.key] as { file: string }[]).map((r) => r.file)
      : [],
  );
}

/** Normalized text for the « unique » check: case and spaces at the ends ignored. */
export const uniqueKey = (text: string) => text.trim().toLowerCase();

export type ChangeState = 'proposed' | 'applied' | 'refused' | 'undone';

/** The content of an entry an undo compares and restores. */
export interface EntryState {
  values: Values;
  provenance: Record<string, Provenance>;
}

/**
 * What applying an operation did, kept to undo it exactly. An undo compares content, not a version
 * number, so undoing a later Change first lets an earlier one be undone too.
 */
export type Effect =
  | { kind: 'entry.created'; id: string; after: EntryState }
  | { kind: 'entry.updated'; id: string; before: EntryState; after: EntryState }
  | { kind: 'entry.deleted'; id: string; before: EntryState }
  /** The entry left collection `from` for `to`, with new values: same id, undoable. */
  | {
      kind: 'entry.moved';
      id: string;
      from: string;
      to: string;
      before: EntryState;
      after: EntryState;
    }
  | { kind: 'app.created'; id: string }
  | { kind: 'app.updated'; id: string; before: unknown; after: unknown }
  | { kind: 'app.deleted'; id: string; before: unknown }
  | { kind: 'type.created'; id: string }
  | { kind: 'type.aliased'; id: string; before: unknown; after: unknown }
  | { kind: 'type.updated'; id: string; before: unknown; after: unknown }
  | { kind: 'view.created'; id: string }
  | { kind: 'view.updated'; id: string; before: unknown; after: unknown }
  | { kind: 'view.deleted'; id: string; before: unknown }
  | { kind: 'skill.created'; id: string }
  | { kind: 'skill.updated'; id: string; before: unknown; after: unknown }
  | { kind: 'skill.deleted'; id: string; before: unknown }
  | { kind: 'routine.created'; id: string; after: unknown }
  | { kind: 'routine.updated'; id: string; before: unknown; after: unknown }
  | { kind: 'routine.deleted'; id: string; before: unknown }
  | { kind: 'access.created'; id: string; after: unknown }
  | { kind: 'access.updated'; id: string; before: unknown; after: unknown }
  | { kind: 'file.added'; id: string }
  | { kind: 'file.versioned'; id: string; before: unknown; after: unknown }
  | { kind: 'file.forgotten'; id: string };

/**
 * The provenance once a person confirms `keys` (spec 026): read or deduced values become confirmed,
 * their source and quote kept; other keys are left as they are. Null when nothing would change.
 */
export function confirmProvenance(
  current: Record<string, Provenance>,
  values: Record<string, unknown>,
  keys: string[],
): Record<string, Provenance> | null {
  const next = { ...current };
  let changed = false;
  for (const key of keys) {
    const how = current[key]?.how;
    if (values[key] === undefined || !how || !(UNSURE_HOW as readonly string[]).includes(how))
      continue;
    next[key] = { ...current[key]!, how: 'confirmed' };
    changed = true;
  }
  return changed ? next : null;
}

/** Provenance of a patch: given per key, `said` for the others; cleared values lose theirs. */
export function mergeProvenance(
  current: Record<string, Provenance>,
  patch: Record<string, unknown>,
  given: Record<string, Provenance>,
): Record<string, Provenance> {
  const next = { ...current };
  for (const [key, raw] of Object.entries(patch)) {
    if (raw === null) delete next[key];
    else next[key] = given[key] ?? { how: 'said' };
  }
  return next;
}

/**
 * Folds text for search, as `trame_fold` does in the database: lower case, no accents, œ/æ/ß
 * spelled out, plain apostrophes. « Légumes » and « legumes » fold the same.
 */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/ø/g, 'o')
    .replace(/[’‘]/g, "'")
    .replace(/\u202f/g, ' ')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

/** The words of a search: each one must be found. At most 8, empty when nothing is asked. */
export function searchWords(query: string): string[] {
  return [
    ...new Set(
      fold(query)
        .split(/\s+/)
        .map((w) => w.slice(0, 100))
        .filter(Boolean),
    ),
  ].slice(0, 8);
}

/** Whose Changes the history shows (spec 011). */
export const CHANGE_SOURCES = ['me', 'members', 'ai', 'routines'] as const;
export type ChangeSource = (typeof CHANGE_SOURCES)[number];
