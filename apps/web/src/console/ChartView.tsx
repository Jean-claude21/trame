import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  addDays,
  chartOf,
  chartProblem,
  DAY_WEEKS,
  ticksOf,
  type ChartData,
  type ChartPoint,
  type ChartSettings,
  type Names,
} from '@trame/contracts';
import { Icon } from '@trame/design';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { canApply, type Entry, type Field, type Type } from './api.ts';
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
  tickText,
} from './chartText.ts';
import { useConsole } from './context.tsx';
import { formatDate, formatWhen, titleOf } from './format.ts';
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
}
/** The colour of a series: its place, never its rank; what is gathered is grey. */
const colour = (data: ChartData, i: number) =>
  data.series[i]?.folded ? 'var(--text-3)' : `var(--c${(i % 8) + 1})`;

function useWidth(): { box: RefObject<HTMLDivElement | null>; width: number } {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const watch = new ResizeObserver(([entry]) => setWidth(Math.floor(entry!.contentRect.width)));
    watch.observe(box);
    return () => watch.disconnect();
  }, []);
  return { box: ref, width };
}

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
}: Readonly<{
  chart: ChartSettings | undefined;
  type: Type | undefined;
  entries: Entry[];
  names: Names;
  name: string;
  viewId: string;
}>) {
  const { space } = useConsole();
  const [picked, setPicked] = useState<Picked | null>(null);
  const today = iso(new Date());
  const sound = chart && type && !chartProblem(type.fields, chart);
  const mine = useMemo(() => entries.filter((e) => e.typeId === type?.id), [entries, type]);
  const data = useMemo(
    () => (sound ? chartOf(chart, type.fields, mine, today, { names, locale: getLocale() }) : null),
    [sound, chart, type, mine, today, names],
  );
  if (!data || !chart || !type)
    return (
      <div className="empty">
        <p>{m.chart_gone()}</p>
        {canApply(space.role) ? (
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
  const drawn: Drawn = { data, chart, type, measured, names, onPick: setPicked };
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
          <span className="muted">{measureName(chart, type)}</span>
          {data.series.length > 1 ? (
            <ul className="ch-legend">
              {data.series.map((s, i) => (
                <li key={i}>
                  <i style={{ background: colour(data, i) }} />
                  {s.folded
                    ? m.chart_others({ count: s.folded })
                    : pointText(fieldOf(type, chart.split)!, s, names)}
                </li>
              ))}
            </ul>
          ) : null}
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
        <Plot {...drawn} by={by!} />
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

function Figure({ data, chart, type, measured, onPick }: Drawn) {
  const { total, previous } = data;
  const name = periodName(data, fieldOf(type, chart.by?.field)) || m.chart_total();
  const change =
    previous && previous.n && total.n !== null
      ? (total.n - previous.n) / Math.abs(previous.n)
      : null;
  return (
    <div className="ch-one">
      <small>
        {measureName(chart, type)}
        {data.span ? ` · ${name}` : ''}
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
                  {m.chart_change({ change: changeText(change), date: formatDate(previous.to) })}
                </b>
              )}
              <span>
                {m.chart_before_same({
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
        {measureName(chart, type)}
        {data.span ? ` · ${name}` : ''}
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
  const most = Math.max(...data.points.map((p) => Math.abs(p.n ?? 0)), 0) || 1;
  // A share means something when the parts make the whole.
  const whole =
    ['count', 'sum'].includes(chart.measure.op) &&
    !('multiple' in by && by.multiple) &&
    data.points.every((p) => (p.n ?? 0) >= 0)
      ? data.total.n
      : null;
  return (
    <div className="ch-bars">
      {data.points.map((p, i) => {
        const name = pointText(by, p, names);
        return (
          <button
            type="button"
            className={`br${p.folded ? ' rest' : ''}`}
            key={i}
            disabled={!p.ids.length}
            aria-label={m.chart_open_entries({ name: `${name}, ${measuredText(measured, p)}` })}
            onClick={() => onPick({ name, ids: p.ids })}
          >
            <span className="nm">{name}</span>
            <span className="tr">
              <i style={{ width: p.n ? `max(2px, ${(Math.abs(p.n) / most) * 100}%)` : 0 }} />
            </span>
            <span className="num">{measuredText(measured, p)}</span>
            <small className="num">{whole ? shareText((p.n ?? 0) / whole) : ''}</small>
          </button>
        );
      })}
    </div>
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

const HEIGHT = 230;
const FOOT = 24;
const HEAD = 18;

/** Columns or lines over a date or a set of values, on one axis that holds zero. */
function Plot({ data, chart, type, measured, names, by, onPick }: Drawn & { by: Field }) {
  const { box, width } = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const { points, series } = data;
  const line = chart.form === 'line';
  const split = fieldOf(type, chart.split);
  // Layers of a column add up, up and down apart; lines stand on their own.
  const ups = (p: ChartPoint) => p.parts.reduce((s, x) => s + Math.max(0, x.n ?? 0), 0);
  const downs = (p: ChartPoint) => p.parts.reduce((s, x) => s + Math.min(0, x.n ?? 0), 0);
  const values = points.flatMap((p) =>
    !series.length ? [p.n ?? 0] : line ? p.parts.map((x) => x.n ?? 0) : [ups(p), downs(p)],
  );
  const ticks = ticksOf(Math.min(...values), Math.max(...values));
  const [low, high] = [ticks[0]!, ticks.at(-1)!];
  const labels = ticks.map((t) => tickText(t, Math.max(Math.abs(low), high)));
  const left = Math.max(...labels.map((l) => l.length)) * 7 + 10;
  const inner = Math.max(0, width - left - 6);
  const band = inner / points.length;
  const y = (n: number) => HEAD + ((high - n) / (high - low)) * (HEIGHT - HEAD - FOOT);
  const x = (i: number) => left + band * (i + 0.5);
  const axis = points.map((p, i) =>
    p.by && !p.folded ? shortSpan(String(p.value), p.by, i === 0) : pointText(by, p, names),
  );
  const every = Math.max(1, Math.ceil(56 / band));
  const cut = (s: string) => {
    const most = Math.max(3, Math.floor((band * every) / 6.6));
    if (s.length <= most) return s;
    return `${s.slice(0, most - 1)}…`;
  };
  const wide = Math.max(2, Math.min(24, band * 0.66));
  const direct = !line && !series.length && points.length <= 12 && band >= 46;
  const hover = at === null ? null : points[at];
  const paths = (values: (number | null)[]) => {
    const runs: [number, number][][] = [];
    values.forEach((n, i) => {
      if (n === null) return;
      if (values[i - 1] === null || i === 0 || !runs.length) runs.push([]);
      runs.at(-1)!.push([x(i), y(n)]);
    });
    return runs;
  };
  const drawLine = (values: (number | null)[], stroke: string, key: number, wash: boolean) => {
    const runs = paths(values);
    const end = runs.at(-1)?.at(-1);
    return (
      <g key={key}>
        {runs.map((run, i) => (
          <g key={i}>
            {wash && run.length > 1 ? (
              <path
                d={`M${run[0]![0]},${y(0)}L${run.map((q) => q.join(',')).join('L')}L${run.at(-1)![0]},${y(0)}Z`}
                fill={stroke}
                opacity={0.1}
              />
            ) : null}
            <path
              d={`M${run.map((q) => q.join(',')).join('L')}`}
              fill="none"
              stroke={stroke}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {run.length === 1 ? (
              <circle cx={run[0]![0]} cy={run[0]![1]} r={4} fill={stroke} />
            ) : null}
          </g>
        ))}
        {end ? <circle cx={end[0]} cy={end[1]} r={4} fill={stroke} className="ring" /> : null}
      </g>
    );
  };
  return (
    <div className="ch-plot" ref={box} onMouseLeave={() => setAt(null)}>
      {width ? (
        <svg width={width} height={HEIGHT} aria-hidden="true">
          {ticks.map((t, i) => (
            <g key={t}>
              <line
                x1={left}
                x2={width}
                y1={y(t)}
                y2={y(t)}
                className={t === 0 ? 'zero' : 'rule'}
              />
              <text x={left - 8} y={y(t) + 4} textAnchor="end">
                {labels[i]}
              </text>
            </g>
          ))}
          {at === null ? null : line ? (
            <line x1={x(at)} x2={x(at)} y1={HEAD} y2={HEIGHT - FOOT} className="cross" />
          ) : (
            <rect
              x={x(at) - band / 2}
              y={HEAD}
              width={band}
              height={HEIGHT - HEAD - FOOT}
              className="under"
            />
          )}
          {line
            ? series.length
              ? series.map((_, s) =>
                  drawLine(
                    points.map((p) => p.parts[s]!.n),
                    colour(data, s),
                    s,
                    false,
                  ),
                )
              : drawLine(
                  points.map((p) => p.n),
                  'var(--c1)',
                  0,
                  low === 0,
                )
            : points.map((p, i) => {
                const layers = series.length ? p.parts : [p];
                let [up, down] = [0, 0];
                return (
                  <g key={i}>
                    {layers.map((part, s) => {
                      const n = part.n ?? 0;
                      if (!n) return null;
                      const from = n > 0 ? up : down;
                      if (n > 0) up += n;
                      else down += n;
                      const [a, b] = [y(from), y(from + n)];
                      // A gap of the surface's colour parts the layers.
                      const gap = from === 0 ? 0 : 2;
                      const height = Math.max(1, Math.abs(a - b) - gap);
                      return (
                        <rect
                          key={s}
                          x={x(i) - wide / 2}
                          width={wide}
                          y={n > 0 ? b : a + gap}
                          height={height}
                          rx={1.5}
                          fill={series.length ? colour(data, s) : 'var(--c1)'}
                        />
                      );
                    })}
                    {direct && p.n ? (
                      <text
                        x={x(i)}
                        y={p.n > 0 ? y(p.n) - 6 : y(p.n) + 14}
                        textAnchor="middle"
                        className="on"
                      >
                        {tickText(p.n, Math.max(Math.abs(low), high))}
                      </text>
                    ) : null}
                  </g>
                );
              })}
          {axis.map((label, i) =>
            i % every === 0 ? (
              <text
                key={i}
                x={x(i)}
                y={HEIGHT - 6}
                textAnchor={i === 0 && line && band < 40 ? 'start' : 'middle'}
              >
                {cut(label)}
              </text>
            ) : null,
          )}
          {points.map((p, i) => (
            <rect
              key={i}
              x={x(i) - band / 2}
              y={0}
              width={band}
              height={HEIGHT}
              fill="transparent"
              style={{ cursor: p.ids.length ? 'pointer' : 'default' }}
              onMouseEnter={() => setAt(i)}
              onClick={() => p.ids.length && onPick({ name: pointText(by, p, names), ids: p.ids })}
            />
          ))}
        </svg>
      ) : (
        <div style={{ height: HEIGHT }} />
      )}
      {hover && at !== null ? (
        <Tip x={x(at)} width={width}>
          <b>{pointText(by, hover, names)}</b>
          {series.map((s, i) =>
            hover.parts[i]!.ids.length ? (
              <span key={i}>
                <i style={{ background: colour(data, i) }} />
                {pointText(split!, s, names)}
                <em className="num">{measuredText(measured, hover.parts[i]!)}</em>
              </span>
            ) : null,
          )}
          <span>
            {series.length ? m.chart_total() : null}
            <em className="num">{measuredText(measured, hover)}</em>
          </span>
        </Tip>
      ) : null}
    </div>
  );
}

function Tip({ x, width, children }: Readonly<{ x: number; width: number; children: ReactNode }>) {
  const right = x > width / 2;
  const style: CSSProperties = right ? { right: width - x + 14 } : { left: x + 14 };
  return (
    <div className="ch-tip" style={style} aria-hidden="true">
      {children}
    </div>
  );
}
