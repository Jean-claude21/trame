import {
  CHART_FORMS,
  chartBy,
  chartForms,
  chartProblem,
  chartSplit,
  DATE_STEPS,
  dateOf,
  happenedOn,
  measureOps,
  omit,
  startingChart,
  type ChartForm,
  type ChartSettings,
  type DateStep,
  type MeasureOp,
} from '@trame/contracts';
import type { Structure, Type } from '@/shared/data/shapes.ts';
import { FORM_FOR, FORM_NAME, OP_NAME } from './chartText.ts';
import { STEP_NAME } from './TableTools.tsx';
import { TypeOptions } from '@/shared/ui/TypeOptions.tsx';
import * as m from '@/paraglide/messages.js';

/** The first chart of some collections: columns by month where they can, else what they allow. */
export function firstChart(types: Type[]): ChartSettings | null {
  for (const type of types)
    for (const form of ['columns', 'bars', 'figure'] as const) {
      const chart = startingChart(type, form);
      if (chart) return chart;
    }
  return null;
}

/** Whether a chart being set up can be saved. */
export const chartReady = (chart: ChartSettings | null, types: Type[]) => {
  const type = types.find((t) => t.id === chart?.type);
  return Boolean(chart && type && !chartProblem(type.fields, chart));
};

/**
 * A chart's settings (spec 042): the form, chosen by the question it answers; everything else has a
 * value already, under « More options ».
 */
