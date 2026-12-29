import { useMemo, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  addDays,
  chartOf,
  chartProblem,
  periodSpan,
  DAY_WEEKS,
  type ChartData,
  type ChartPoint,
  type ChartSettings,
  type Names,
  type Period,
} from '@trame/contracts';
import { Icon } from '@trame/design';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { canShape, type Entry, type Field, type Type } from './api.ts';
import {
  changeText,
  fieldOf,
  FORM_NAME,
  measuredText,
  measureName,
  numberText,
  pointText,
  shareText,
  shortSpan,
} from './chartText.ts';
import { useConsole } from './context.tsx';
import { PERIOD_NAME } from './dashText.ts';
import { formatDate, formatWhen, titleOf } from './format.ts';
import { HBars, Legend, Plot } from './plots.tsx';
import { dateField } from './views.ts';
import { iso } from './time.ts';

/** What a mark stands for, once chosen: its name and the entries it counts. */
interface Picked {
  name: string;
  ids: string[];
}
type Pick = (picked: Picked) => void;
interface Drawn {
  data: ChartData;
  chart: ChartSettings;
  type: Type;
  measured: Field | undefined;
  names: Names;
  onPick: Pick;
  /** The days asked for the whole dashboard (spec 088). */
  period?: Period | undefined;
}
/** The colour of a series: its place, never its rank; what is gathered is grey. */
const colour = (data: ChartData, i: number) =>
  data.series[i]?.folded ? 'var(--text-3)' : `var(--c${(i % 8) + 1})`;

/**
 * A collection drawn (spec 042): the form its settings say, what is left out, the entries behind a
 * mark, and the figures in a table. `entries` are those its view keeps.
 */
export function ChartView({
  chart,
  type,
  entries,
  names,
  name,
  viewId,
  period,
}: Readonly<{
  chart: ChartSettings | undefined;
  type: Type | undefined;
  entries: Entry[];
  names: Names;
  name: string;
  viewId: string;
  period?: Period | undefined;
}>) {
  const { space } = useConsole();
  const [picked, setPicked] = useState<Picked | null>(null);
  const today = iso(new Date());
  const sound = chart && type && !chartProblem(type.fields, chart);
  const mine = useMemo(() => entries.filter((e) => e.typeId === type?.id), [entries, type]);
  const data = useMemo(
    () =>
      sound
        ? chartOf(chart, type.fields, mine, today, {
            names,
            locale: getLocale(),
            period: period && periodSpan(period, today),
          })
        : null,
    [sound, chart, type, mine, today, names, period],
  );
  if (!data || !chart || !type)
    return (
      <div className="empty">
        <p>{m.chart_gone()}</p>
        {canShape(space) ? (
          <Link
            className="btn sm"
            to="."
            search={(p: Record<string, unknown>) => ({ ...p, add: `view:${viewId}`, e: undefined })}
          >
            <Icon name="i-pen" />
            {m.chart_fix()}
          </Link>
        ) : null}
      </div>
    );
  const measured = fieldOf(type, chart.measure.field);
  const by = fieldOf(type, chart.by?.field);
  const drawn: Drawn = { data, chart, type, measured, names, onPick: setPicked, period };
  const single = chart.form === 'figure' || chart.form === 'progress';
  return (
    <figure
      className={`chart f-${chart.form}`}
      aria-label={m.chart_label({
        name,
        form: FORM_NAME[chart.form](),
        measure: measureName(chart, type),
      })}
    >
      {single ? null : (
        <div className="ch-top">
          <span className="muted ch-what">{measureName(chart, type)}</span>
          <Legend
            of={data.series.map((s, i) => ({
              name: s.folded
                ? m.chart_others({ count: s.folded })
                : pointText(fieldOf(type, chart.split)!, s, names),
              colour: colour(data, i),
            }))}
          />
        </div>
      )}
      {data.currencies.length ? (
        <p className="ch-note warnc">{m.chart_currencies({ list: data.currencies.join(', ') })}</p>
      ) : chart.form === 'figure' ? (
        <Figure {...drawn} />
      ) : chart.form === 'progress' ? (
        <Progress {...drawn} />
      ) : !data.points.length ? (
        <div className="empty">{m.chart_empty()}</div>
      ) : chart.form === 'bars' ? (
        <Bars {...drawn} by={by!} />
      ) : chart.form === 'days' ? (
        <Days {...drawn} />
      ) : (
        <Plotted {...drawn} by={by!} />
      )}
      {(
        [
          [data.undated, m.chart_undated],
          [data.before, m.chart_before],
        ] as const
      ).map(([ids, say]) =>
        ids.length ? (
          <button
            key={say.name}
            type="button"
            className="ch-note"
            onClick={() => setPicked({ name: say({ count: ids.length }), ids })}
          >
            {say({ count: ids.length })}
          </button>
        ) : null,
      )}
      {picked ? (
        <PickedList picked={picked} type={type} entries={mine} onClose={() => setPicked(null)} />
      ) : null}
      {!single && data.points.length && !data.currencies.length ? (
        <Figures {...drawn} by={by!} />
      ) : null}
    </figure>
  );
}

