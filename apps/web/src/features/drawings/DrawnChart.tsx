import type { CSSProperties } from 'react';
import { chartRows, type Visual } from '@trame/contracts';
import { formatNumber } from '@/shared/words/format.ts';
import { part } from '@/shared/ui/part.ts';
import { HBars, Legend, Plot } from '@/features/views/index.ts';
import * as m from '@/paraglide/messages.js';

type Drawn = Extract<Visual, { kind: 'chart' }>;
type Value = number | null;

/** Values of one chart line up: the same decimals for all, two when they are money. */
const amounts = (d: Drawn) => {
  const known = chartRows(d).rows.flatMap((r) => r.values.filter((v) => v !== null));
  const most = Math.max(0, ...known.map((v) => (String(v).split('.')[1] ?? '').length));
  const decimals = most && /\p{Sc}/u.test(d.unit ?? '') ? 2 : Math.min(2, most);
  return (n: Value) =>
    n === null
      ? m.chart_unknown()
      : `${formatNumber(n, { decimals })}${d.unit ? ` ${d.unit}` : ''}`;
};
const percent = (n: number) => `${formatNumber(Math.round(n * 10) / 10)} %`;
/** A series keeps its colour by its place. What was before is grey: now is what one reads. */
const colour = (d: Drawn, i: number) =>
  d.compare && d.series?.length === 2
    ? i
      ? 'var(--c1)'
      : 'var(--text-3)'
    : (d.series?.length ?? 0) > 1
      ? `var(--c${i + 1})`
      : 'var(--c1)';
/** From before to now, as a sign and a percentage; from nothing, only the amount. */
const change = ([before, now]: Value[], amount: (n: Value) => string) => {
  if (before == null || now == null) return '';
  const gap = now - before;
  const sign = ['−', '', '+'][Math.sign(gap) + 1];
  return `${sign}${before ? percent((Math.abs(gap) / Math.abs(before)) * 100) : amount(Math.abs(gap))}`;
};

/** Numbers drawn (specs 049, 055): bars, a line when the order is time, or the parts of a whole. */
export function Chart({ d }: Readonly<{ d: Drawn }>) {
  if (d.form === 'share') return <Share d={d} />;
  return d.form === 'line' && d.points.length > 2 ? <Lines d={d} /> : <Bars d={d} />;
}

/** The series, named; none when there is only one. */
const legend = (d: Drawn, values?: Value[]) =>
  (d.series ?? []).map((name, i) => ({
    name,
    colour: colour(d, i),
    ...(values ? { value: amounts(d)(values[i] ?? null) } : {}),
  }));

function Bars({ d }: Readonly<{ d: Drawn }>) {
  const amount = amounts(d);
  const { series, rows } = chartRows(d);
  return (
    <>
      <Legend of={legend(d)} />
      <HBars
        notes="under"
        rows={rows.map((r) => ({
          name: r.label,
          ...(d.compare && series.length === 2 ? { note: change(r.values, amount) } : {}),
          bars: r.values.map((n, s) => ({
            n,
            text: amount(n),
            colour: colour(d, s),
            ...(series.length > 1 ? { of: series[s]! } : {}),
          })),
          touch: part(r.label),
        }))}
      />
    </>
  );
}

function Lines({ d }: Readonly<{ d: Drawn }>) {
  const amount = amounts(d);
  const { series, rows } = chartRows(d);
  const many = series.length > 1;
  return (
    <>
      {/* The last values stand in the legend: what one looks for first. */}
      <Legend of={legend(d, rows.at(-1)!.values)} />
      <Plot
        line
        colours={rows[0]!.values.map((_, s) => colour(d, s))}
        rows={rows.map((r) => ({ axis: r.label, values: r.values }))}
        tip={(at) => (
          <>
            <b>{rows[at]!.label}</b>
            {rows[at]!.values.map((n, s) => (
              <span key={s}>
                {many ? <i style={{ background: colour(d, s) }} /> : null}
                {many ? series[s] : null}
                <em className="num">{amount(n)}</em>
              </span>
            ))}
            {d.compare && series.length === 2 ? (
              <span>
                <em className="num">{change(rows[at]!.values, amount)}</em>
              </span>
            ) : null}
          </>
        )}
      />
      <table className="sr">
        {many ? (
          <thead>
            <tr>
              <td />
              {series.map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <th>{r.label}</th>
              {r.values.map((v, s) => (
                <td key={s}>{amount(v)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

/** Parts one can still tell apart; the smallest are gathered in one, said as such. */
const MOST_PARTS = 8;
function Share({ d }: Readonly<{ d: Drawn }>) {
  const amount = amounts(d);
  const all = chartRows(d).rows.map((r) => ({ label: r.label, value: r.values[0] ?? 0 }));
  const total = all.reduce((n, p) => n + p.value, 0);
  const few = all.length > MOST_PARTS;
  const large = few
    ? new Set([...all].sort((a, b) => b.value - a.value).slice(0, MOST_PARTS - 1))
    : null;
  const parts = [
    ...all
      .filter((p) => !large || large.has(p))
      .map((p, i) => ({ ...p, colour: `var(--c${i + 1})` })),
    ...(large
      ? [
          {
            label: m.chart_others({ count: all.length - large.size }),
            value: all.filter((p) => !large.has(p)).reduce((n, p) => n + p.value, 0),
            colour: 'var(--text-3)',
          },
        ]
      : []),
  ];
  return (
    <div className="vshare">
      <div className="bar" aria-hidden="true">
        {parts.map((p, i) => (
          <i key={i} style={{ flexGrow: p.value / total, background: p.colour } as CSSProperties} />
        ))}
      </div>
      <ul>
        {parts.map((p, i) => (
          <li key={i} {...part(p.label)}>
            <i style={{ background: p.colour }} />
            <span>{p.label}</span>
            <span className="num">{amount(p.value)}</span>
            <b className="num">{percent((p.value / total) * 100)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
