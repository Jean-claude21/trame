import { useState, type ReactNode } from 'react';
import { Icon, type IconName } from '@trame/design';
import {
  canCover,
  canGroup,
  conditionOps,
  DATE_SPANS,
  DATE_STEPS,
  fieldAt,
  shownFields,
  type Condition,
  type ConditionOp,
  type DateSpan,
  type DateStep,
  type TableSettings,
  type ViewKind,
  type Where,
  type WhereRule,
} from '@trame/contracts';
import type { Field, Type } from '@/shared/data/api.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { FieldInput } from '@/features/fields/index.ts';
import { activeCount, firstFields, omit } from '@/shared/words/table.ts';
import * as m from '@/paraglide/messages.js';

const OP_NAME: Record<ConditionOp, () => string> = {
  contains: m.op_contains,
  not_contains: m.op_not_contains,
  is: m.op_is,
  is_not: m.op_is_not,
  gt: m.op_gt,
  gte: m.op_gte,
  lt: m.op_lt,
  lte: m.op_lte,
  during: m.op_during,
  any: m.op_any,
  none: m.op_none,
  checked: m.op_checked,
  unchecked: m.op_unchecked,
  empty: m.op_empty,
  filled: m.op_filled,
};
/** Dates are compared in their own words. */
const DATE_OP_NAME: Partial<Record<ConditionOp, () => string>> = {
  gt: m.op_after,
  gte: m.op_from,
  lt: m.op_before,
  lte: m.op_until,
};
/** An operation said in the words of a field's kind. */
export const opName = (kind: Field['kind'], op: ConditionOp) =>
  ((kind === 'date' ? DATE_OP_NAME[op] : undefined) ?? OP_NAME[op])();
const SPAN_NAME: Record<DateSpan, () => string> = {
  past: m.span_past,
  today: m.span_today,
  next7: m.span_next7,
  future: m.span_future,
  week: m.span_week,
  month: m.span_month,
  last_month: m.span_last_month,
  year: m.span_year,
};
export const spanName = (span: string) => SPAN_NAME[span as DateSpan]?.() ?? span;
export const STEP_NAME: Record<DateStep, () => string> = {
  day: m.step_day,
  week: m.step_week,
  month: m.step_month,
  quarter: m.step_quarter,
  year: m.step_year,
};

type Panel = 'where' | 'sort' | 'group' | 'columns';
const PANELS: { panel: Panel; icon: IconName; name: () => string }[] = [
  { panel: 'where', icon: 'i-filter', name: m.tool_where },
  { panel: 'sort', icon: 'i-sort', name: m.tool_sort },
  { panel: 'group', icon: 'i-group', name: m.tool_group },
  { panel: 'columns', icon: 'i-table', name: m.tool_columns },
];

const without = <T,>(list: T[], at: number) => list.filter((_, i) => i !== at);
const put = <T,>(list: T[], at: number, next: T) => list.map((x, i) => (i === at ? next : x));

function FieldPick({
  fields,
  value,
  label,
  onChange,
}: Readonly<{ fields: Field[]; value: string; label: string; onChange: (key: string) => void }>) {
  return (
    <select
      className="finp"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {fields.map((f) => (
        <option key={f.key} value={f.key}>
          {f.label}
        </option>
      ))}
    </select>
  );
}

function Remove({ onClick }: Readonly<{ onClick: () => void }>) {
  return (
    <button
      className="iconbtn"
      type="button"
      aria-label={m.tool_remove()}
      title={m.tool_remove()}
      onClick={onClick}
    >
      <Icon name="i-x" />
    </button>
  );
}

