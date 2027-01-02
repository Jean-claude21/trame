import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Icon } from '@trame/design';
import {
  addDays,
  barEdges,
  barOf,
  barPlace,
  daysIn,
  doneOf,
  isDone,
  moveBar,
  spanDates,
  stepStart,
  timelineRange,
  TIMELINE_SCALES,
  type Bar,
  type Span,
  type TimelineScale,
  type Names,
  type TableSettings,
} from '@trame/contracts';
import { canPropose, type Entry, type Type } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { titleOf } from '@/shared/words/format.ts';
import { CardFields } from '@/features/fields/index.ts';
import { useOpenEntry } from '@/shared/data/open.ts';
import { cardFields } from '@/shared/words/table.ts';
import { atNoon, iso } from '@/shared/words/time.ts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';

const SLICE = 200;
const SCALE_NAME: Record<TimelineScale, () => string> = {
  month: m.agenda_month,
  quarter: m.timeline_quarter,
  year: m.timeline_year,
};
const say = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(getLocale(), options).format(atNoon(day));
const short = (day: string) => say(day, { day: 'numeric', month: 'short' });

type Part = 'all' | 'start' | 'end';
interface Move {
  id: string;
  part: Part;
  days: number;
}
interface Row {
  entry: Entry;
  type: Type;
  span: Span;
  bar: Bar;
}

/**
 * Entries laid over time (spec 044), from the date they start to the date they end. A bar moves with the
 * mouse or the arrow keys, whole or by an end, a day at a time; on a phone a touch opens the entry.
 */