export function ChartFields({
  chart,
  types,
  structure,
  onChange,
}: Readonly<{
  chart: ChartSettings;
  types: Type[];
  structure: Structure;
  onChange: (chart: ChartSettings) => void;
}>) {
  const type = types.find((t) => t.id === chart.type);
  if (!type) return null;
  const forms = chartForms(type);
  const by = type.fields.find((f) => f.key === chart.by?.field);
  const spans = chartBy(chart.form, type.fields);
  const stacks = ['count', 'sum'].includes(chart.measure.op);
  const splits =
    chart.form === 'line' || (chart.form === 'columns' && stacks)
      ? chartSplit(type.fields).filter((f) => f.key !== by?.key)
      : [];
  /** Another form keeps what was chosen, where that form can use it. */
  const reform = (form: ChartForm) => {
    const start = startingChart(type, form);
    if (!start) return;
    const kept: ChartSettings = {
      ...start,
      measure: chart.form === 'days' || form === 'days' ? start.measure : chart.measure,
      ...(chart.target === undefined ? {} : { target: chart.target }),
    };
    if (chart.by && form !== 'days' && chart.form !== 'days') {
      const same = { ...kept, by: chart.by };
      if (chartBy(form, type.fields).some((f) => f.key === chart.by!.field) && form !== 'bars')
        kept.by = same.by;
    }
    onChange(kept);
  };
  const patch = (more: Partial<ChartSettings>) => {
    const next = { ...chart, ...more };
    // What the change no longer allows is dropped rather than refused.
    if (
      next.split &&
      (next.split === next.by?.field ||
        (next.form === 'columns' && !['count', 'sum'].includes(next.measure.op)))
    )
      delete next.split;
    onChange(next);
  };
  const measures = type.fields.flatMap((f) =>
    measureOps(f).map((op) => ({ value: `${op}:${f.key}`, op, field: f })),
  );
  return (
    <>
      {types.length > 1 ? (
        <label className="field">
          <span>{m.chart_type()}</span>
          <select
            className="finp"
            value={chart.type}
            onChange={(e) => {
              const next = types.find((t) => t.id === e.target.value)!;
              onChange(startingChart(next, chart.form) ?? firstChart([next])!);
            }}
          >
            <TypeOptions structure={structure} types={types} />
          </select>
        </label>
      ) : null}
      <fieldset className="choice ch-forms">
        <legend>{m.chart_form()}</legend>
        {CHART_FORMS.filter((f) => forms.includes(f)).map((form) => (
          <label key={form} className={chart.form === form ? 'on' : ''}>
            <input
              type="radio"
              name="form"
              checked={chart.form === form}
              onChange={() => reform(form)}
            />
            <Sketch form={form} />
            <span>
              <b>{FORM_NAME[form]()}</b>
              <small>{FORM_FOR[form]()}</small>
            </span>
          </label>
        ))}
      </fieldset>
      {chart.form === 'progress' ? (
        <label className="field">
          <span>{m.chart_target()}</span>
          <input
            className="finp"
            type="number"
            min="0"
            step="any"
            required
            value={chart.target ?? ''}
            onChange={(e) => {
              const n = Number(e.target.value);
              const rest = { ...chart };
              delete rest.target;
              onChange(n > 0 ? { ...rest, target: n } : rest);
            }}
          />
        </label>
      ) : null}
      {chart.form === 'progress' ? (
        <LimitFields chart={chart} structure={structure} onChange={onChange} />
      ) : null}
      <details className="more-opts">
        <summary>{m.chart_more()}</summary>
        <label className="field">
          <span>{m.chart_measure()}</span>
          <select
            className="finp"
            value={chart.measure.field ? `${chart.measure.op}:${chart.measure.field}` : 'count'}
            onChange={(e) => {
              const [op, field] = e.target.value.split(':');
              patch({ measure: field ? { op: op as MeasureOp, field } : { op: 'count' } });
            }}
          >
            <option value="count">{m.chart_count()}</option>
            {measures.map((x) => (
              <option key={x.value} value={x.value}>
                {m.chart_measured({ op: OP_NAME[x.op](), field: x.field.label })}
              </option>
            ))}
          </select>
        </label>
        {spans.length ? (
          <label className="field">
            <span>{m.chart_by()}</span>
            <select
              className="finp"
              value={chart.by?.field ?? ''}
              onChange={(e) => {
                const field = spans.find((f) => f.key === e.target.value);
                if (field)
                  patch({
                    by: {
                      field: field.key,
                      ...(field.kind === 'date'
                        ? { step: chart.form === 'days' ? 'day' : (chart.by?.step ?? 'month') }
                        : {}),
                    },
                  });
                else {
                  const rest = { ...chart };
                  delete rest.by;
                  onChange(rest);
                }
              }}
            >
              {chart.form === 'figure' || chart.form === 'progress' ? (
                <option value="">{m.chart_no_date()}</option>
              ) : null}
              {spans.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {by?.kind === 'date' && chart.form !== 'days' ? (
          <label className="field">
            <span>{m.chart_step()}</span>
            <select
              className="finp"
              value={chart.by!.step ?? 'month'}
              onChange={(e) => patch({ by: { field: by.key, step: e.target.value as DateStep } })}
            >
              {DATE_STEPS.map((s) => (
                <option key={s} value={s}>
                  {STEP_NAME[s]()}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {chart.form === 'bars' && happenedOn(type.fields) ? (
          <label className="field">
            <span>{m.chart_during()}</span>
            <select
              className="finp"
              value={chart.during ?? ''}
              onChange={(e) => {
                const rest = omit(chart, 'during');
                onChange(e.target.value ? { ...rest, during: e.target.value as DateStep } : rest);
              }}
            >
              <option value="">{m.chart_during_all()}</option>
              {(['week', 'month', 'year'] as const).map((s) => (
                <option key={s} value={s}>
                  {DURING_NAME[s]()}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {splits.length ? (
          <label className="field">
            <span>{m.chart_split()}</span>
            <select
              className="finp"
              value={chart.split ?? ''}
              onChange={(e) => {
                const rest = { ...chart };
                delete rest.split;
                onChange(e.target.value ? { ...rest, split: e.target.value } : rest);
              }}
            >
              <option value="">{m.chart_no_split()}</option>
              {splits.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </details>
    </>
  );
}

const DURING_NAME = {
  week: m.chart_during_week,
  month: m.chart_during_month,
  year: m.chart_during_year,
};

/** A target that is not to be passed, and the list that says what is already planned (spec 138). */
function LimitFields({
  chart,
  structure,
  onChange,
}: Readonly<{
  chart: ChartSettings;
  structure: Structure;
  onChange: (chart: ChartSettings) => void;
}>) {
  const ahead = structure.types.flatMap((t) => {
    const amount = t.fields.find((f) => f.kind === 'money' || f.kind === 'number');
    const date = dateOf(t.fields);
    return t.id !== chart.type && amount && date
      ? [{ type: t, planned: { type: t.id, amount: amount.key, date: date.key } }]
      : [];
  });
  const { planned, ...without } = chart;
  const from = ahead.find((a) => a.type.id === planned?.type);
  const numbers = from?.type.fields.filter((f) => f.kind === 'number') ?? [];
  return (
    <>
      <label className="check">
        <input
          type="checkbox"
          checked={Boolean(chart.limit)}
          onChange={(e) => {
            const rest = omit(without, 'limit');
            onChange(e.target.checked ? { ...chart, limit: true } : rest);
          }}
        />
        {m.chart_limit()}
      </label>
      {chart.limit && ahead.length ? (
        <label className="field">
          <span>{m.chart_planned()}</span>
          <select
            className="finp"
            value={planned?.type ?? ''}
            onChange={(e) => {
              const next = ahead.find((a) => a.type.id === e.target.value);
              onChange(next ? { ...without, planned: next.planned } : without);
            }}
          >
            <option value="">{m.chart_planned_none()}</option>
            <TypeOptions structure={structure} types={ahead.map((a) => a.type)} />
          </select>
        </label>
      ) : null}
      {planned && numbers.length ? (
        <label className="field">
          <span>{m.chart_every()}</span>
          <select
            className="finp"
            value={planned.every ?? ''}
            onChange={(e) => {
              const once = omit(planned, 'every');
              onChange({
                ...without,
                planned: e.target.value ? { ...once, every: e.target.value } : once,
              });
            }}
          >
            <option value="">{m.chart_every_none()}</option>
            {numbers.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </>
  );
}

/** What each form looks like, small: chosen by eye before by name. */
function Sketch({ form }: Readonly<{ form: ChartForm }>) {
  const bars = (list: [number, number, number, number][]) =>
    list.map(([x, y, w, h], i) => <rect key={i} x={x} y={y} width={w} height={h} rx={0.8} />);
  return (
    <svg viewBox="0 0 40 26" aria-hidden="true">
      {form === 'figure' ? (
        <>
          <rect x="4" y="6" width="20" height="9" rx="1" />
          <rect x="4" y="19" width="12" height="2.5" rx="1" opacity=".45" />
        </>
      ) : form === 'line' ? (
        <path d="M3 20 12 13l7 4 9-10 9 3" fill="none" stroke="currentColor" strokeWidth="2.2" />
      ) : form === 'columns' ? (
        bars([
          [4, 14, 5, 9],
          [12, 8, 5, 15],
          [20, 11, 5, 12],
          [28, 4, 5, 19],
        ])
      ) : form === 'bars' ? (
        bars([
          [4, 3, 32, 4],
          [4, 11, 21, 4],
          [4, 19, 11, 4],
        ])
      ) : form === 'days' ? (
        Array.from({ length: 28 }, (_, i) => (
          <rect
            key={i}
            x={4 + (i % 7) * 4.8}
            y={3 + Math.floor(i / 7) * 5.2}
            width="3.6"
            height="3.6"
            rx=".6"
            opacity={[1, 0.3, 0.6, 0.15, 0.8][(i * 3) % 5]}
          />
        ))
      ) : (
        <>
          <rect x="4" y="10" width="32" height="6" rx="1" opacity=".25" />
          <rect x="4" y="10" width="19" height="6" rx="1" />
          <rect x="27" y="7" width="1.8" height="12" />
        </>
      )}
    </svg>
  );
}