function PickedList({
  picked,
  type,
  entries,
  onClose,
}: Readonly<{ picked: Picked; type: Type; entries: Entry[]; onClose: () => void }>) {
  const navigate = useNavigate();
  const ids = new Set(picked.ids);
  const date = dateField(type);
  const when = (e: Entry) => String((date && e.values[date.key]) ?? '');
  // Latest first, as a statement reads.
  const rows = entries.filter((e) => ids.has(e.id)).sort((a, b) => when(b).localeCompare(when(a)));
  return (
    <section className="ch-picked" aria-live="polite">
      <div className="ch-picked-h">
        <b>{picked.name}</b>
        <span className="muted">{m.entries_count({ count: rows.length })}</span>
        <button
          className="iconbtn"
          type="button"
          aria-label={m.chart_pick_close()}
          title={m.chart_pick_close()}
          onClick={onClose}
        >
          <Icon name="i-x" />
        </button>
      </div>
      <ul>
        {rows.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              className="lh-entry"
              onClick={() =>
                void navigate({
                  to: '.',
                  search: (p: Record<string, unknown>) => ({ ...p, e: e.id, add: undefined }),
                })
              }
            >
              <span className="lh-t">{titleOf(e)}</span>
              {date && e.values[date.key] ? (
                <small className="num">{formatWhen(String(e.values[date.key]))}</small>
              ) : null}
              <Icon name="i-chev" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The same figures in a table: what a screen reader and a keyboard use. */
function Figures({ data, chart, type, measured, names, by, onPick }: Drawn & { by: Field }) {
  const split = fieldOf(type, chart.split);
  const rows = data.points.filter((p) => p.ids.length || chart.form !== 'days');
  return (
    <details className="ch-figs">
      <summary>{m.chart_figures()}</summary>
      <div className="grid-scroll">
        <table className="figs">
          <thead>
            <tr>
              <th>{by.label}</th>
              {data.series.map((s, i) => (
                <th key={i} className="r">
                  {pointText(split!, s, names)}
                </th>
              ))}
              <th className="r">
                {data.series.length ? m.chart_total() : measureName(chart, type)}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p, i) => {
              const name = pointText(by, p, names);
              return (
                <tr key={i}>
                  <td>
                    {p.ids.length ? (
                      <button
                        type="button"
                        className="lk"
                        aria-label={m.chart_open_entries({ name })}
                        onClick={() => onPick({ name, ids: p.ids })}
                      >
                        {name}
                      </button>
                    ) : (
                      name
                    )}
                  </td>
                  {p.parts.map((x, j) => (
                    <td key={j} className="num r">
                      {measuredText(measured, x)}
                    </td>
                  ))}
                  <td className="num r">{measuredText(measured, p)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

const periodName = (data: ChartData, by: Field | undefined) =>
  data.span && by ? pointText(by, { value: startOf(data), by: data.span.step }, {}) : '';
const startOf = (data: ChartData) => data.span!.from;

function Figure({ data, chart, type, measured, onPick, period }: Drawn) {
  const { total, previous } = data;
  // The days asked for the whole dashboard, else the span its own date gives.
  const asked = period && data.span ? PERIOD_NAME[period]() : '';
  const name = asked || periodName(data, fieldOf(type, chart.by?.field)) || m.chart_total();
  const change =
    previous && previous.n && total.n !== null
      ? (total.n - previous.n) / Math.abs(previous.n)
      : null;
  return (
    <div className="ch-one">
      <small>
        <span className="ch-what">
          {measureName(chart, type)}
          {data.span ? ' · ' : ''}
        </span>
        {data.span ? name : ''}
      </small>
      <button
        type="button"
        className="ch-big"
        aria-label={m.chart_open_entries({ name: `${name}, ${measuredText(measured, total)}` })}
        onClick={() => onPick({ name, ids: total.ids })}
      >
        {measuredText(measured, total)}
      </button>
      {previous ? (
        <p className="muted">
          {previous.ids.length ? (
            <>
              {change === null ? null : (
                <b>
                  {asked
                    ? m.dash_change_before({ change: changeText(change) })
                    : m.chart_change({
                        change: changeText(change),
                        date: formatDate(previous.to),
                      })}
                </b>
              )}
              <span>
                {asked
                  ? m.dash_value_before({ value: measuredText(measured, previous) })
                  : m.chart_before_same({
                      value: measuredText(measured, previous),
                      date: formatDate(previous.to),
                    })}
              </span>
            </>
          ) : (
            m.chart_none_before()
          )}
        </p>
      ) : null}
    </div>
  );
}

function Progress({ data, chart, type, measured, onPick }: Drawn) {
  const target = data.target ?? 1;
  const n = data.total.n ?? 0;
  const share = Math.max(0, n / target);
  const pace = data.pace === undefined ? null : data.pace * target;
  const name = periodName(data, fieldOf(type, chart.by?.field)) || m.chart_total();
  return (
    <div className="ch-one">
      <small>
        <span className="ch-what">
          {measureName(chart, type)}
          {data.span ? ' · ' : ''}
        </span>
        {data.span ? name : ''}
      </small>
      <span className="ch-line">
        <button
          type="button"
          className="ch-big"
          aria-label={m.chart_open_entries({
            name: `${name}, ${measuredText(measured, data.total)}`,
          })}
          onClick={() => onPick({ name, ids: data.total.ids })}
        >
          {measuredText(measured, data.total)}
        </button>
        <span className="muted">
          {m.chart_of({ target: numberText(measured, target) })} · {shareText(share)}
        </span>
      </span>
      <span
        className="ch-prog"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={Math.min(n, target)}
        aria-label={measureName(chart, type)}
      >
        <i style={{ width: `${Math.min(1, share) * 100}%` }} />
        {data.pace !== undefined && share < 1 ? (
          <b style={{ left: `${data.pace * 100}%` }} aria-hidden="true" />
        ) : null}
      </span>
      <p className="muted">
        {share >= 1
          ? m.chart_reached({ over: numberText(measured, n - target) })
          : pace === null
            ? null
            : (n >= pace ? m.chart_ahead : m.chart_behind)({
                gap: numberText(measured, Math.abs(n - pace)),
                pace: numberText(measured, pace),
              })}
      </p>
    </div>
  );
}

function Bars({ data, chart, measured, names, by, onPick }: Drawn & { by: Field }) {
  // A share means something when the parts make the whole.
  const whole =
    ['count', 'sum'].includes(chart.measure.op) &&
    !('multiple' in by && by.multiple) &&
    data.points.every((p) => (p.n ?? 0) >= 0)
      ? data.total.n
      : null;
  return (
    <HBars
      notes="end"
      rows={data.points.map((p) => {
        const name = pointText(by, p, names);
        const text = measuredText(measured, p);
        return {
          name,
          note: whole ? shareText((p.n ?? 0) / whole) : '',
          bars: [{ n: p.n, text, colour: p.folded ? 'var(--text-3)' : 'var(--c1)' }],
          touch: {
            disabled: !p.ids.length,
            'aria-label': m.chart_open_entries({ name: `${name}, ${text}` }),
            onClick: () => onPick({ name, ids: p.ids }),
          },
        };
      })}
    />
  );
}

/** Twenty-six weeks, a square per day: the darker, the more. */
function Days({ data, measured, onPick }: Drawn) {
  const today = iso(new Date());
  const byDay = new Map(data.points.map((p) => [String(p.value), p]));
  const most = Math.max(...data.points.map((p) => p.n ?? 0), 0) || 1;
  const level = (p: ChartPoint | undefined) =>
    p?.ids.length ? Math.max(1, Math.ceil(((p.n ?? 0) / most) * 4)) : 0;
  const weeks = Array.from({ length: DAY_WEEKS }, (_, w) => addDays(data.span!.from, w * 7));
  const tag = getLocale() === 'fr' ? 'fr-FR' : 'en-GB';
  const month = (d: string) =>
    new Date(`${d}T00:00:00Z`).toLocaleDateString(tag, { month: 'short', timeZone: 'UTC' });
  return (
    <div className="ch-days">
      <div className="dg-months" aria-hidden="true">
        {weeks.map((w, i) => (
          <span key={w}>
            {i > 0 && w.slice(0, 7) !== weeks[i - 1]!.slice(0, 7) && i < DAY_WEEKS - 1
              ? month(w)
              : ''}
          </span>
        ))}
      </div>
      <div
        className="dg"
        role="img"
        aria-label={m.chart_days_active({ count: data.points.length })}
      >
        {weeks.flatMap((w) =>
          Array.from({ length: 7 }, (_, i) => {
            const day = addDays(w, i);
            const p = byDay.get(day);
            if (day > today) return <span key={day} className="day-c gone" />;
            const say = `${formatDate(day)} · ${p ? measuredText(measured, p) : 0}`;
            return (
              <button
                key={day}
                type="button"
                tabIndex={-1}
                title={say}
                disabled={!p}
                className={`day-c l${level(p)}${day === today ? ' now' : ''}`}
                onClick={() => p && onPick({ name: formatDate(day), ids: p.ids })}
              />
            );
          }),
        )}
      </div>
      <div className="dg-foot muted">
        <span>{m.chart_days_active({ count: data.points.length })}</span>
        <span className="dg-key" aria-hidden="true">
          {m.chart_less()}
          {[0, 1, 2, 3, 4].map((l) => (
            <i key={l} className={`day-c l${l}`} />
          ))}
          {m.chart_more_of()}
        </span>
      </div>
    </div>
  );
}

/** Columns or lines over a date or a set of values. */
function Plotted({ data, chart, type, measured, names, by, onPick }: Drawn & { by: Field }) {
  const { points, series } = data;
  const split = fieldOf(type, chart.split);
  return (
    <Plot
      line={chart.form === 'line'}
      colours={series.length ? series.map((_, i) => colour(data, i)) : ['var(--c1)']}
      rows={points.map((p, i) => ({
        axis:
          p.by && !p.folded ? shortSpan(String(p.value), p.by, i === 0) : pointText(by, p, names),
        values: series.length ? p.parts.map((x) => x.n) : [p.n],
        onPick: p.ids.length
          ? () => onPick({ name: pointText(by, p, names), ids: p.ids })
          : undefined,
      }))}
      tip={(at) => (
        <>
          <b>{pointText(by, points[at]!, names)}</b>
          {series.map((s, i) =>
            points[at]!.parts[i]!.ids.length ? (
              <span key={i}>
                <i style={{ background: colour(data, i) }} />
                {pointText(split!, s, names)}
                <em className="num">{measuredText(measured, points[at]!.parts[i]!)}</em>
              </span>
            ) : null,
          )}
          <span>
            {series.length ? m.chart_total() : null}
            <em className="num">{measuredText(measured, points[at]!)}</em>
          </span>
        </>
      )}
    />
  );
}