export function TimelineView({
  types,
  entries,
  spans = {},
  tables = {},
  names = {},
  compact = false,
}: Readonly<{
  types: Type[];
  entries: Entry[];
  tables?: Record<string, TableSettings>;
  names?: Names;
  spans?: Record<string, Span> | undefined;
  /** In a dashboard or on the home page: three months, a few rows, nothing to set. */
  compact?: boolean;
}>) {
  const { space, submit } = useConsole();
  const open = useOpenEntry();
  const today = iso(new Date());
  const [scale, setScale] = useState<TimelineScale>('quarter');
  const [anchor, setAnchor] = useState(today);
  const [most, setMost] = useState(SLICE);
  const [move, setMove] = useState<Move | null>(null);
  // What was just moved shows at once; the reading that follows takes over.
  const [said, setSaid] = useState<Record<string, Record<string, string>>>({});
  useEffect(() => setSaid({}), [entries]);
  useEffect(() => {
    if (compact) return;
    const kept = localStorage.getItem('trame.timeline.scale') as TimelineScale | null;
    if (kept && TIMELINE_SCALES.includes(kept)) setScale(kept);
  }, [compact]);
  const writes = canPropose(space.role) && !compact;
  const range = timelineRange(anchor, scale);
  const total = daysIn(range);

  const { rows, undated } = useMemo(() => {
    const rows: Row[] = [];
    let undated = 0;
    for (const type of types) {
      const span = spanDates(type.fields, spans[type.id]);
      if (!span) continue;
      for (const entry of entries) {
        if (entry.typeId !== type.id) continue;
        const bar = barOf({ ...entry.values, ...said[entry.id] }, span);
        if (bar) rows.push({ entry, type, span, bar });
        else undated += 1;
      }
    }
    rows.sort((a, b) => a.bar.from.localeCompare(b.bar.from) || a.bar.to.localeCompare(b.bar.to));
    return { rows, undated };
  }, [types, entries, spans, said]);
  const seen = rows.filter((r) => barPlace(r.bar, range));
  const before = rows.filter((r) => r.bar.to < range.from);
  const after = rows.filter((r) => r.bar.from > range.to);
  const most_ = compact ? 8 : most;
  const groups = types
    .map((type) => ({ type, rows: seen.slice(0, most_).filter((r) => r.type.id === type.id) }))
    .filter((g) => g.rows.length);

  const step = (n: number) => {
    const months = scale === 'year' ? 12 : scale === 'quarter' ? 3 : 1;
    const a = atNoon(anchor);
    setAnchor(iso(new Date(a.getFullYear(), a.getMonth() + n * months, 1, 12)));
  };
  async function save(row: Row, { part, days }: Move) {
    setMove(null);
    const values = moveBar(row.entry.values, row.span, part, days);
    if (!values) return;
    const bar = barOf({ ...row.entry.values, ...values }, row.span)!;
    setSaid((s) => ({ ...s, [row.entry.id]: values }));
    const change = await submit(
      { ops: [{ op: 'entry.update', entry: row.entry.id, values }] },
      m.timeline_moved({ title: titleOf(row.entry), when: whenOf(bar) }),
    );
    if (change?.state !== 'applied') setSaid({});
  }

  // Months for a year, Mondays otherwise; each at its place.
  const ticks: { day: string; name: string }[] = [];
  for (let day = range.from; day <= range.to; day = addDays(day, 1))
    if (scale === 'year' ? day.endsWith('-01') : day === stepStart(day, 'week'))
      ticks.push({ day, name: scale === 'year' ? say(day, { month: 'short' }) : short(day) });
  const at = (day: string) => `${((daysIn({ from: range.from, to: day }) - 1) / total) * 100}%`;
  const lines = (
    <>
      {ticks.map((t) => (
        <i key={t.day} className="tl-l" style={{ left: at(t.day) }} />
      ))}
      {today >= range.from && today <= range.to ? (
        <i className="tl-l now" style={{ left: at(today) }} />
      ) : null}
    </>
  );
  const jump = (list: Row[], name: string, to: string | undefined) =>
    list.length && to ? (
      <button className="btn sm ghost" type="button" onClick={() => setAnchor(to)}>
        {name}
      </button>
    ) : null;

  return (
    <div className={compact ? 'tl small' : 'tl'}>
      {compact ? null : (
        <div className="cal-bar">
          <button
            className="iconbtn"
            type="button"
            aria-label={m.agenda_previous()}
            onClick={() => step(-1)}
          >
            <Icon name="i-back" />
          </button>
          <button className="btn sm" type="button" onClick={() => setAnchor(today)}>
            {m.agenda_today()}
          </button>
          <button
            className="iconbtn"
            type="button"
            aria-label={m.agenda_next()}
            onClick={() => step(1)}
          >
            <Icon name="i-chev" />
          </button>
          <b className="cal-title">
            {scale === 'year'
              ? range.from.slice(0, 4)
              : scale === 'month'
                ? say(anchor, { month: 'long', year: 'numeric' })
                : `${say(range.from, { month: 'short' })} – ${say(range.to, { month: 'short', year: 'numeric' })}`}
          </b>
          <div className="seg" role="group" aria-label={m.timeline_scale()}>
            {TIMELINE_SCALES.map((s) => (
              <button
                key={s}
                type="button"
                className={s === scale ? 'on' : undefined}
                aria-pressed={s === scale}
                onClick={() => {
                  setScale(s);
                  localStorage.setItem('trame.timeline.scale', s);
                }}
              >
                {SCALE_NAME[s]()}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="tl-r tl-h" aria-hidden="true">
        <span />
        <div className="tl-k">
          {ticks.map((t) => (
            <small key={t.day} style={{ left: at(t.day) }}>
              {t.name}
            </small>
          ))}
        </div>
      </div>
      {groups.map((g) => (
        <section key={g.type.id} aria-label={g.type.name}>
          {types.length > 1 ? <h3 className="tl-g">{g.type.name}</h3> : null}
          {g.rows.map((row) => (
            <Line
              key={row.entry.id}
              row={row}
              range={range}
              said={
                <CardFields
                  fields={cardFields('timeline', row.type, tables[row.type.id])}
                  entry={row.entry}
                  names={names}
                />
              }
              move={move?.id === row.entry.id ? move : null}
              writes={writes}
              today={today}
              onOpen={() => open(row.entry.id)}
              onMove={setMove}
              onSave={(done) => void save(row, done)}
            >
              {lines}
            </Line>
          ))}
        </section>
      ))}
      {seen.length ? null : <div className="empty">{m.timeline_nothing()}</div>}
      {seen.length > most_ && !compact ? (
        <button className="btn sm" type="button" onClick={() => setMost(most + SLICE)}>
          {m.feed_next({ count: seen.length - most_ })}
        </button>
      ) : null}
      {before.length || after.length || undated ? (
        <p className="tl-f muted">
          {compact
            ? null
            : jump(before, m.timeline_before({ count: before.length }), before.at(-1)?.bar.to)}
          {compact
            ? null
            : jump(after, m.timeline_after({ count: after.length }), after[0]?.bar.from)}
          {undated ? <span>{m.timeline_undated({ count: undated })}</span> : null}
        </p>
      ) : null}
    </div>
  );
}

const whenOf = (bar: Bar) =>
  bar.from === bar.to ? short(bar.from) : `${short(bar.from)} – ${short(bar.to)}`;

function Line({
  row,
  range,
  said,
  move,
  writes,
  today,
  onOpen,
  onMove,
  onSave,
  children,
}: Readonly<{
  row: Row;
  range: Bar;
  /** The fields chosen for its line. */
  said: React.ReactNode;
  move: Move | null;
  writes: boolean;
  today: string;
  onOpen: () => void;
  onMove: (move: Move | null) => void;
  onSave: (move: Move) => void;
  children: React.ReactNode;
}>) {
  const { entry, type, span } = row;
  const track = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; part: Part } | null>(null);
  const dragged = useRef(false);
  const values = move ? moveBar(entry.values, span, move.part, move.days) : null;
  const bar = values ? barOf({ ...entry.values, ...values }, span)! : row.bar;
  const place = barPlace(bar, range);
  const edges = barEdges(entry.values, span, type.fields);
  const done = doneOf(type.fields);
  const over = done ? isDone(done, entry.values) : false;
  const late = Boolean(done) && !over && bar.to < today;
  const title = titleOf(entry);

  const down = (part: Part) => (e: PointerEvent<HTMLElement>) => {
    if (!writes || e.pointerType === 'touch' || e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    grab.current = { x: e.clientX, part };
    dragged.current = false;
  };
  const daysOf = (e: PointerEvent<HTMLElement>) =>
    Math.round(((e.clientX - grab.current!.x) / track.current!.clientWidth) * daysIn(range));
  const over_ = (e: PointerEvent<HTMLElement>) => {
    if (!grab.current || !track.current) return;
    const days = daysOf(e);
    if (days) dragged.current = true;
    onMove({ id: entry.id, part: grab.current.part, days });
  };
  const up = (e: PointerEvent<HTMLElement>) => {
    if (!grab.current || !track.current) return;
    const { part } = grab.current;
    const days = daysOf(e);
    grab.current = null;
    if (dragged.current && days) onSave({ id: entry.id, part, days });
    else onMove(null);
  };
  const held = {
    onPointerMove: over_,
    onPointerUp: up,
    onPointerCancel: () => {
      grab.current = null;
      onMove(null);
    },
  };
  // The arrows move by a day, with Shift the end alone; Enter keeps it, Escape forgets it.
  const key = (e: KeyboardEvent) => {
    const n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (n && writes) {
      const part: Part = e.shiftKey && edges.end ? 'end' : 'all';
      e.preventDefault();
      onMove({ id: entry.id, part, days: (move?.part === part ? move.days : 0) + n });
    } else if (move && e.key === 'Enter') {
      e.preventDefault();
      onSave(move);
    } else if (move && e.key === 'Escape') {
      e.stopPropagation();
      onMove(null);
    }
  };
  return (
    <div className="tl-r">
      <button type="button" className="tl-n" onClick={onOpen}>
        <b>{title}</b>
        <small className={late ? 'warnc' : undefined}>
          {whenOf(bar)}
          {late ? ` · ${m.timeline_late()}` : ''}
        </small>
        {said}
      </button>
      <div className="tl-t" ref={track}>
        {children}
        {place ? (
          <button
            type="button"
            className={[
              'tl-b',
              over ? 'over' : late ? 'late' : '',
              writes ? 'moves' : '',
              move ? 'moving' : '',
            ].join(' ')}
            style={{ left: `${place.left * 100}%`, width: `${place.width * 100}%` }}
            aria-label={`${title}, ${whenOf(bar)}`}
            title={writes ? m.timeline_drag() : undefined}
            onPointerDown={down('all')}
            {...held}
            onKeyDown={key}
            onBlur={() => move && !grab.current && onSave(move)}
            onClick={() => {
              if (!dragged.current) onOpen();
              dragged.current = false;
            }}
          >
            <i />
            {writes && edges.start && bar.from >= range.from ? (
              <span className="tl-e a" onPointerDown={down('start')} {...held} />
            ) : null}
            {writes && edges.end && bar.to <= range.to ? (
              <span className="tl-e z" onPointerDown={down('end')} {...held} />
            ) : null}
          </button>
        ) : null}
      </div>
    </div>
  );
}
