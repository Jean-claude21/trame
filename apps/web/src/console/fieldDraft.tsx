import type { ReactNode } from 'react';
import type { IconName } from '@trame/design';
import { formulasProblem, parseFormula, type FormulaProblem } from '@trame/contracts';
import type { Field, Kind, OptionColor, RollupOp, Shown, Structure } from './api.ts';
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
  of: string;
  /** Formula (spec 029). */
  expr: string;
  /** Display settings (spec 029); an empty text means « as Trame chooses ». */
  format: 'plain' | 'email' | 'phone' | 'url';
  decimals: string;
  style: NonNullable<Shown['style']>;
  max: string;
  signed: boolean;
  display: NonNullable<Shown['display']>;
  unit: string;
  colors: Record<string, OptionColor>;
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
  expr: '',
  format: 'plain',
  decimals: '',
  style: 'plain',
  max: '',
  signed: false,
  display: 'short',
  unit: '',
  colors: {},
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
];

/** Kinds computed by Trame (spec 029): offered where the collection exists, in its structure. */
export const COMPUTED_KINDS: Kind[] = ['rollup', 'formula'];
export const OPTION_COLORS: OptionColor[] = ['gray', 'blue', 'green', 'orange', 'red', 'violet'];
const ROLLUP_OPS: RollupOp[] = ['count', 'sum', 'avg', 'min', 'max'];

const optionsOf = (draft: FieldDraft) => [
  ...new Set(
    draft.options
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
  ),
];

/** Whether the draft says enough to become a field. */
export const draftReady = (draft: FieldDraft) =>
  Boolean(draft.label.trim()) &&
  (draft.kind !== 'choice' || optionsOf(draft).length > 0) &&
  (draft.kind !== 'link' || Boolean(draft.target)) &&
  (draft.kind !== 'rollup' || (Boolean(draft.source) && (draft.op === 'count' || !!draft.of))) &&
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
  if (kind === 'number' && draft.unit.trim()) out.unit = draft.unit.trim().slice(0, 12);
  if ((kind === 'money' || kind === 'rollup' || kind === 'formula') && draft.signed)
    out.signed = true;
  if ((kind === 'date' || kind === 'rollup' || kind === 'formula') && draft.display !== 'short')
    out.display = draft.display;
  return out;
}

/** The field a draft describes, under a key already chosen. */
export function buildField(draft: FieldDraft, key: string): Field {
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
        multiple: false,
        ...(Object.keys(colors).length ? { colors } : {}),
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
      return { key, label, kind: 'money', currency: 'EUR', ...shownOf(draft, 'money') };
    case 'number':
      return { key, label, kind: 'number', ...shownOf(draft, 'number') };
    case 'rollup': {
      const [way, a = '', b = ''] = draft.source.split(':');
      return {
        key,
        label,
        kind: 'rollup',
        from: way === 'inv' ? { type: a, link: b } : { link: a },
        op: draft.op,
        ...(draft.op === 'count' ? {} : { of: draft.of }),
        ...shownOf(draft, 'rollup'),
      };
    }
    case 'formula':
      return { key, label, kind: 'formula', expr: draft.expr.trim(), ...shownOf(draft, 'formula') };
    case 'checkbox':
      return { key, label, kind: 'checkbox' };
    case 'file':
      return { key, label, kind: 'file', multiple: true };
    case 'link':
      return { key, label, kind: 'link', target: draft.target, multiple: false };
    default:
      return {
        key,
        label,
        kind: 'text',
        long: draft.long,
        unique: false,
        ...(!draft.long && draft.format !== 'plain' ? { format: draft.format } : {}),
      };
  }
}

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
    source:
      field.kind === 'rollup'
        ? field.from.type
          ? `inv:${field.from.type}:${field.from.link}`
          : `fwd:${field.from.link}`
        : '',
    op: field.kind === 'rollup' ? field.op : 'sum',
    of: (field.kind === 'rollup' && field.of) || '',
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

/** Display settings a draft may remove: absent from the rebuilt field means « back to default ». */
const SHOWN_KEYS = ['decimals', 'style', 'max', 'signed', 'display', 'unit', 'format', 'colors'];

/** A field changed by a draft: its key, kind and other settings stay. */
export function changedField(field: Field, draft: FieldDraft): Field {
  const next = buildField({ ...draft, kind: field.kind }, field.key);
  if (field.kind === 'link') return { ...field, label: next.label };
  const kept = Object.fromEntries(
    Object.entries(field).filter(([k]) => !SHOWN_KEYS.includes(k)),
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
  if (draft.op === 'count') return 'number';
  const [way, a = '', b = ''] = draft.source.split(':');
  const link = way === 'inv' ? b : a;
  const source =
    way === 'inv'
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
          {structure.types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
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
  const sources = [...inverse, ...forward];
  const source = sources.find((s) => s.value === draft.source);
  const ofs = (source?.type?.fields ?? []).filter((f) => readable(draft.op, f));
  if (!sources.length) return <span className="muted fhint">{m.rollup_no_link()}</span>;
  return (
    <span className="rollup-pick">
      <select
        className="finp"
        aria-label={m.rollup_source()}
        value={draft.source}
        onChange={(e) => onChange({ source: e.target.value, of: '' })}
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
          onChange({ op, ...(keep ? {} : { of: '' }) });
        }}
      >
        {ROLLUP_OPS.map((op) => (
          <option key={op} value={op}>
            {ROLLUP_NAME[op]()}
          </option>
        ))}
      </select>
      {draft.op === 'count' ? null : (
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
    </span>
  );
}

export const ROLLUP_NAME: Record<RollupOp, () => string> = {
  count: m.rollup_op_count,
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
    (f) => f.kind !== 'file' && f.kind !== 'link' && !(f.kind === 'text' && f.long),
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
      select('format', m.shown_format(), ['plain', 'email', 'phone', 'url'] as const, (v) =>
        ({
          plain: m.shown_format_plain,
          email: m.shown_format_email,
          phone: m.shown_format_phone,
          url: m.shown_format_url,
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

const COLOR_NAME: Record<OptionColor, () => string> = {
  gray: m.color_gray,
  blue: m.color_blue,
  green: m.color_green,
  orange: m.color_orange,
  red: m.color_red,
  violet: m.color_violet,
};
