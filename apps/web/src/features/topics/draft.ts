import { type Where, type DateStep, isComplete } from '@trame/contracts';
import {
  type Kind,
  type RollupOp,
  type Shown,
  type OptionColor,
  type Field,
  isComputed,
  isRequired,
} from '@/shared/data/shapes.ts';
import * as m from '@/paraglide/messages.js';

/**
 * A field being written, before it exists: the same draft and the same settings in « Nouvelle app
 * ou collection » and in the structure editor (spec 022), so every kind is offered in both.
 */
export interface FieldDraft {
  label: string;
  kind: Kind;
  /** Choice: options, separated by commas. */
  options: string;
  /** Date: a deadline, with its hour, with an end. */
  deadline: boolean;
  time: boolean;
  end: boolean;
  /** Text: a long text, read as Markdown. */
  long: boolean;
  /** Link: the collection it points to. */
  target: string;
  /** Rollup (spec 029): where its entries come from, fwd:LINK (forward) or inv:TYPE:LINK (inverse). */
  source: string;
  op: RollupOp;
  /** The linked entries a rollup keeps (spec 041). */
  where: Where | undefined;
  of: string;
  /** Only the entries of the same period as this one (spec 070): the span, their date, this one's. */
  span: DateStep | '';
  spanField: string;
  spanBy: string;
  /** What other currencies are worth in the total's: « USD 0.92, XOF 0.00152 ». */
  rates: string;
  /** Formula (spec 029). */
  expr: string;
  /** Display settings (spec 029); an empty text means « as Trame chooses ». */
  format: 'plain' | 'email' | 'phone' | 'url' | 'place';
  decimals: string;
  style: NonNullable<Shown['style']>;
  max: string;
  signed: boolean;
  display: NonNullable<Shown['display']>;
  unit: string;
  colors: Record<string, OptionColor>;
  /** Choice: the option that means done, « - » for none, nothing while Trame guesses. */
  done: string;
  /** What an entry may hold (spec 035); an empty text means « nothing said ». */
  required: boolean;
  unique: boolean;
  multiple: boolean;
  currency: string;
  start: string;
  atLeast: string;
  atMost: string;
}

export const EMPTY_DRAFT: FieldDraft = {
  label: '',
  kind: 'text',
  options: '',
  deadline: false,
  time: false,
  end: false,
  long: false,
  target: '',
  source: '',
  op: 'sum',
  of: '',
  where: undefined,
  span: '',
  spanField: '',
  spanBy: '',
  rates: '',
  expr: '',
  format: 'plain',
  decimals: '',
  style: 'plain',
  max: '',
  signed: false,
  display: 'short',
  unit: '',
  colors: {},
  done: '',
  required: false,
  unique: false,
  multiple: false,
  currency: 'EUR',
  start: '',
  atLeast: '',
  atMost: '',
};

export const optionsOf = (draft: FieldDraft) => [
  ...new Set(
    draft.options
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
  ),
];

/** A number as typed, with either decimal mark; null when it is not one. */
const typed = (text: string) => {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() && Number.isFinite(n) ? n : null;
};
export const isAmount = (kind: Kind) => kind === 'number' || kind === 'money';
/** What the rules of a draft say that cannot hold, in words; null when all is well. */
export function rulesProblem(draft: FieldDraft): string | null {
  if (draft.kind === 'money' && !/^[A-Z]{3}$/.test(draft.currency)) return m.rule_bad_currency();
  if (!isAmount(draft.kind)) return null;
  if ([draft.start, draft.atLeast, draft.atMost].some((t) => t.trim() && typed(t) === null))
    return m.rule_bad_number();
  const least = typed(draft.atLeast) ?? -Infinity;
  const most = typed(draft.atMost) ?? Infinity;
  const start = typed(draft.start);
  if (least > most) return m.error_field_bounds();
  return start !== null && (start < least || start > most) ? m.error_field_default() : null;
}

/** The operations that count entries, without reading a field of theirs. */
export const alone = (op: RollupOp) => op === 'count' || op === 'share';
const conditionsOf = (where: Where | undefined) =>
  (where?.rules ?? []).flatMap((r) => ('rules' in r ? r.rules : [r]));

/** Whether the draft says enough to become a field. */
export const draftReady = (draft: FieldDraft) =>
  Boolean(draft.label.trim()) &&
  rulesProblem(draft) === null &&
  (draft.kind !== 'choice' || optionsOf(draft).length > 0) &&
  (draft.kind !== 'link' || Boolean(draft.target)) &&
  (draft.kind !== 'rollup' ||
    (Boolean(draft.source) &&
      (alone(draft.op) || !!draft.of) &&
      conditionsOf(draft.where).every(isComplete) &&
      (draft.op !== 'share' || conditionsOf(draft.where).length > 0))) &&
  (draft.kind !== 'formula' || Boolean(draft.expr.trim()));