/** What a condition compares with: the input its kind of field and its operation ask for. */
function ConditionValue({
  field,
  condition,
  onChange,
}: Readonly<{ field: Field; condition: Condition; onChange: (v: Condition['value']) => void }>) {
  const { op, value } = condition;
  if (['checked', 'unchecked', 'empty', 'filled'].includes(op)) return null;
  if (op === 'during')
    return (
      <select
        className="finp"
        aria-label={m.tool_value()}
        value={String(value ?? '')}
        onChange={(e) => onChange(e.target.value)}
      >
        {DATE_SPANS.map((s) => (
          <option key={s} value={s}>
            {SPAN_NAME[s]()}
          </option>
        ))}
      </select>
    );
  const list = Array.isArray(value) ? value : [];
  if (field.kind === 'choice')
    return (
      <span className="checks tt-opts" role="group" aria-label={m.tool_value()}>
        {field.options.map((o) => (
          <label className="check" key={o}>
            <input
              type="checkbox"
              checked={list.includes(o)}
              onChange={(e) =>
                onChange(e.target.checked ? [...list, o] : list.filter((x) => x !== o))
              }
            />
            {o}
          </label>
        ))}
      </span>
    );
  if (field.kind === 'link' || field.kind === 'person')
    return (
      <FieldInput
        relative
        field={{ ...field, multiple: true }}
        value={list}
        onChange={(v) => onChange(Array.isArray(v) ? (v as string[]) : [])}
      />
    );
  return (
    <input
      className="finp"
      type={field.kind === 'date' ? 'date' : 'text'}
      inputMode={field.kind === 'money' || field.kind === 'number' ? 'decimal' : undefined}
      aria-label={m.tool_value()}
      value={value === undefined || Array.isArray(value) ? '' : String(value)}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

/** A condition ready to be filled in, for a field; `path` is its key, or `link.key`. */
export const starting = (field: Field, path = field.key): Condition => {
  const op = conditionOps(field)[0]!;
  return { field: path, op, ...(op === 'during' ? { value: 'month' } : {}) };
};

/** The fields a condition may read: the collection's own, then those each link gives access to. */
function PathPick({
  fields,
  own,
  value,
  onChange,
}: Readonly<{
  fields: Field[];
  own: boolean;
  value: string;
  onChange: (path: string, field: Field) => void;
}>) {
  const { structure } = useConsole();
  const beyond = fields.flatMap((link) =>
    link.kind === 'link' && !own
      ? [{ link, fields: structure.types.find((t) => t.id === link.target)?.fields ?? [] }]
      : [],
  );
  const paths = new Map<string, Field>([
    ...fields.map((f) => [f.key, f] as const),
    ...beyond.flatMap((b) => b.fields.map((f) => [`${b.link.key}.${f.key}`, f] as const)),
  ]);
  return (
    <select
      className="finp"
      aria-label={m.tool_field()}
      value={value}
      onChange={(e) => onChange(e.target.value, paths.get(e.target.value)!)}
    >
      {fields.map((f) => (
        <option key={f.key} value={f.key}>
          {f.label}
        </option>
      ))}
      {beyond.map(({ link, fields: theirs }) => (
        <optgroup key={link.key} label={m.tool_linked({ link: link.label })}>
          {theirs.map((f) => (
            <option key={f.key} value={`${link.key}.${f.key}`}>
              {`${link.label} › ${f.label}`}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

export function ConditionRow({
  fields,
  own,
  condition,
  onChange,
  onRemove,
}: Readonly<{
  fields: Field[];
  own: boolean;
  condition: Condition;
  onChange: (c: Condition) => void;
  onRemove: () => void;
}>) {
  const { structure } = useConsole();
  const fieldsOf = (type: string) => structure.types.find((t) => t.id === type)?.fields;
  const field = fieldAt(fields, condition.field, { fields: fieldsOf })?.field as Field | undefined;
  if (!field) return null;
  const nameOf = (op: ConditionOp) => opName(field.kind, op);
  const changeOp = (op: ConditionOp) => {
    // A value stays when the next operation reads the same sort of value.
    const lists = (o: ConditionOp) => o === 'any' || o === 'none';
    const same =
      lists(op) === lists(condition.op) && (op === 'during') === (condition.op === 'during');
    onChange({
      field: condition.field,
      op,
      ...(op === 'during' && !same
        ? { value: 'month' }
        : same && condition.value !== undefined
          ? { value: condition.value }
          : {}),
    });
  };
  return (
    <div className="tt-row">
      <PathPick
        own={own}
        fields={fields}
        value={condition.field}
        onChange={(path, next) => onChange(starting(next, path))}
      />
      <select
        className="finp"
        aria-label={m.tool_condition()}
        value={condition.op}
        onChange={(e) => changeOp(e.target.value as ConditionOp)}
      >
        {conditionOps(field).map((op) => (
          <option key={op} value={op}>
            {nameOf(op)}
          </option>
        ))}
      </select>
      <ConditionValue
        field={field}
        condition={condition}
        onChange={(value) => onChange({ ...condition, value })}
      />
      <Remove onClick={onRemove} />
    </div>
  );
}

function Match({
  value,
  onChange,
}: Readonly<{ value: 'all' | 'any'; onChange: (v: 'all' | 'any') => void }>) {
  return (
    <select
      className="finp tt-match"
      aria-label={m.tool_match()}
      value={value}
      onChange={(e) => onChange(e.target.value as 'all' | 'any')}
    >
      <option value="all">{m.match_all()}</option>
      <option value="any">{m.match_any()}</option>
    </select>
  );
}

export function WherePanel({
  fields,
  own = false,
  where = { match: 'all', rules: [] },
  onChange,
}: Readonly<{
  fields: Field[];
  where?: Where | undefined;
  /** Only the collection's own fields, not those its links reach. */
  own?: boolean;
  onChange: (w: Where) => void;
}>) {
  const rules = (next: WhereRule[]) => onChange({ ...where, rules: next });
  const first = fields[0]!;
  return (
    <>
      {where.rules.length > 1 ? (
        <Match value={where.match} onChange={(match) => onChange({ ...where, match })} />
      ) : null}
      {where.rules.map((r, i) =>
        'rules' in r ? (
          <div className="tt-group" key={i}>
            <div className="tt-row">
              <Match
                value={r.match}
                onChange={(match) => rules(put(where.rules, i, { ...r, match }))}
              />
              <Remove onClick={() => rules(without(where.rules, i))} />
            </div>
            {r.rules.map((c, j) => (
              <ConditionRow
                own={own}
                key={j}
                fields={fields}
                condition={c}
                onChange={(next) =>
                  rules(put(where.rules, i, { ...r, rules: put(r.rules, j, next) }))
                }
                onRemove={() => {
                  const left = without(r.rules, j);
                  rules(
                    left.length
                      ? put(where.rules, i, { ...r, rules: left })
                      : without(where.rules, i),
                  );
                }}
              />
            ))}
            <button
              className="btn sm ghost"
              type="button"
              onClick={() =>
                rules(put(where.rules, i, { ...r, rules: [...r.rules, starting(first)] }))
              }
            >
              <Icon name="i-plus" />
              {m.tool_add_condition()}
            </button>
          </div>
        ) : (
          <ConditionRow
            own={own}
            key={i}
            fields={fields}
            condition={r}
            onChange={(next) => rules(put(where.rules, i, next))}
            onRemove={() => rules(without(where.rules, i))}
          />
        ),
      )}
      <div className="tt-row">
        <button
          className="btn sm"
          type="button"
          onClick={() => rules([...where.rules, starting(first)])}
        >
          <Icon name="i-plus" />
          {m.tool_add_condition()}
        </button>
        {where.rules.length ? (
          <button
            className="btn sm ghost"
            type="button"
            onClick={() => rules([...where.rules, { match: 'any', rules: [starting(first)] }])}
          >
            {m.tool_add_group()}
          </button>
        ) : null}
      </div>
    </>
  );
}

function Direction({
  desc,
  label,
  onChange,
}: Readonly<{ desc: boolean; label: string; onChange: (desc: boolean) => void }>) {
  return (
    <select
      className="finp"
      aria-label={label}
      value={desc ? 'desc' : 'asc'}
      onChange={(e) => onChange(e.target.value === 'desc')}
    >
      <option value="asc">{m.order_asc()}</option>
      <option value="desc">{m.order_desc()}</option>
    </select>
  );
}

/** Up to three fields, the first one leading: the order of a table, or its groups. */
function LevelsPanel({
  kind,
  fields,
  levels,
  onChange,
}: Readonly<{
  kind: 'sort' | 'group';
  fields: Field[];
  levels: { field: string; desc?: boolean | undefined; by?: DateStep | undefined }[];
  onChange: (next: { field: string; desc?: boolean; by?: DateStep }[]) => void;
}>) {
  const clean = levels.map((l) => ({
    field: l.field,
    ...(l.desc ? { desc: true } : {}),
    ...(l.by ? { by: l.by } : {}),
  }));
  const free = fields.filter((f) => !levels.some((l) => l.field === f.key));
  return (
    <>
      {clean.map((level, i) => {
        const field = fields.find((f) => f.key === level.field);
        if (!field) return null;
        return (
          <div className="tt-row" key={level.field}>
            <span className="tt-lead">{i ? m.tool_then() : m.tool_by()}</span>
            <FieldPick
              fields={fields.filter((f) => f === field || free.includes(f))}
              value={field.key}
              label={m.tool_field()}
              onChange={(key) => onChange(put(clean, i, { field: key }))}
            />
            {kind === 'group' && field.kind === 'date' ? (
              <select
                className="finp"
                aria-label={m.tool_step()}
                value={level.by ?? 'month'}
                onChange={(e) =>
                  onChange(put(clean, i, { ...level, by: e.target.value as DateStep }))
                }
              >
                {DATE_STEPS.map((s) => (
                  <option key={s} value={s}>
                    {STEP_NAME[s]()}
                  </option>
                ))}
              </select>
            ) : null}
            <Direction
              desc={level.desc === true}
              label={m.tool_order()}
              onChange={(desc) => {
                const rest = omit(level, 'desc');
                onChange(put(clean, i, desc ? { ...rest, desc } : rest));
              }}
            />
            <Remove onClick={() => onChange(without(clean, i))} />
          </div>
        );
      })}
      {clean.length < 3 && free.length ? (
        <button
          className="btn sm"
          type="button"
          onClick={() => onChange([...clean, { field: free[0]!.key }])}
        >
          <Icon name="i-plus" />
          {kind === 'sort' ? m.tool_add_sort() : m.tool_add_group_by()}
        </button>
      ) : null}
    </>
  );
}

/** What can be set in each layout: a card is filtered, and says what it shows. */
const CARDS = new Set<ViewKind>(['kanban', 'gallery', 'feed', 'timeline', 'tree']);
const COVERED = new Set<ViewKind>(['kanban', 'gallery', 'feed']);
const SORTED = new Set<ViewKind>(['gallery', 'feed', 'tree']);
const panelsOf = (kind: ViewKind): Panel[] =>
  kind === 'table'
    ? ['where', 'sort', 'group', 'columns']
    : [
        'where',
        ...(SORTED.has(kind) ? (['sort'] as const) : []),
        ...(CARDS.has(kind) ? (['columns'] as const) : []),
      ];

/** Where the picture of a card comes from: a field, or none. */
function CoverPick({
  fields,
  kind,
  cover,
  onChange,
}: Readonly<{
  fields: Field[];
  kind: ViewKind;
  cover: string | null | undefined;
  onChange: (next: string | null | undefined) => void;
}>) {
  // Columns show no picture until one is chosen; the others start with the first there is.
  const starts = kind !== 'kanban';
  return (
    <label className="tt-cover">
      {m.cover()}
      <select
        className="finp sm"
        value={cover === null ? '-' : (cover ?? (starts ? '' : '-'))}
        onChange={(e) => {
          const v = e.target.value;
          onChange(v === '' ? undefined : v === '-' ? (starts ? null : undefined) : v);
        }}
      >
        {starts ? <option value="">{m.cover_first()}</option> : null}
        {fields.map((f) => (
          <option key={f.key} value={f.key}>
            {f.label}
          </option>
        ))}
        <option value="-">{m.cover_none()}</option>
      </select>
    </label>
  );
}

function ColumnsPanel({
  type,
  first,
  columns,
  onChange,
}: Readonly<{
  type: Type;
  /** What this layout shows when nobody chose. */
  first: Field[];
  columns: string[] | undefined;
  onChange: (next: string[] | undefined) => void;
}>) {
  const shown = shownFields(type.fields, columns, first).map((f) => f.key);
  const hidden = type.fields.filter((f) => f.key !== 'title' && !shown.includes(f.key));
  const move = (at: number, by: number) => {
    const next = [...shown];
    const [key] = next.splice(at, 1);
    next.splice(at + by, 0, key!);
    onChange(next);
  };
  const label = (key: string) => type.fields.find((f) => f.key === key)?.label ?? key;
  return (
    <>
      <ul className="tt-cols">
        {shown.map((key, i) => (
          <li key={key}>
            <label className="check">
              <input type="checkbox" checked onChange={() => onChange(without(shown, i))} />
              {label(key)}
            </label>
            <button
              className="iconbtn up"
              type="button"
              disabled={i === 0}
              aria-label={m.column_up({ name: label(key) })}
              title={m.column_up({ name: label(key) })}
              onClick={() => move(i, -1)}
            >
              <Icon name="i-chev" />
            </button>
            <button
              className="iconbtn dn"
              type="button"
              disabled={i === shown.length - 1}
              aria-label={m.column_down({ name: label(key) })}
              title={m.column_down({ name: label(key) })}
              onClick={() => move(i, 1)}
            >
              <Icon name="i-chev" />
            </button>
          </li>
        ))}
        {hidden.map((f) => (
          <li key={f.key}>
            <label className="check">
              <input type="checkbox" checked={false} onChange={() => onChange([...shown, f.key])} />
              {f.label}
            </label>
          </li>
        ))}
      </ul>
      {columns ? (
        <button className="btn sm ghost" type="button" onClick={() => onChange(undefined)}>
          {m.columns_default()}
        </button>
      ) : null}
    </>
  );
}

/**
 * The settings of one collection as it is read here (spec 033): each button says how many are on
 * and opens its panel below, never over the table. A layout that is not a table only filters.
 */
export function TableTools({
  type,
  settings,
  onChange,
  kind = 'table',
  children,
}: Readonly<{
  type: Type;
  settings: TableSettings;
  onChange: (next: TableSettings) => void;
  kind?: ViewKind;
  children?: ReactNode;
}>) {
  const [open, setOpen] = useState<Panel | null>(null);
  const counts = activeCount(settings);
  const set = <K extends keyof TableSettings>(key: K, value: TableSettings[K] | undefined) => {
    const rest = omit(settings, key);
    onChange(value === undefined ? rest : { ...rest, [key]: value });
  };
  const sortable = type.fields.filter((f) => f.kind !== 'file');
  const groupable = type.fields.filter((f) => canGroup(f) && !(f.kind === 'text' && f.long));
  return (
    <div className="tt">
      <div className="tt-bar" role="group" aria-label={m.tool_label({ name: type.name })}>
        {PANELS.filter((p) => panelsOf(kind).includes(p.panel)).map((p) => (
          <button
            key={p.panel}
            className={`btn sm ghost${open === p.panel ? ' open' : ''}${counts[p.panel] ? ' lit' : ''}`}
            type="button"
            aria-expanded={open === p.panel}
            onClick={() => setOpen(open === p.panel ? null : p.panel)}
          >
            <Icon name={p.icon} />
            {p.panel === 'columns' && kind !== 'table' ? m.shown_fields() : p.name()}
            {counts[p.panel] && p.panel !== 'columns' ? (
              <b className="n">{counts[p.panel]}</b>
            ) : null}
          </button>
        ))}
        {children}
      </div>
      {open ? (
        <div className="tt-panel">
          {open === 'where' ? (
            <WherePanel
              fields={type.fields}
              where={settings.where}
              onChange={(w) => set('where', w.rules.length ? w : undefined)}
            />
          ) : open === 'sort' ? (
            <LevelsPanel
              kind="sort"
              fields={sortable}
              levels={settings.sort ?? []}
              onChange={(next) => set('sort', next.length ? next : undefined)}
            />
          ) : open === 'group' ? (
            <LevelsPanel
              kind="group"
              fields={groupable}
              levels={settings.group ?? []}
              onChange={(next) => set('group', next.length ? next : undefined)}
            />
          ) : (
            <>
              <ColumnsPanel
                type={type}
                first={firstFields(kind, type)}
                columns={settings.columns}
                onChange={(next) => set('columns', next)}
              />
              {COVERED.has(kind) && type.fields.some(canCover) ? (
                <CoverPick
                  fields={type.fields.filter(canCover)}
                  kind={kind}
                  cover={settings.cover}
                  onChange={(next) => set('cover', next)}
                />
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
