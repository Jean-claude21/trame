import type { ReactNode } from 'react';
import type { IconName } from '@trame/design';
import {
  DATE_STEPS,
  type DateStep,
  doneOption,
  formulasProblem,
  isComplete,
  parseFormula,
  type FormulaProblem,
  type Where,
} from '@trame/contracts';
import {
  isComputed,
  isRequired,
  type Field,
  type Kind,
  type OptionColor,
  type RollupOp,
  type Shown,
  type Structure,
} from '@/shared/data/api.ts';
import { WherePanel } from '@/features/views/index.ts';
import { TypeOptions } from '@/shared/ui/TypeOptions.tsx';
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

export const KIND_NAME: Record<Kind, () => string> = {
  text: m.kind_text,
  date: m.kind_date,
  money: m.kind_money,
  number: m.kind_number,
  choice: m.kind_choice,
  checkbox: m.kind_checkbox,
  file: m.kind_file,
  link: m.kind_link,
  person: m.kind_person,
  rollup: m.kind_rollup,
  formula: m.kind_formula,
};

export const KIND_ICON: Record<Kind, IconName> = {
  text: 'i-note',
  date: 'i-cal',
  money: 'i-wallet',
  number: 'i-note',
  choice: 'i-group',
  checkbox: 'i-check',
  file: 'i-file',
  link: 'i-link',
  person: 'i-users',
  rollup: 'i-merge',
  formula: 'i-pen',
};

/** Every kind a field can be created with. */
export const NEW_KINDS: Kind[] = [
  'text',
  'date',
  'money',
  'number',
  'choice',
  'checkbox',
  'file',
  'link',
  'person',
];

/** Texts that open, offered by their own name beside the kinds (spec 087). */
const TEXTS = { 'text:url': m.shown_format_url, 'text:place': m.shown_format_place } as const;

/** The kinds a new field may have, in a list to choose from. */
export function KindSelect({
  draft,
  computed = false,
  onChange,
}: Readonly<{
  draft: FieldDraft;
  /** With those Trame computes. */
  computed?: boolean;
  onChange: (patch: Partial<FieldDraft>) => void;
}>) {
  const opens = `text:${draft.format}`;
  return (
    <select
      className="finp"
      aria-label={m.field_kind()}
      value={draft.kind === 'text' && !draft.long && opens in TEXTS ? opens : draft.kind}
      onChange={(e) => {
        const [kind, format = 'plain'] = e.target.value.split(':');
        onChange({
          kind: kind as Kind,
          format: format as FieldDraft['format'],
          ...(format === 'plain' ? {} : { long: false }),
        });
      }}
    >
      {[...NEW_KINDS, ...(computed ? COMPUTED_KINDS : [])].flatMap((k) => [
        <option key={k} value={k}>
          {KIND_NAME[k]()}
        </option>,
        ...(k === 'text'
          ? Object.entries(TEXTS).map(([value, name]) => (
              <option key={value} value={value}>
                {name()}
              </option>
            ))
          : []),
      ])}
    </select>
  );
}

/** Kinds computed by Trame (spec 029): offered where the collection exists, in its structure. */
export const COMPUTED_KINDS: Kind[] = ['rollup', 'formula'];
export const OPTION_COLORS: OptionColor[] = ['gray', 'blue', 'green', 'orange', 'red', 'violet'];
const ROLLUP_OPS: RollupOp[] = ['count', 'share', 'sum', 'avg', 'min', 'max'];

