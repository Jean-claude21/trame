import { useNavigate } from '@tanstack/react-router';
import {
  type ChartData,
  type ChartSettings,
  type Names,
  type Period,
  type ChartPoint,
  DAY_WEEKS,
  addDays,
  inWhole,
  leftUnder,
  type Ahead,
  type Look,
} from '@trame/contracts';
import { Icon } from '@trame/design';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import type { Type, Field, Entry } from '@/shared/data/shapes.ts';
import {
  fieldOf,
  pointText,
  measureName,
  measuredText,
  changeText,
  shareText,
  numberText,
  wholeText,
  shortSpan,
} from './chartText.ts';
import { PERIOD_NAME } from './dashboard/dashText.ts';
import { titleOf, formatWhen, formatDate, longDay } from '@/shared/words/format.ts';
import { HBars, Plot } from './plots.tsx';
import { Ring } from '@/shared/ui/Ring.tsx';
import { PartRing } from '@/shared/ui/PartRing.tsx';
import { dateField } from '@/shared/words/views.ts';
import { iso } from '@/shared/words/time.ts';
import { Mark } from '@/shared/words/looks.tsx';

/** What a mark stands for, once chosen: its name and the entries it counts. */
export interface Picked {
  name: string;
  ids: string[];
}
type Pick = (picked: Picked) => void;
export interface Drawn {
  data: ChartData;
  chart: ChartSettings;
  type: Type;
  measured: Field | undefined;
  names: Names;
  onPick: Pick;
  /** The days asked for the whole dashboard (spec 088). */
  period?: Period | undefined;
  /** What another list adds before the span ends. */
  ahead?: Ahead | null;
}
/** The colour of a series: its place, never its rank; what is gathered is grey. */
export const colour = (data: ChartData, i: number) =>
  data.series[i]?.folded ? 'var(--text-3)' : `var(--c${(i % 8) + 1})`;

export function PickedList({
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
export function Figures({ data, chart, type, measured, names, by, onPick }: Drawn & { by: Field }) {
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

export function Figure({ data, chart, type, measured, onPick, period }: Drawn) {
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

export function Progress(drawn: Drawn) {
  const { data, chart, type, measured, onPick } = drawn;
  if (chart.limit) return <Limit {...drawn} />;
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
      <button
        type="button"
        className="ch-ring"
        aria-label={m.chart_open_entries({
          name: `${name}, ${measuredText(measured, data.total)}`,
        })}
        onClick={() => onPick({ name, ids: data.total.ids })}
      >
        <Ring share={share} label={shareText(share)}>
          <b>{measuredText(measured, data.total)}</b>
          <small>{m.chart_of({ target: numberText(measured, target) })}</small>
          <small>{shareText(share)}</small>
        </Ring>
      </button>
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

/** Under a ceiling: what is spent, what is planned, what is left; the three make the whole. */
function Limit({ data, chart, type, measured, onPick, ahead }: Drawn) {
  const target = data.target ?? 1;
  const exact = leftUnder(chart, data.total.n ?? 0, ahead?.n ?? 0, iso(new Date()));
  const left = measured?.kind === 'money' ? inWhole(exact, target) : exact;
  const say = (n: number) => wholeText(measured, n);
  const own = { name: type.name, ids: data.total.ids };
  const planned = { name: m.limit_planned({ end: longDay(left.end) }), ids: ahead?.ids ?? [] };
  const rest = left.over || left.free;
  return (
    <div className="ch-one limit">
      <button
        type="button"
        className="ch-ring"
        aria-label={m.chart_open_entries({ name: `${own.name}, ${say(left.spent)}` })}
        onClick={() => onPick(own)}
      >
        <PartRing
          label={shareText(Math.max(0, left.spent / target))}
          parts={[
            { share: Math.max(0, left.spent / target), tone: 'ring-d' },
            { share: left.planned / target, tone: 'ring-s' },
          ]}
        >
          <b>{say(rest)}</b>
          <small>{left.over ? m.limit_over_n() : m.limit_free_n()}</small>
        </PartRing>
      </button>
      <dl className="ch-keys">
        <div className="k-d">
          <dt>{own.name}</dt>
          <dd>{say(left.spent)}</dd>
        </div>
        {planned.ids.length ? (
          <div className="k-s">
            <dt>
              <button type="button" className="lk" onClick={() => onPick(planned)}>
                {planned.name}
              </button>
            </dt>
            <dd>{say(left.planned)}</dd>
          </div>
        ) : null}
        <div className={left.over ? 'k-o' : 'k-l'}>
          <dt>{left.over ? m.limit_over() : m.limit_free()}</dt>
          <dd>{say(rest)}</dd>
        </div>
      </dl>
    </div>
  );
}

export function Bars({
  data,
  chart,
  measured,
  names,
  by,
  onPick,
  looks,
}: Drawn & { by: Field; looks?: Record<string, Look> | null | undefined }) {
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
        // Beside its picture, a bar says its amount at a glance: no cents, no share.
        const text = looks && p.n !== null ? wholeText(measured, p.n) : measuredText(measured, p);
        return {
          name,
          mark: looks ? <OptionMark look={p.folded ? undefined : looks[String(p.value)]} /> : null,
          note: whole && !looks ? shareText((p.n ?? 0) / whole) : '',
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

const OptionMark = ({ look }: Readonly<{ look: Look | undefined }>) => (
  <Mark size="small" plain="i-more" worn={{ icon: look?.icons[0], hue: look?.hue ?? undefined }} />
);

/** Twenty-six weeks, a square per day: the darker, the more. */
export function Days({ data, measured, onPick }: Drawn) {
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
export function Plotted({ data, chart, type, measured, names, by, onPick }: Drawn & { by: Field }) {
  const { points, series } = data;
  const split = fieldOf(type, chart.split);
  return (
    <Plot
      line={chart.form === 'line'}
      say={(n) => wholeText(measured, n)}
      now={points.every((p) => p.by && !p.folded)}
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
