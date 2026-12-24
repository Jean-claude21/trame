import { useState, type CSSProperties } from 'react';
import { chartRows, type Visual } from '@trame/contracts';
import { formatNumber } from './format.ts';
import { part } from './part.ts';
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
      : 'var(--acc-fill)';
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

function Legend({ d, said }: Readonly<{ d: Drawn; said?: Value[] }>) {
  const amount = amounts(d);
  return (
    <ul className="ch-legend">
      {d.series!.map((name, i) => (
        <li key={i}>
          <i style={{ background: colour(d, i) }} />
          {name}
          {said ? <b className="num">{amount(said[i] ?? null)}</b> : null}
        </li>
      ))}
    </ul>
  );
}

const reach = (values: Value[]) => {
  const known = values.filter((v) => v !== null);
  const top = Math.max(0, ...known);
  const low = Math.min(0, ...known);
  return { low, span: top - low || 1 };
};

function Bars({ d }: Readonly<{ d: Drawn }>) {
  const amount = amounts(d);
  const { series, rows } = chartRows(d);
  const { low, span } = reach(rows.flatMap((r) => r.values));
  const many = series.length > 1;
  return (
    <>
      {many ? <Legend d={d} /> : null}
      <div className={`vbars${many ? ' many' : ''}`}>
        {rows.map((r, i) => (
          <div key={i} {...part(r.label)}>
            <span>
              {r.label}
              {d.compare && series.length === 2 ? (
                <small className="num">{change(r.values, amount)}</small>
              ) : null}
            </span>
            <div>
              {r.values.map((v, s) => (
                <p key={s}>
                  {many ? <span className="sr">{series[s]} : </span> : null}
                  <i>
                    {v === null ? null : (
                      <em
                        style={{
                          left: `${((Math.min(0, v) - low) / span) * 100}%`,
                          width: `${(Math.abs(v) / span) * 100}%`,
                          animationDelay: `${i * 50}ms`,
                          background: colour(d, s),
                        }}
                      />
                    )}
                  </i>
                  <span className="num">{amount(v)}</span>
                </p>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Lines({ d }: Readonly<{ d: Drawn }>) {
  const amount = amounts(d);
  const { series, rows } = chartRows(d);
  const { low, span } = reach(rows.flatMap((r) => r.values));
  const [over, setOver] = useState<number | null>(null);
  const last = rows.length - 1;
  const many = series.length > 1;
  const first = rows.map((r) => r.values[0] ?? null);
  const peak = first.indexOf(Math.max(...first.filter((v) => v !== null)));
  const said = over ?? (many ? last : Math.max(0, peak));
  const x = (i: number) => (i / last) * 100;
  const y = (v: number) => 92 - ((v - low) / span) * 84;
  const step = Math.ceil(rows.length / 6);
  const lines = rows[0]!.values.map((_, s) => {
    // A value nobody knows cuts the line: nothing is drawn where nothing is known.
    const runs: string[][] = [[]];
    rows.forEach((r, i) => {
      const v = r.values[s] ?? null;
      if (v === null) runs.push([]);
      else runs.at(-1)!.push(`${x(i)},${y(v)}`);
    });
    return runs.filter((r) => r.length);
  });
  return (
    <div className="vline">
      {many ? (
        <>
          <p>
            {rows[said]!.label}
            {d.compare && series.length === 2 ? (
              <b className="num"> {change(rows[said]!.values, amount)}</b>
            ) : null}
          </p>
          <Legend d={d} said={rows[said]!.values} />
        </>
      ) : (
        <p>
          <b className="num">{amount(first[said]!)}</b> {rows[said]!.label}
        </p>
      )}
      <div
        className="vl"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setOver(Math.max(0, Math.min(last, Math.round(((e.clientX - r.left) / r.width) * last))));
        }}
        onPointerLeave={() => setOver(null)}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line x1="0" x2="100" y1={y(0)} y2={y(0)} className="zero" />
          {many ? <line x1={x(said)} x2={x(said)} y1="4" y2="96" className="zero" /> : null}
          {lines.map((runs, s) =>
            runs.map((points, k) => (
              <polyline
                key={`${s}-${k}`}
                points={points.length > 1 ? points.join(' ') : `${points[0]} ${points[0]}`}
                style={{ stroke: colour(d, s) }}
              />
            )),
          )}
        </svg>
        {rows[said]!.values.map((v, s) =>
          v === null ? null : (
            <i key={s} style={{ left: `${x(said)}%`, top: `${y(v)}%`, background: colour(d, s) }} />
          ),
        )}
      </div>
      <div className="vx" aria-hidden="true">
        {rows.map((r, i) =>
          i % step === 0 ? (
            <span
              key={i}
              style={{
                left: `${x(i)}%`,
                ...(i === last ? { transform: 'translateX(-100%)' } : {}),
              }}
            >
              {r.label}
            </span>
          ) : null,
        )}
      </div>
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
    </div>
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