const optionsOf = (draft: FieldDraft) => [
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
const isAmount = (kind: Kind) => kind === 'number' || kind === 'money';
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
const alone = (op: RollupOp) => op === 'count' || op === 'share';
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

function kindField(draft: FieldDraft, key: string): Field {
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

/** A formula's problem in words, as the server would refuse it (one engine, spec 029). */
export function formulaProblemText(problem: FormulaProblem): string {
  switch (problem.code) {
    case 'formula_syntax':
      return m.formula_err_syntax({ at: problem.at + 1 });
    case 'formula_unknown_field':
      return m.formula_err_unknown_field({ name: problem.name });
    case 'formula_unknown_function':
      return m.formula_err_unknown_function({ name: problem.name });
    case 'formula_arity':
      return m.formula_err_arity({ name: problem.name });
    default:
      return m.formula_err_cycle({ name: problem.name });
  }
}

/** The kinds a rollup can read for an operation: numbers and amounts, and dates for min and max. */
const readable = (op: RollupOp, f: Field) =>
  f.kind === 'money' ||
  f.kind === 'number' ||
  (f.kind === 'date' && (op === 'min' || op === 'max'));

/** The kind a rollup gives: a count is a number, else the kind of the field it reads. */
function rollupResult(draft: FieldDraft, structure: Structure, fields: Field[]): Kind | undefined {
  if (alone(draft.op)) return 'number';
  const [way, a = '', b = ''] = draft.source.split(':');
  const link = way === 'fwd' ? a : b;
  const source =
    way !== 'fwd'
      ? structure.types.find((t) => t.id === a)
      : structure.types.find(
          (t) =>
            t.id ===
            (
              fields.find((f) => f.key === link && f.kind === 'link') as
                { target?: string } | undefined
            )?.target,
        );
  return source?.fields.find((f) => f.key === draft.of)?.kind;
}

/** What a kind asks for besides its name, then how its values show (spec 029). */
export function FieldSettings({
  draft,
  structure,
  onChange,
  existing = false,
  fields = [],
  self,
}: Readonly<{
  draft: FieldDraft;
  structure: Structure;
  onChange: (patch: Partial<FieldDraft>) => void;
  /** A field that exists keeps the collection it points to. */
  existing?: boolean;
  /** The other fields of the collection, for rollups and formulas; none in a new collection. */
  fields?: Field[];
  /** The collection's id, to find the links pointing to it. */
  self?: string;
}>) {
  return (
    <>
      <KindSettings
        draft={draft}
        structure={structure}
        onChange={onChange}
        existing={existing}
        fields={fields}
        {...(self ? { self } : {})}
      />
      <ShownSettings
        draft={draft}
        onChange={onChange}
        result={draft.kind === 'rollup' ? rollupResult(draft, structure, fields) : undefined}
      />
      <RuleSettings draft={draft} onChange={onChange} existing={existing} />
    </>
  );
}

function KindSettings({
  draft,
  structure,
  onChange,
  existing,
  fields,
  self,
}: Readonly<{
  draft: FieldDraft;
  structure: Structure;
  onChange: (patch: Partial<FieldDraft>) => void;
  existing: boolean;
  fields: Field[];
  self?: string;
}>) {
  const check = (key: 'deadline' | 'time' | 'end' | 'long', label: string) => (
    <label className="check" key={key}>
      <input
        type="checkbox"
        checked={draft[key]}
        onChange={(e) => onChange({ [key]: e.target.checked })}
      />
      {label}
    </label>
  );
  switch (draft.kind) {
    case 'choice':
      return (
        <input
          className="finp"
          value={draft.options}
          placeholder={m.field_options()}
          aria-label={m.field_options()}
          onChange={(e) => onChange({ options: e.target.value })}
        />
      );
    case 'date':
      return (
        <span className="checks">
          {check('deadline', m.field_deadline())}
          {check('time', m.field_time())}
          {check('end', m.field_end())}
        </span>
      );
    case 'text':
      return check('long', m.field_long());
    case 'link':
      return existing ? null : (
        <select
          className="finp"
          aria-label={m.field_target()}
          value={draft.target}
          onChange={(e) => onChange({ target: e.target.value })}
        >
          <option value="">{m.field_target()}</option>
          <TypeOptions structure={structure} types={structure.types} />
        </select>
      );
    case 'rollup':
      return (
        <RollupSettings
          draft={draft}
          structure={structure}
          onChange={onChange}
          fields={fields}
          {...(self ? { self } : {})}
        />
      );
    case 'formula':
      return <FormulaSettings draft={draft} onChange={onChange} fields={fields} />;
    default:
      return null;
  }
}

/**
 * A rollup in three choices read as one sentence: which entries (those this one points to, or those
 * pointing here), which operation, of which field.
 */
function RollupSettings({
  draft,
  structure,
  onChange,
  fields,
  self,
}: Readonly<{
  draft: FieldDraft;
  structure: Structure;
  onChange: (patch: Partial<FieldDraft>) => void;
  fields: Field[];
  self?: string;
}>) {
  const forward = fields
    .filter((f): f is Extract<Field, { kind: 'link' }> => f.kind === 'link')
    .map((f) => ({
      value: `fwd:${f.key}`,
      name: m.rollup_from_forward({ field: f.label }),
      type: structure.types.find((t) => t.id === f.target),
    }));
  const inverse = self
    ? structure.types.flatMap((t) =>
        t.fields
          .filter((f) => f.kind === 'link' && f.target === self)
          .map((f) => ({
            value: `inv:${t.id}:${f.key}`,
            name: m.rollup_from_inverse({ type: t.name, field: f.label }),
            type: t,
          })),
      )
    : [];
  // The same thing as this entry's own link: what goes with it without pointing here (spec 070).
  const beside = fields.flatMap((own) =>
    own.kind !== 'link'
      ? []
      : structure.types.flatMap((t) =>
          t.id === self
            ? []
            : t.fields
                .filter((f) => f.kind === 'link' && f.target === own.target)
                .map((f) => ({
                  value: `via:${t.id}:${f.key}:${own.key}`,
                  name: m.rollup_from_via({ type: t.name, field: own.label }),
                  type: t,
                })),
        ),
  );
  const sources = [...inverse, ...forward, ...beside];
  const source = sources.find((s) => s.value === draft.source);
  const ofs = (source?.type?.fields ?? []).filter((f) => readable(draft.op, f));
  const storedFields = (source?.type?.fields ?? []).filter((f) => !isComputed(f));
  const theirs = storedFields.filter((f) => f.kind === 'date');
  const ours = fields.filter((f) => f.kind === 'date');
  if (!sources.length) return <span className="muted fhint">{m.rollup_no_link()}</span>;
  return (
    <span className="rollup-pick">
      <select
        className="finp"
        aria-label={m.rollup_source()}
        value={draft.source}
        onChange={(e) =>
          onChange({
            source: e.target.value,
            of: '',
            where: undefined,
            span: '',
            spanField: '',
            spanBy: '',
          })
        }
      >
        <option value="">{m.rollup_source()}</option>
        {sources.map((s) => (
          <option key={s.value} value={s.value}>
            {s.name}
          </option>
        ))}
      </select>
      <select
        className="finp"
        aria-label={m.rollup_op()}
        value={draft.op}
        onChange={(e) => {
          const op = e.target.value as RollupOp;
          const keep = ofs.some((f) => f.key === draft.of && readable(op, f));
          onChange({
            op,
            ...(keep ? {} : { of: '' }),
            // A share reads best as a bar, without decimals; both can be changed below.
            ...(op === 'share' && draft.style === 'plain' ? { style: 'bar', decimals: '0' } : {}),
          });
        }}
      >
        {ROLLUP_OPS.map((op) => (
          <option key={op} value={op}>
            {ROLLUP_NAME[op]()}
          </option>
        ))}
      </select>
      {alone(draft.op) ? null : (
        <select
          className="finp"
          aria-label={m.rollup_of()}
          value={draft.of}
          disabled={!source}
          onChange={(e) => onChange({ of: e.target.value })}
        >
          <option value="">{m.rollup_of()}</option>
          {ofs.map((f) => (
            <option key={f.key} value={f.key}>
              {f.label}
            </option>
          ))}
        </select>
      )}
      {draft.source.startsWith('via:') && theirs.length && ours.length ? (
        <>
          <select
            className="finp"
            aria-label={m.rollup_span()}
            value={draft.span}
            onChange={(e) =>
              onChange({
                span: e.target.value as DateStep | '',
                spanField: draft.spanField || theirs[0]!.key,
                spanBy: draft.spanBy || ours[0]!.key,
              })
            }
          >
            <option value="">{m.rollup_span_any()}</option>
            {DATE_STEPS.map((step) => (
              <option key={step} value={step}>
                {SAME_SPAN[step]()}
              </option>
            ))}
          </select>
          {draft.span && theirs.length > 1 ? (
            <DatePick
              label={m.rollup_span_theirs({ type: source?.type?.name ?? '' })}
              value={draft.spanField}
              dates={theirs}
              onChange={(spanField) => onChange({ spanField })}
            />
          ) : null}
          {draft.span && ours.length > 1 ? (
            <DatePick
              label={m.rollup_span_ours()}
              value={draft.spanBy}
              dates={ours}
              onChange={(spanBy) => onChange({ spanBy })}
            />
          ) : null}
        </>
      ) : null}
      {ofs.find((f) => f.key === draft.of)?.kind === 'money' ? (
        <label className="rollup-rates">
          <span className="muted">{m.rollup_rates()}</span>
          <input
            className="finp"
            value={draft.rates}
            placeholder={m.rollup_rates_hint()}
            onChange={(e) => onChange({ rates: e.target.value })}
          />
        </label>
      ) : null}
      {source?.type && storedFields.length ? (
        <span className="rollup-where">
          <span className="muted">{m.rollup_only()}</span>
          <WherePanel
            own
            fields={storedFields}
            where={draft.where}
            onChange={(where) => onChange({ where })}
          />
          {draft.op === 'share' && !draft.where?.rules.length ? (
            <span className="muted fhint">{m.rollup_share_needs()}</span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}

export const SAME_SPAN: Record<DateStep, () => string> = {
  day: m.rollup_span_day,
  week: m.rollup_span_week,
  month: m.rollup_span_month,
  quarter: m.rollup_span_quarter,
  year: m.rollup_span_year,
};

function DatePick({
  label,
  value,
  dates,
  onChange,
}: Readonly<{ label: string; value: string; dates: Field[]; onChange: (key: string) => void }>) {
  return (
    <select
      className="finp"
      aria-label={label}
      title={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {dates.map((f) => (
        <option key={f.key} value={f.key}>
          {f.label}
        </option>
      ))}
    </select>
  );
}

export const ROLLUP_NAME: Record<RollupOp, () => string> = {
  count: m.rollup_op_count,
  share: m.rollup_op_share,
  sum: m.rollup_op_sum,
  avg: m.rollup_op_avg,
  min: m.rollup_op_min,
  max: m.rollup_op_max,
};

/** A formula: the expression, the fields to insert by a tap, and what is wrong, live. */
function FormulaSettings({
  draft,
  onChange,
  fields,
}: Readonly<{
  draft: FieldDraft;
  onChange: (patch: Partial<FieldDraft>) => void;
  fields: Field[];
}>) {
  const usable = fields.filter(
    (f) =>
      f.kind !== 'file' &&
      f.kind !== 'link' &&
      f.kind !== 'person' &&
      !(f.kind === 'text' && f.long),
  );
  const problem = draft.expr.trim()
    ? (() => {
        const parsed = parseFormula(draft.expr);
        if ('problem' in parsed) return parsed.problem;
        const all = [
          ...usable.map((f) => ({
            key: f.key,
            kind: f.kind,
            ...('expr' in f ? { expr: f.expr } : {}),
          })),
          { key: '__draft', kind: 'formula', expr: draft.expr },
        ];
        return formulasProblem(all);
      })()
    : null;
  return (
    <span className="formula-edit">
      <input
        className={`finp mono${problem ? ' bad' : ''}`}
        value={draft.expr}
        placeholder={m.formula_placeholder()}
        aria-label={m.kind_formula()}
        aria-invalid={Boolean(problem)}
        spellCheck={false}
        onChange={(e) => onChange({ expr: e.target.value })}
      />
      <span className="chips" aria-label={m.formula_fields()}>
        {usable.map((f) => (
          <button
            key={f.key}
            type="button"
            className="chip"
            title={f.key}
            onClick={() =>
              onChange({ expr: `${draft.expr}${/[^\s(]$/.test(draft.expr) ? ' ' : ''}${f.key}` })
            }
          >
            {f.label}
          </button>
        ))}
      </span>
      <small className={problem ? 'ferr' : 'muted fhint'} role={problem ? 'alert' : undefined}>
        {problem ? formulaProblemText(problem) : m.formula_help()}
      </small>
    </span>
  );
}

const DECIMALS = ['', '0', '1', '2', '3', '4'];

/** How the values show, per kind: never the stored value. Nothing for kinds without a choice. */
function ShownSettings({
  draft,
  onChange,
  result,
}: Readonly<{
  draft: FieldDraft;
  onChange: (patch: Partial<FieldDraft>) => void;
  /** For a rollup, the kind of its result once known: only its settings are offered. */
  result?: Kind | undefined;
}>) {
  // A rollup shows as what it gives; a formula's result is only known once computed.
  const k = result ?? draft.kind;
  const computed = k === 'rollup' || k === 'formula';
  const parts: ReactNode[] = [];
  const select = <T extends string>(
    key: keyof FieldDraft,
    label: string,
    values: readonly T[],
    name: (v: T) => string,
  ) => (
    <label className="shown-item" key={key}>
      <span>{label}</span>
      <select
        className="finp"
        value={draft[key] as string}
        onChange={(e) => onChange({ [key]: e.target.value } as Partial<FieldDraft>)}
      >
        {values.map((v) => (
          <option key={v} value={v}>
            {name(v)}
          </option>
        ))}
      </select>
    </label>
  );
  if (k === 'text' && !draft.long)
    parts.push(
      select(
        'format',
        m.shown_format(),
        ['plain', 'email', 'phone', 'url', 'place'] as const,
        (v) =>
          ({
            plain: m.shown_format_plain,
            email: m.shown_format_email,
            phone: m.shown_format_phone,
            url: m.shown_format_url,
            place: m.shown_format_place,
          })[v](),
      ),
    );
  if (k === 'number' || k === 'money' || computed)
    parts.push(
      select('decimals', m.shown_decimals(), k === 'money' ? ['', '0', '2'] : DECIMALS, (v) =>
        v === '' ? m.shown_auto() : v,
      ),
    );
  if (k === 'number' || computed) {
    parts.push(
      select('style', m.shown_style(), ['plain', 'percent', 'bar'] as const, (v) =>
        ({ plain: m.shown_style_plain, percent: m.shown_style_percent, bar: m.shown_style_bar })[
          v
        ](),
      ),
    );
    if (draft.style === 'bar')
      parts.push(
        <label className="shown-item" key="max">
          <span>{m.shown_max()}</span>
          <input
            className="finp num"
            inputMode="decimal"
            value={draft.max}
            placeholder="100"
            onChange={(e) => onChange({ max: e.target.value.replace(/[^\d.]/g, '') })}
          />
        </label>,
      );
  }
  if (k === 'number')
    parts.push(
      <label className="shown-item" key="unit">
        <span>{m.shown_unit()}</span>
        <input
          className="finp"
          maxLength={12}
          value={draft.unit}
          placeholder={m.shown_unit_hint()}
          onChange={(e) => onChange({ unit: e.target.value })}
        />
      </label>,
    );
  if (k === 'money' || computed)
    parts.push(
      <label className="check" key="signed">
        <input
          type="checkbox"
          checked={draft.signed}
          onChange={(e) => onChange({ signed: e.target.checked })}
        />
        {m.shown_signed()}
      </label>,
    );
  if (k === 'date' || computed)
    parts.push(
      select('display', m.shown_display(), ['short', 'long', 'relative'] as const, (v) =>
        ({
          short: m.shown_display_short,
          long: m.shown_display_long,
          relative: m.shown_display_relative,
        })[v](),
      ),
    );
  if (k === 'choice') {
    const options = optionsOf(draft);
    if (options.length)
      parts.push(
        <span className="shown-colors" key="colors">
          {options.map((o) => (
            <label key={o} className={`vopt c-${draft.colors[o] ?? 'gray'}`}>
              {o}
              <select
                aria-label={m.shown_color_of({ option: o })}
                value={draft.colors[o] ?? 'gray'}
                onChange={(e) =>
                  onChange({ colors: { ...draft.colors, [o]: e.target.value as OptionColor } })
                }
              >
                {OPTION_COLORS.map((c) => (
                  <option key={c} value={c}>
                    {COLOR_NAME[c]()}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </span>,
      );
  }
  if (!parts.length) return null;
  return (
    <div className="shown" role="group" aria-label={m.shown_title()}>
      <span className="shown-h">{m.shown_title()}</span>
      {parts}
    </div>
  );
}

/** What an entry may hold here (spec 035): offered by kind, never for what Trame computes. */
function RuleSettings({
  draft,
  onChange,
  existing,
}: Readonly<{
  draft: FieldDraft;
  onChange: (patch: Partial<FieldDraft>) => void;
  existing: boolean;
}>) {
  const { kind } = draft;
  if (COMPUTED_KINDS.includes(kind)) return null;
  const check = (key: 'required' | 'unique' | 'multiple', label: string) => (
    <label className="check">
      <input
        type="checkbox"
        checked={draft[key]}
        onChange={(e) => onChange({ [key]: e.target.checked })}
      />
      {label}
    </label>
  );
  const input = (key: 'start' | 'atLeast' | 'atMost' | 'currency', label: string) => (
    <label className="shown-item">
      <span>{label}</span>
      <input
        className={isAmount(kind) ? 'finp num' : 'finp'}
        inputMode={isAmount(kind) && key !== 'currency' ? 'decimal' : undefined}
        maxLength={key === 'currency' ? 3 : 200}
        value={draft[key]}
        onChange={(e) =>
          onChange({ [key]: key === 'currency' ? e.target.value.toUpperCase() : e.target.value })
        }
      />
    </label>
  );
  const starts: { value: string; name: string }[] =
    kind === 'choice'
      ? optionsOf(draft).map((o) => ({ value: o, name: o }))
      : kind === 'checkbox'
        ? [{ value: 'yes', name: m.value_yes() }]
        : kind === 'date'
          ? [{ value: 'today', name: m.rule_start_today() }]
          : kind === 'person'
            ? [{ value: 'me', name: m.rule_start_me() }]
            : [];
  const problem = rulesProblem(draft);
  return (
    <div className="shown" role="group" aria-label={m.rules_group()}>
      <span className="shown-h">{m.rules_group()}</span>
      {kind === 'checkbox' ? null : check('required', m.rule_required())}
      {kind === 'text' && !draft.long ? check('unique', m.rule_unique()) : null}
      {!existing && ['choice', 'link', 'file', 'person'].includes(kind)
        ? check('multiple', m.rule_multiple())
        : null}
      {kind === 'money' ? input('currency', m.rule_currency()) : null}
      {(kind === 'text' && !draft.long) || isAmount(kind) ? input('start', m.rule_start()) : null}
      {starts.length ? (
        <label className="shown-item">
          <span>{m.rule_start()}</span>
          <select
            className="finp"
            value={starts.some((s) => s.value === draft.start) ? draft.start : ''}
            onChange={(e) => onChange({ start: e.target.value })}
          >
            <option value="">{m.rule_start_none()}</option>
            {starts.map((s) => (
              <option key={s.value} value={s.value}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {kind === 'choice' && !draft.multiple && optionsOf(draft).length > 1 ? (
        <label className="shown-item">
          <span>{m.field_done()}</span>
          <select
            className="finp"
            value={doneOption(kindField(draft, 'k')) ?? '-'}
            onChange={(e) => onChange({ done: e.target.value })}
          >
            <option value="-">{m.field_done_none()}</option>
            {optionsOf(draft).map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {isAmount(kind) ? input('atLeast', m.rule_at_least()) : null}
      {isAmount(kind) ? input('atMost', m.rule_at_most()) : null}
      {problem ? (
        <small className="ferr" role="alert">
          {problem}
        </small>
      ) : null}
    </div>
  );
}

const COLOR_NAME: Record<OptionColor, () => string> = {
  gray: m.color_gray,
  blue: m.color_blue,
  green: m.color_green,
  orange: m.color_orange,
  red: m.color_red,
  violet: m.color_violet,
};