/** The display settings a draft gives, only those set, so a field stays as short as it was. */
function shownOf(draft: FieldDraft, kind: Kind): Shown {
  const out: Shown = {};
  const decimals = draft.decimals === '' ? undefined : Number(draft.decimals);
  if (decimals !== undefined && kind !== 'date') out.decimals = decimals;
  if (kind === 'number' || kind === 'rollup' || kind === 'formula') {
    if (draft.style !== 'plain') out.style = draft.style;
    if (draft.style === 'bar' && Number(draft.max) > 0) out.max = Number(draft.max);
  }
  if ((kind === 'number' || kind === 'rollup' || kind === 'formula') && draft.unit.trim())
    out.unit = draft.unit.trim().slice(0, 12);
  if ((kind === 'money' || kind === 'rollup' || kind === 'formula') && draft.signed)
    out.signed = true;
  if ((kind === 'date' || kind === 'rollup' || kind === 'formula') && draft.display !== 'short')
    out.display = draft.display;
  return out;
}

/** What an entry may hold (spec 035), only what is said, so a field stays as short as it was. */
function rulesOf(draft: FieldDraft, key: string): object {
  const { kind } = draft;
  const out: Record<string, unknown> = {};
  // Only the title is required without being told; a box always has its answer.
  if (draft.required !== (key === 'title') && kind !== 'checkbox') out.required = draft.required;
  const start = draft.start.trim();
  if (isAmount(kind)) {
    const n = typed(start);
    if (n !== null) out.default = kind === 'money' ? n.toFixed(2) : n;
    const least = typed(draft.atLeast);
    const most = typed(draft.atMost);
    if (least !== null) out.atLeast = least;
    if (most !== null) out.atMost = most;
  } else if (!start) return out;
  else if (kind === 'checkbox') out.default = start === 'yes';
  else if (kind === 'date') out.default = 'today';
  else if (kind === 'person') out.default = 'me';
  else if (kind === 'text' && !draft.long) out.default = start;
  else if (kind === 'choice' && optionsOf(draft).includes(start)) out.default = start;
  return out;
}

/** The field a draft describes, under a key already chosen. */
export function buildField(draft: FieldDraft, key: string): Field {
  const field = kindField(draft, key);
  return isComputed(field) ? field : ({ ...field, ...rulesOf(draft, key) } as Field);
}

export function kindField(draft: FieldDraft, key: string): Field {
  const label = draft.label.trim();
  switch (draft.kind) {
    case 'choice': {
      const options = optionsOf(draft);
      const colors = Object.fromEntries(
        Object.entries(draft.colors).filter(([o, c]) => options.includes(o) && c !== 'gray'),
      );
      return {
        key,
        label,
        kind: 'choice',
        options,
        multiple: draft.multiple,
        ...(Object.keys(colors).length ? { colors } : {}),
        ...(draft.done === '-'
          ? { done: null }
          : options.includes(draft.done)
            ? { done: draft.done }
            : {}),
      };
    }
    case 'date':
      return {
        key,
        label,
        kind: 'date',
        deadline: draft.deadline,
        time: draft.time,
        end: draft.end,
        ...shownOf(draft, 'date'),
      };
    case 'money':
      return { key, label, kind: 'money', currency: draft.currency, ...shownOf(draft, 'money') };
    case 'number':
      return { key, label, kind: 'number', ...shownOf(draft, 'number') };
    case 'rollup': {
      const [way, a = '', b = '', via = ''] = draft.source.split(':');
      const { span, spanField: field, spanBy: by } = draft;
      const rates = ratesOf(draft.rates);
      return {
        key,
        label,
        kind: 'rollup',
        from:
          way === 'via'
            ? {
                type: a,
                link: b,
                via,
                ...(span && field && by ? { during: { field, by, span } } : {}),
              }
            : way === 'inv'
              ? { type: a, link: b }
              : { link: a },
        op: draft.op,
        ...(alone(draft.op) ? {} : { of: draft.of }),
        ...(draft.where?.rules.length ? { where: draft.where } : {}),
        ...(Object.keys(rates).length ? { rates } : {}),
        ...shownOf(draft, 'rollup'),
      };
    }
    case 'formula':
      return { key, label, kind: 'formula', expr: draft.expr.trim(), ...shownOf(draft, 'formula') };
    case 'checkbox':
      return { key, label, kind: 'checkbox' };
    case 'file':
      return { key, label, kind: 'file', multiple: draft.multiple };
    case 'link':
      return { key, label, kind: 'link', target: draft.target, multiple: draft.multiple };
    case 'person':
      return { key, label, kind: 'person', multiple: draft.multiple };
    default:
      return {
        key,
        label,
        kind: 'text',
        long: draft.long,
        unique: !draft.long && draft.unique,
        ...(!draft.long && draft.format !== 'plain' ? { format: draft.format } : {}),
      };
  }
}

