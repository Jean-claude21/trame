import {
  useEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { ticksOf } from '@trame/contracts';
import { tickText } from './chartText.ts';

/**
 * Bars, columns and lines, drawn once for the saved views and for what an answer shows. They know
 * values, names and colours: where these come from is for the one who calls.
 */
type Value = number | null;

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

export interface Named {
  name: string;
  colour: string;
  /** Its value, when the legend also says it. */
  value?: string;
}
export function Legend({ of }: Readonly<{ of: Named[] }>) {
  return of.length < 2 ? null : (
    <ul className="ch-legend">
      {of.map((s, i) => (
        <li key={i}>
          <i style={{ background: s.colour }} />
          {s.name}
          {s.value === undefined ? null : <em className="num">{s.value}</em>}
        </li>
      ))}
    </ul>
  );
}

interface Touch extends HTMLAttributes<HTMLElement> {
  disabled?: boolean;
}
export interface BarRow {
  name: string;
  /** Its picture, before the name (spec 138). */
  mark?: ReactNode;
  /** Beside or under the name: a change, a share. */
  note?: string;
  bars: { n: Value; text: string; colour: string; of?: string }[];
  /** What a row is to the hand: a part to touch, or a button that opens what it counts. */
  touch: Touch;
}
/** One bar per value, or several per name, from a zero they share. */
export function HBars({ rows, notes }: Readonly<{ rows: BarRow[]; notes: 'end' | 'under' }>) {
  const known = rows.flatMap((r) => r.bars.flatMap((b) => b.n ?? []));
  const low = Math.min(0, ...known);
  const span = Math.max(0, ...known) - low || 1;
  const many = rows.some((r) => r.bars.length > 1);
  // The same room for every number: bars of two rows are then comparable.
  const room = Math.max(...rows.flatMap((r) => r.bars.map((b) => b.text.length)));
  return (
    <div
      className={`ch-bars notes-${notes}${many ? ' many' : ''}`}
      style={{ '--n': `${room}ch` } as CSSProperties}
    >
      {rows.map((r, i) => {
        const inside = (
          <>
            <span className="nm">
              {r.mark}
              {r.name}
              {notes === 'under' && r.note ? <small className="num">{r.note}</small> : null}
            </span>
            <span className="bs">
              {r.bars.map((b, s) => (
                <span className="b1" key={s}>
                  {b.of ? <span className="sr">{b.of} : </span> : null}
                  <span className="tr">
                    {b.n ? (
                      <i
                        style={{
                          left: `${((Math.min(0, b.n) - low) / span) * 100}%`,
                          width: `max(2px, ${(Math.abs(b.n) / span) * 100}%)`,
                          background: b.colour,
                        }}
                      />
                    ) : null}
                  </span>
                  <span className="num">{b.text}</span>
                </span>
              ))}
            </span>
            {notes === 'end' ? <small className="num">{r.note}</small> : null}
          </>
        );
        return r.touch.onClick ? (
          <button key={i} type="button" className="br" {...r.touch}>
            {inside}
          </button>
        ) : (
          <div key={i} className="br" {...r.touch}>
            {inside}
          </div>
        );
      })}
    </div>
  );
}

const HEIGHT = 230;
const FOOT = 24;
const HEAD = 18;

export interface PlotRow {
  /** Its name under the axis. */
  axis: string;
  /** One value per colour; unknown is null, and cuts a line. */
  values: Value[];
  onPick?: (() => void) | undefined;
}
/** Columns or lines over names in order, on one axis that holds zero. */
export function Plot({
  rows,
  colours,
  line,
  now = false,
  say: saying,
  tip,
}: Readonly<{
  rows: PlotRow[];
  colours: string[];
  line: boolean;
  /** The names are days or months in order: the last one is the present. */
  now?: boolean;
  /** A value in words, over its column. */
  say?: (n: number) => string;
  tip: (i: number) => ReactNode;
}>) {
  const { box, width } = useWidth();
  const [at, setAt] = useState<number | null>(null);
  // Layers of a column add up, up and down apart; lines stand on their own.
  const sum = (r: PlotRow, side: 1 | -1) =>
    r.values.reduce<number>((s, n) => s + side * Math.max(0, side * (n ?? 0)), 0);
  const reach = rows.flatMap((r) => (line ? r.values.map((n) => n ?? 0) : [sum(r, 1), sum(r, -1)]));
  const ticks = ticksOf(Math.min(...reach), Math.max(...reach));
  const [low, high] = [ticks[0]!, ticks.at(-1)!];
  const say = (n: number) => tickText(n, Math.max(Math.abs(low), high));
  const labels = ticks.map(say);
  // A few months, each with its figure on it: an axis would say it twice.
  const bare = !line && now && colours.length === 1 && rows.length <= 6 && low === 0;
  const left = bare ? 0 : Math.max(...labels.map((l) => l.length)) * 7 + 10;
  const band = Math.max(0, width - left - 6) / rows.length;
  const y = (n: number) => HEAD + ((high - n) / (high - low)) * (HEIGHT - HEAD - FOOT);
  const x = (i: number) => left + band * (i + 0.5);
  const every = Math.max(1, Math.ceil(56 / band));
  const cut = (s: string) => {
    const most = Math.max(3, Math.floor((band * every) / 6.6));
    return s.length <= most ? s : `${s.slice(0, most - 1)}…`;
  };
  const wide = Math.max(2, Math.min(bare ? 46 : 30, band * 0.66));
  const direct = !line && colours.length === 1 && rows.length <= 12 && band >= 46;
  const under = (e: PointerEvent<HTMLElement>) => {
    const i = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - left) / band);
    setAt(i >= 0 && i < rows.length ? i : null);
  };

  const drawLine = (s: number) => {
    const runs: [number, number][][] = [[]];
    rows.forEach((r, i) => {
      const n = r.values[s] ?? null;
      if (n === null) runs.push([]);
      else runs.at(-1)!.push([x(i), y(n)]);
    });
    const known = runs.filter((r) => r.length);
    const end = known.at(-1)?.at(-1);
    const stroke = colours[s];
    return (
      <g key={s}>
        {known.map((run, i) => {
          const path = run.map((q) => q.join(',')).join('L');
          return (
            <g key={i}>
              {colours.length === 1 && low === 0 && run.length > 1 ? (
                <path
                  d={`M${run[0]![0]},${y(0)}L${path}L${run.at(-1)![0]},${y(0)}Z`}
                  fill={stroke}
                  opacity={0.1}
                />
              ) : null}
              <path
                d={`M${path}`}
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
          );
        })}
        {end ? <circle cx={end[0]} cy={end[1]} r={4} fill={stroke} className="ring" /> : null}
      </g>
    );
  };
  const drawColumn = (r: PlotRow, i: number) => {
    let [up, down] = [0, 0];
    return (
      <g key={i}>
        {r.values.map((n, s) => {
          if (!n) return null;
          const from = n > 0 ? up : down;
          if (n > 0) up += n;
          else down += n;
          const [a, b] = [y(from), y(from + n)];
          // A gap of the surface's colour parts the layers.
          const gap = from === 0 ? 0 : 2;
          return (
            <rect
              key={s}
              x={x(i) - wide / 2}
              width={wide}
              y={n > 0 ? b : a + gap}
              height={Math.max(1, Math.abs(a - b) - gap)}
              rx={Math.min(colours.length > 1 ? 4 : 9, Math.max(1, Math.abs(a - b) - gap) / 2)}
              fill={colours[s]}
              className={now && colours.length === 1 && i < rows.length - 1 ? 'past' : undefined}
            />
          );
        })}
        {direct && r.values[0] ? (
          <text
            x={x(i)}
            y={y(r.values[0]) + (r.values[0] > 0 ? -6 : 14)}
            textAnchor="middle"
            className="on"
          >
            {bare && saying ? saying(r.values[0]) : say(r.values[0])}
          </text>
        ) : null}
      </g>
    );
  };

  const pick = at === null ? undefined : rows[at]?.onPick;
  const right = at !== null && x(at) > width / 2;
  return (
    <div
      className="ch-plot"
      ref={box}
      style={{ cursor: pick ? 'pointer' : 'default' }}
      onPointerMove={under}
      onPointerDown={under}
      onPointerLeave={() => setAt(null)}
      onClick={pick}
    >
      {width ? (
        <svg width={width} height={HEIGHT} aria-hidden="true">
          {(bare ? [] : ticks).map((t, i) => (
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
          {line ? colours.map((_, s) => drawLine(s)) : rows.map(drawColumn)}
          {rows.map((r, i) =>
            i % every === 0 ? (
              <text
                key={i}
                x={x(i)}
                y={HEIGHT - 6}
                textAnchor={i === 0 && line && band < 40 ? 'start' : 'middle'}
              >
                {cut(r.axis)}
              </text>
            ) : null,
          )}
        </svg>
      ) : (
        <div style={{ height: HEIGHT }} />
      )}
      {at !== null && rows[at] ? (
        <div
          className="ch-tip"
          style={right ? { right: width - x(at) + 14 } : { left: x(at) + 14 }}
          aria-hidden="true"
        >
          {tip(at)}
        </div>
      ) : null}
    </div>
  );
}
