import { Icon } from '@trame/design';
import {
  type ConditionOp,
  type DateSpan,
  type Condition,
  DATE_SPANS,
  conditionOps,
  fieldAt,
  type Where,
  type WhereRule,
} from '@trame/contracts';
import type { Field } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { FieldInput } from '@/features/fields/index.ts';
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

export const without = <T,>(list: T[], at: number) => list.filter((_, i) => i !== at);
export const put = <T,>(list: T[], at: number, next: T) =>
  list.map((x, i) => (i === at ? next : x));

export function Remove({ onClick }: Readonly<{ onClick: () => void }>) {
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