/** « USD 0.92, XOF 0.00152 » as the rates of a total; what cannot be read is left out. */
export const ratesOf = (text: string): Record<string, number> =>
  Object.fromEntries(
    [...text.toUpperCase().matchAll(/([A-Z]{3})\s*[:=]?\s*(\d+(?:[.,]\d+)?)/g)].flatMap(
      ([, currency, rate]) => {
        const value = Number(rate!.replace(',', '.'));
        return value > 0 ? [[currency!, value]] : [];
      },
    ),
  );

/** The draft of a field that exists, to change its name and its settings. */
export function draftOf(field: Field): FieldDraft {
  const shown = field as Shown;
  return {
    ...EMPTY_DRAFT,
    decimals: shown.decimals === undefined ? '' : String(shown.decimals),
    style: shown.style ?? 'plain',
    max: shown.max === undefined ? '' : String(shown.max),
    signed: Boolean(shown.signed),
    display: shown.display ?? 'short',
    unit: shown.unit ?? '',
    format: (field.kind === 'text' && field.format) || 'plain',
    colors: (field.kind === 'choice' && field.colors) || {},
    done: field.kind === 'choice' && field.done !== undefined ? (field.done ?? '-') : '',
    required: isRequired(field),
    unique: field.kind === 'text' && field.unique,
    multiple: 'multiple' in field && field.multiple,
    currency: field.kind === 'money' ? field.currency : 'EUR',
    start:
      !('default' in field) || field.default === undefined
        ? ''
        : typeof field.default === 'boolean'
          ? field.default
            ? 'yes'
            : 'no'
          : String(field.default),
    atLeast: 'atLeast' in field && field.atLeast !== undefined ? String(field.atLeast) : '',
    atMost: 'atMost' in field && field.atMost !== undefined ? String(field.atMost) : '',
    source:
      field.kind === 'rollup'
        ? field.from.type
          ? field.from.via
            ? `via:${field.from.type}:${field.from.link}:${field.from.via}`
            : `inv:${field.from.type}:${field.from.link}`
          : `fwd:${field.from.link}`
        : '',
    op: field.kind === 'rollup' ? field.op : 'sum',
    of: (field.kind === 'rollup' && field.of) || '',
    where: field.kind === 'rollup' ? field.where : undefined,
    span: (field.kind === 'rollup' && field.from.during?.span) || '',
    spanField: (field.kind === 'rollup' && field.from.during?.field) || '',
    spanBy: (field.kind === 'rollup' && field.from.during?.by) || '',
    rates:
      field.kind === 'rollup'
        ? Object.entries(field.rates ?? {})
            .map(([currency, rate]) => `${currency} ${rate}`)
            .join(', ')
        : '',
    expr: field.kind === 'formula' ? field.expr : '',
    label: field.label,
    kind: field.kind,
    options: field.kind === 'choice' ? field.options.join(', ') : '',
    deadline: field.kind === 'date' && field.deadline,
    time: field.kind === 'date' && Boolean(field.time),
    end: field.kind === 'date' && Boolean(field.end),
    long: field.kind === 'text' && field.long,
    target: field.kind === 'link' ? field.target : '',
  };
}

/** Settings a draft may remove: absent from the rebuilt field means « back to default ». */
const DROPPED = [
  ...['decimals', 'style', 'max', 'signed', 'display', 'unit', 'format', 'colors', 'done'],
  ...['required', 'default', 'atLeast', 'atMost', 'rates', 'where'],
];

/** A field changed by a draft: its key, kind and other settings stay. */
export function changedField(field: Field, draft: FieldDraft): Field {
  const next = buildField({ ...draft, kind: field.kind }, field.key);
  const kept = Object.fromEntries(
    Object.entries(field).filter(([k]) => !DROPPED.includes(k)),
  ) as Field;
  return { ...kept, ...next } as Field;
}
