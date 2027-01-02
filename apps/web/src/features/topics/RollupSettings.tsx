import { type DateStep, DATE_STEPS } from '@trame/contracts';
import { type RollupOp, type Field, type Structure, isComputed } from '@/shared/data/shapes.ts';
import { WherePanel } from '@/features/views/index.ts';
import * as m from '@/paraglide/messages.js';
import { type FieldDraft, alone } from './draft.ts';

const ROLLUP_OPS: RollupOp[] = ['count', 'share', 'sum', 'avg', 'min', 'max'];

/** The kinds a rollup can read for an operation: numbers and amounts, and dates for min and max. */
const readable = (op: RollupOp, f: Field) =>
  f.kind === 'money' ||
  f.kind === 'number' ||
  (f.kind === 'date' && (op === 'min' || op === 'max'));

/**
 * A rollup in three choices read as one sentence: which entries (those this one points to, or those
 * pointing here), which operation, of which field.
 */
export function RollupSettings({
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
