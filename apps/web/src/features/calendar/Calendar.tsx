import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { BRANDS, Icon } from '@trame/design';
import { getLocale } from '@/paraglide/runtime.js';
import {
  canAddIn,
  canPropose,
  type CalendarMode,
  type Entry,
  type Field,
  type Type,
} from '@/shared/data/api.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { appColor, daysUntil, formatDate, relative, titleOf } from '@/shared/words/format.ts';
import { openProps } from '@/shared/ui/press.ts';
import {
  addDays,
  atNoon,
  clock,
  ends,
  iso,
  minutesOf,
  monday,
  moveValue,
  timed,
  valueAt,
} from '@/shared/words/time.ts';
import { doneOf } from '@trame/contracts';
import { ToPlaceList, placeable, type ToPlace } from './ToPlace.tsx';
import { EventWindow } from './EventWindow.tsx';
import * as m from '@/paraglide/messages.js';

/** An event read from the person's own calendar: shown, never written (spec 017). */
export interface OuterEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  link: string | null;
  place?: string;
  /** Where it is joined on video. */
  meet?: string;
  guests?: { email: string; name?: string; answer: 'yes' | 'no' | 'maybe' | 'waiting' }[];
  /** Which of the person's calendars it is in, and the colour it has there (spec 076). */
  calendar?: string;
  color?: string;
}

/** Things of the whole day shown at once: the hours stay in sight. */
const DAY_FIRST = 4;
export const MODES: CalendarMode[] = ['day', 'week', 'month', 'list'];
export const MODE_NAME: Record<CalendarMode, () => string> = {
  day: m.cal_day,
  week: m.agenda_week,
  month: m.agenda_month,
  list: m.cal_list,
};
/** One hour of the grid, in pixels; the grid runs from 00:00 to 24:00. */
const HOUR = 48;
const SNAP = 15;
/** What the list reads of the outer calendar and the routines; its entries have no end. */
const LIST_DAYS = 60;
/** How many days of the list show at first, and how many more each time. */
const LIST_SLICE = 60;

type DateField = Extract<Field, { kind: 'date' }>;
interface Item {
  key: string;
  start: string;
  end: string | null;
  title: string;
  deadline: boolean;
  entry?: Entry;
  field?: DateField;
  outer?: OuterEvent;
  /** A routine's run (spec 025): shown where it happens, opened in Settings › Routines. */
  mark?: boolean;
  /** Its app's colour, or its calendar's. */
  color?: string | undefined;
}

/** A routine's run on the calendar: when, and the sentence that says what it does. */
export interface RoutineMark {
  key: string;
  at: string;
  title: string;
}

const locale = () => (getLocale() === 'fr' ? 'fr-FR' : 'en-GB');
const label = (day: string, options: Intl.DateTimeFormatOptions) =>
  atNoon(day).toLocaleDateString(locale(), options);

/** The days a mode shows around `anchor`. */
function rangeOf(mode: CalendarMode, anchor: string): string[] {
  if (mode === 'day') return [anchor];
  if (mode === 'week') {
    const first = monday(anchor);
    return Array.from({ length: 7 }, (_, i) => addDays(first, i));
  }
  if (mode === 'list') return Array.from({ length: LIST_DAYS }, (_, i) => addDays(anchor, i));
  const a = atNoon(anchor);
  const start = iso(new Date(a.getFullYear(), a.getMonth(), 1, 12));
  const last = iso(new Date(a.getFullYear(), a.getMonth() + 1, 0, 12));
  const days: string[] = [];
  for (let d = monday(start); d <= last || days.length % 7; d = addDays(d, 1)) days.push(d);
  return days;
}

/** Every date of every entry, then the outer events, as items of the calendar. */
function itemsOf(
  entries: Entry[],
  types: Type[],
  events: OuterEvent[],
  marks: RoutineMark[],
  /** The colour of each app, by its id. */
  colors: Map<string, string>,
): Item[] {
  const out: Item[] = [];
  for (const r of marks)
    out.push({
      key: `routine:${r.key}`,
      start: r.at,
      // A run has no length: it takes the smallest block, within its day.
      end: `${r.at.slice(0, 11)}${clock(Math.min(minutesOf(r.at) + 20, 24 * 60 - 1))}`,
      title: r.title,
      deadline: false,
      mark: true,
    });
  for (const entry of entries) {
    const type = types.find((t) => t.id === entry.typeId);
    for (const field of type?.fields ?? []) {
      const value = entry.values[field.key];
      if (field.kind !== 'date' || typeof value !== 'string' || !value) continue;
      const { start, end } = ends(value);
      out.push({
        key: `${entry.id}:${field.key}`,
        start,
        end,
        title: titleOf(entry),
        deadline: field.deadline,
        entry,
        field,
        color: type?.appId ? colors.get(type.appId) : undefined,
      });
    }
  }
  for (const e of events)
    out.push({
      key: `outer:${e.id}`,
      start: e.allDay ? e.start.slice(0, 10) : e.start.slice(0, 16),
      // A whole day from the outer calendar ends the day before its end date (Google's rule).
      end: e.allDay ? addDays(e.end.slice(0, 10), -1) : e.end.slice(0, 16),
      title: e.title || m.agenda_untitled(),
      deadline: false,
      outer: e,
      color: e.color,
    });
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

/** When it is, in words: its day, then its hours or its last day. */
function whenOf({ start, end }: Item): string {
  const long: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' };
  const [day, last] = [start.slice(0, 10), (end ?? start).slice(0, 10)];
  const hour = (at: string) => (timed(at) ? `, ${at.slice(11, 16)}` : '');
  const first = `${label(day, long)}${hour(start)}`;
  if (!end || end === start) return first;
  return day === last
    ? `${first}–${end.slice(11, 16)}`
    : `${first} – ${label(last, long)}${hour(end)}`;
}

/** Whether an item covers a day: its start day, or every day up to its end. */
const covers = (item: Item, day: string) =>
  item.start.slice(0, 10) === day ||
  (item.end !== null && item.start.slice(0, 10) < day && item.end.slice(0, 10) >= day);

/** Items with an hour that start on a day, in lanes so that none hides another. */
function lanesOf(
  items: Item[],
): { item: Item; top: number; height: number; lane: number; of: number }[] {
  const placed = items.map((item) => {
    const from = minutesOf(item.start);
    const sameDay =
      item.end && timed(item.end) && item.end.slice(0, 10) === item.start.slice(0, 10);
    const to = sameDay ? Math.max(minutesOf(item.end!), from + 20) : Math.min(from + 60, 24 * 60);
    return { item, from, to, lane: 0 };
  });
  const lanes: number[] = [];
  for (const p of placed) {
    let lane = lanes.findIndex((end) => end <= p.from);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = p.to;
    p.lane = lane;
  }
  const of = Math.max(1, lanes.length);
  return placed.map((p) => ({
    item: p.item,
    top: (p.from / 60) * HOUR,
    height: Math.max(((p.to - p.from) / 60) * HOUR, 22),
    lane: p.lane,
    of,
  }));
}

/**
 * The calendar of any set of collections (spec 023): by day, week or month, or as a list, over the
 * whole day from 00:00 to 24:00. Every date field places its entries, with its hour and its end;
 * a free slot adds an entry there, and an entry dragged elsewhere moves its date in one Change.
 */
export function Calendar({
  types,
  entries,
  events = [],
  marks = [],
  onRange,
  opens = null,
}: Readonly<{
  types: Type[];
  entries: Entry[];
  events?: OuterEvent[];
  marks?: RoutineMark[];
  onRange?: (from: string, to: string) => void;
  /** How a view opens it (spec 034); else the mode this device chose last. */
  opens?: CalendarMode | null;
}>) {
  const { space, structure, submit } = useConsole();
  const navigate = useNavigate();
  const today = iso(new Date());
  const [mode, setMode] = useState<CalendarMode>(opens ?? 'week');
  const [whole, setWhole] = useState(false);
  const [earlier, setEarlier] = useState(false);
  const [slice, setSlice] = useState(LIST_SLICE);
  const [anchor, setAnchor] = useState(today);
  /** The event of their own calendar being looked at. */
  const [seen, setSeen] = useState<Item | null>(null);
  const [pick, setPick] = useState<{ day: string; at: number | null } | null>(null);
  const [placing, setPlacing] = useState<ToPlace | null>(null);
  const [aside, setAside] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const scroller = useRef<HTMLDivElement>(null);
  // Where the dragged block was held, in minutes below its top: its top lands where it is dropped.
  const grab = useRef(0);
  const days = rangeOf(mode, anchor);
  const from = days[0]!;
  const to = days[days.length - 1]!;
  const writes = canPropose(space.role);
  // Collections an entry can be added to from a slot: those with a date field.
  const dated = types.filter(
    (t) => canAddIn(space, t.id) && t.fields.some((f) => f.kind === 'date'),
  );

  // A phone opens on one day; the mode chosen last is kept on this device.
  useEffect(() => {
    const kept = localStorage.getItem('trame.calendar.mode') as CalendarMode | null;
    if (opens) setMode(opens);
    else if (kept && MODES.includes(kept)) setMode(kept);
    else if (matchMedia('(max-width:760px)').matches) setMode('day');
    setAside(localStorage.getItem('trame.calendar.aside') === '1');
    const tick = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(tick);
  }, [opens]);
  useEffect(() => onRange?.(from, to), [from, to, onRange]);
  const toPlace = useMemo(() => placeable(entries, types, today), [entries, types, today]);
  const items = useMemo(
    () =>
      itemsOf(
        entries,
        types,
        events,
        marks,
        new Map(structure.apps.map((a) => [a.id, appColor(a.hue)])),
      ),
    [entries, types, events, marks, structure.apps],
  );
  // The grid opens an hour before now (or at 7 h on other days), but never below the first event
  // of the days shown: the morning is not hidden in the evening (audit 028).
  const firstHour = useMemo(() => {
    const hours = items
      .filter((i) => timed(i.start) && days.includes(i.start.slice(0, 10)))
      .map((i) => Number(i.start.slice(11, 13)));
    return hours.length ? Math.min(...hours) : 24;
  }, [items, days]);
  useEffect(() => {
    if (!scroller.current) return;
    const usual = days.includes(today) ? Math.max(0, new Date().getHours() - 1) : 7;
    scroller.current.scrollTop = Math.min(usual, firstHour) * HOUR;
    // Only when the grid appears, moves to other days, or its first event changes.
  }, [mode, from, firstHour]);
  const allDay = (day: string) => items.filter((i) => covers(i, day) && !timed(i.start));
  const atHours = (day: string) =>
    items.filter((i) => timed(i.start) && i.start.slice(0, 10) === day);

  const choose = (next: CalendarMode) => {
    setMode(next);
    if (!opens) localStorage.setItem('trame.calendar.mode', next);
  };
  const step = (n: number) => {
    if (mode === 'day') return setAnchor(addDays(anchor, n));
    if (mode === 'week') return setAnchor(addDays(anchor, 7 * n));
    const a = atNoon(anchor);
    setAnchor(iso(new Date(a.getFullYear(), a.getMonth() + n, 1, 12)));
  };
  const title =
    mode === 'day'
      ? label(anchor, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      : mode === 'week'
        ? `${label(from, { day: 'numeric', month: 'short' })} – ${label(to, { day: 'numeric', month: 'short', year: 'numeric' })}`
        : mode === 'list'
          ? m.cal_from({
              date: label(anchor, { day: 'numeric', month: 'long', year: 'numeric' }),
            })
          : label(anchor, { month: 'long', year: 'numeric' });

  /** Adds an entry on a day (and at an hour): straight in the only dated collection, else asks. */
  function add(day: string, at: number | null) {
    if (placing) return void place(placing, day, at);
    if (!writes || !dated.length) return;
    if (dated.length > 1) return setPick({ day, at });
    open(dated[0]!, day, at);
  }
  function open(type: Type, day: string, at: number | null) {
    setPick(null);
    const field = type.fields.find((f): f is DateField => f.kind === 'date')!;
    void navigate({
      to: '.',
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        e: undefined,
        add: type.id,
        at: `${field.key}=${valueAt(field, day, at)}`,
      }),
    });
  }
  const show = (item: Item) =>
    item.entry
      ? void navigate({
          to: '.',
          search: (prev: Record<string, unknown>) => ({
            ...prev,
            add: undefined,
            e: item.entry!.id,
          }),
        })
      : item.mark
        ? void navigate({
            to: '/s/$space/settings',
            params: { space: space.id },
            search: { tab: 'routines' },
          })
        : setSeen(item);

  /** Moves the dragged entry's date to the day (and the minute) it was dropped on. */
  async function drop(event: DragEvent, day: string, at: number | null) {
    event.preventDefault();
    const key = event.dataTransfer.getData('text/x-trame-item');
    const waiting = toPlace.find((p) => key === `place:${p.entry.id}`);
    if (waiting) return place(waiting, day, at);
    const item = items.find((i) => i.key === key);
    if (!item?.entry || !item.field) return;
    const value = String(item.entry.values[item.field.key]);
    const next = moveValue(value, day, at ?? undefined);
    if (next === value) return;
    await submit(
      { ops: [{ op: 'entry.update', entry: item.entry.id, values: { [item.field.key]: next } }] },
      m.cal_moved({ title: item.title }),
    );
  }
  /** Gives a day (and an hour, where the field has one) to what waited for it. */
  async function place({ entry, field }: ToPlace, day: string, at: number | null) {
    setPlacing(null);
    const old = entry.values[field.key];
    const value =
      typeof old === 'string' && old
        ? moveValue(old, day, at ?? undefined)
        : valueAt(field, day, at);
    await submit(
      { ops: [{ op: 'entry.update', entry: entry.id, values: { [field.key]: value } }] },
      m.place_done({ title: titleOf(entry) }),
    );
  }
  /** An entry dragged back to the list loses its day. */
  async function unplace(event: DragEvent) {
    event.preventDefault();
    const item = items.find((i) => i.key === event.dataTransfer.getData('text/x-trame-item'));
    if (!item?.entry || !item.field) return;
    // Only what can be done waits in the list: anything else would lose its day and show nowhere.
    const type = types.find((t) => t.id === item.entry!.typeId);
    if (!type || !doneOf(type.fields)) return;
    await submit(
      { ops: [{ op: 'entry.update', entry: item.entry.id, values: { [item.field.key]: null } }] },
      m.place_removed({ title: item.title }),
    );
  }
  /** The minute under the pointer: to the quarter for a drop, to the half hour for a new entry. */
  const minuteAt = (event: { clientY: number; currentTarget: Element }, snap = SNAP) => {
    const y = event.clientY - event.currentTarget.getBoundingClientRect().top;
    return Math.min(24 * 60 - snap, Math.max(0, Math.floor((y / HOUR) * (60 / snap)) * snap));
  };

  const chip = (item: Item, className: string, style?: React.CSSProperties) => {
    const moves = Boolean(item.entry && writes);
    // A month cell is too narrow for hours: the title says enough, the hour is in its tooltip.
    const span = timed(item.start)
      ? `${item.start.slice(11, 16)}${item.end && timed(item.end) && !item.mark ? `–${item.end.slice(11, 16)}` : ''} `
      : '';
    const time = className === 'mi' ? '' : span;
    return (
      <button
        key={item.key}
        type="button"
        className={[
          className,
          item.color && !item.deadline ? 'tint' : '',
          item.outer ? 'outer' : '',
          item.mark ? 'mark' : '',
          item.deadline ? 'warnc' : '',
          moves ? 'moves' : '',
        ].join(' ')}
        style={item.color ? { ...style, ['--cc' as string]: item.color } : style}
        title={`${span}${item.title}${item.field ? ` · ${item.field.label}` : ''}`}
        draggable={moves}
        onDragStart={(e) => {
          e.dataTransfer.setData('text/x-trame-item', item.key);
          const top = e.currentTarget.getBoundingClientRect().top;
          grab.current = className === 'cal-ev' ? ((e.clientY - top) / HOUR) * 60 : 0;
        }}
        onClick={(e) => {
          // While something waits for its day, the click is for the day under it.
          if (placing) return;
          e.stopPropagation();
          show(item);
        }}
      >
        {item.outer ? (
          <Icon name={BRANDS.calendar!.icon} />
        ) : item.mark ? (
          <Icon name="i-repeat" />
        ) : item.deadline ? (
          <Icon name="i-bell" />
        ) : null}
        <span className="cal-t">
          {time ? <span className="num">{time}</span> : null}
          {item.title}
        </span>
      </button>
    );
  };

  const target = (day: string, at: number | null | ((e: DragEvent) => number)) => ({
    onDragOver: (e: DragEvent) => writes && e.preventDefault(),
    onDrop: (e: DragEvent) => void drop(e, day, typeof at === 'function' ? at(e) : at),
  });

  const nowLine = (day: string) =>
    day === today ? (
      <div
        className="cal-now"
        style={{ top: ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR }}
      />
    ) : null;

  const grid = (
    <div className="cal-grid" style={{ ['--cols' as string]: days.length }}>
      <div className="cal-heads">
        <div />
        {days.map((d) => (
          <button
            key={d}
            type="button"
            className={d === today ? 'cal-hd now' : 'cal-hd'}
            onClick={() => {
              if (placing) return void place(placing, d, null);
              setAnchor(d);
              choose('day');
            }}
          >
            <b>{label(d, { day: 'numeric' })}</b>
            {label(d, { weekday: 'short' })}
          </button>
        ))}
      </div>
      <div className="cal-allday">
        <div className="cal-gut">{m.agenda_all_day()}</div>
        {days.map((d) => (
          <div key={d} className="cal-adcell" onClick={() => add(d, null)} {...target(d, null)}>
            {allDay(d)
              .slice(0, whole ? undefined : DAY_FIRST)
              .map((i) => chip(i, 'cal-chip'))}
            {!whole && allDay(d).length > DAY_FIRST ? (
              <button
                className="cal-rest"
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setWhole(true);
                }}
              >
                {m.cal_day_more({ count: allDay(d).length - DAY_FIRST })}
              </button>
            ) : null}
          </div>
        ))}
      </div>
      <div className="cal-scroll" ref={scroller}>
        <div className="cal-body" style={{ height: 24 * HOUR }}>
          <div className="cal-hours">
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} style={{ top: h * HOUR }}>
                {h ? clock(h * 60) : ''}
              </span>
            ))}
          </div>
          {days.map((d) => (
            <div
              key={d}
              className={d === today ? 'cal-col now' : 'cal-col'}
              onClick={(e) => add(d, minuteAt(e, 30))}
              {...target(d, (e) =>
                Math.max(0, Math.round((minuteAt(e, 1) - grab.current) / SNAP) * SNAP),
              )}
            >
              {lanesOf(atHours(d)).map(({ item, top, height, lane, of }) =>
                chip(item, 'cal-ev', {
                  top,
                  height,
                  // Whole lines only: none is cut by the end of the event.
                  ['--lines' as string]: Math.max(1, Math.floor((height - 8) / 17)),
                  left: `calc(${(lane / of) * 100}% + 2px)`,
                  width: `calc(${100 / of}% - 4px)`,
                }),
              )}
              {nowLine(d)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const on = (day: string) => items.filter((i) => covers(i, day));
  const month = (
    <div className="mgrid">
      {days.slice(0, 7).map((d) => (
        <div key={d} className="mh">
          {label(d, { weekday: 'short' })}
        </div>
      ))}
      {days.map((d) => (
        <div
          key={d}
          className={[
            'mc',
            d === today ? 'now' : '',
            atNoon(d).getMonth() !== atNoon(anchor).getMonth() ? 'out' : '',
          ].join(' ')}
          onClick={() => add(d, null)}
          {...target(d, null)}
        >
          <button
            type="button"
            className="md"
            onClick={(e) => {
              if (placing) return;
              e.stopPropagation();
              setAnchor(d);
              choose('day');
            }}
          >
            {label(d, { day: 'numeric' })}
          </button>
          {on(d)
            .slice(0, DAY_FIRST)
            .map((i) => chip(i, 'mi'))}
          {on(d).length > DAY_FIRST ? (
            <button
              className="cal-rest"
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setAnchor(d);
                choose('day');
              }}
            >
              {m.cal_day_more({ count: on(d).length - DAY_FIRST })}
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );

  // The list is every date from the day chosen, however far; what came before opens on demand. What
  // began before and still runs is on that first day.
  const dayOf = (i: Item) => {
    const day = i.start.slice(0, 10);
    return day < anchor && covers(i, anchor) ? anchor : day;
  };
  const past = items.filter((i) => dayOf(i) < anchor);
  const listed = new Map<string, Item[]>();
  for (const i of mode !== 'list' ? [] : earlier ? items : items.filter((x) => dayOf(x) >= anchor))
    listed.set(dayOf(i), [...(listed.get(dayOf(i)) ?? []), i]);
  const shown = [...listed].sort(([a], [b]) => a.localeCompare(b));
  const line = (i: Item, d: string) => {
    const there = i.start.slice(0, 10) === d;
    const warn = i.deadline && daysUntil(i.start) <= 30;
    const type = types.length > 1 ? types.find((t) => t.id === i.entry?.typeId)?.name : undefined;
    const ending =
      !i.end || i.mark
        ? ''
        : i.end.slice(0, 10) > i.start.slice(0, 10)
          ? m.cal_until({ date: formatDate(i.end.slice(0, 10)) })
          : timed(i.end) && there
            ? `${i.start.slice(11, 16)}–${i.end.slice(11, 16)}`
            : '';
    const said = [
      i.outer ? m.calendar_brand() : i.mark ? m.cal_routine() : i.field?.label,
      type,
      ending,
    ];
    return (
      <div key={i.key} className="it click" {...openProps(() => show(i))}>
        <span className={warn ? 't num warnc' : 't num'}>
          {timed(i.start) && there ? i.start.slice(11, 16) : m.agenda_all_day()}
        </span>
        <span className="body">
          <b className={warn ? 'warnc' : undefined}>
            {i.color ? <i className="cal-dot" style={{ background: i.color }} /> : null}
            {i.title}
          </b>
          <small>{said.filter(Boolean).join(' · ')}</small>
        </span>
      </div>
    );
  };
  const list = (
    <div className="cal-list">
      {past.length ? (
        <button
          className="btn sm ghost earlier"
          type="button"
          aria-expanded={earlier}
          onClick={() => setEarlier(!earlier)}
        >
          {earlier ? m.cal_earlier_hide() : m.cal_earlier({ count: past.length })}
        </button>
      ) : null}
      {shown.slice(0, slice).map(([d, mine]) => (
        <div key={d}>
          <div className="sec-h">
            <h3>
              {label(d, {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                ...(d.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
              })}
            </h3>
            <span className="n">{relative(d)}</span>
          </div>
          <section className="blk">{mine.map((i) => line(i, d))}</section>
        </div>
      ))}
      {shown.length > slice ? (
        <button
          className="btn sm ghost more"
          type="button"
          onClick={() => setSlice(slice + LIST_SLICE)}
        >
          {m.cal_more({ count: shown.length - slice })}
        </button>
      ) : null}
      {shown.length ? null : <div className="empty">{m.cal_nothing()}</div>}
    </div>
  );

  return (
    <div className="cal">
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
          className="iconbtn flip"
          type="button"
          aria-label={m.agenda_next()}
          onClick={() => step(1)}
        >
          <Icon name="i-back" />
        </button>
        <b className="cal-when">{title}</b>
        <div className="sp" />
        {writes && types.some((t) => dated.includes(t) && doneOf(t.fields)) ? (
          <button
            className={`btn sm${aside ? ' on' : ' ghost'}`}
            type="button"
            aria-expanded={aside}
            onClick={() => {
              setAside(!aside);
              setPlacing(null);
              localStorage.setItem('trame.calendar.aside', aside ? '0' : '1');
            }}
          >
            <Icon name="i-inbox" />
            {toPlace.length ? m.place_count({ count: toPlace.length }) : m.place_title()}
          </button>
        ) : null}
        <div className="seg" role="group" aria-label={m.agenda_mode()}>
          {MODES.map((k) => (
            <button
              key={k}
              type="button"
              className={mode === k ? 'on' : undefined}
              aria-pressed={mode === k}
              onClick={() => choose(k)}
            >
              {MODE_NAME[k]()}
            </button>
          ))}
        </div>
      </div>
      {placing ? (
        <div className="place-now" role="status">
          <span>{m.place_now({ title: titleOf(placing.entry) })}</span>
          <button className="btn sm ghost" type="button" onClick={() => setPlacing(null)}>
            {m.dash_cancel()}
          </button>
        </div>
      ) : null}
      <div className={`cal-with${aside && writes ? ' aside' : ''}${placing ? ' placing' : ''}`}>
        <div className="cal-main">{mode === 'month' ? month : mode === 'list' ? list : grid}</div>
        {aside && writes ? (
          <ToPlaceList
            items={toPlace}
            types={types}
            chosen={placing}
            onChoose={(p) => {
              // Several days to touch: one alone, or the list, has none to choose from.
              if (mode === 'list' || mode === 'day') choose('week');
              setPlacing(placing?.entry.id === p.entry.id ? null : p);
            }}
            onDrop={(e) => void unplace(e)}
          />
        ) : null}
      </div>
      {seen?.outer ? (
        <EventWindow
          event={seen.outer}
          title={seen.title}
          when={whenOf(seen)}
          onClose={() => setSeen(null)}
        />
      ) : null}
      {pick ? (
        <div className="cal-pick" role="dialog" aria-label={m.cal_add_in()}>
          <b>{m.cal_add_in()}</b>
          {dated.map((t) => (
            <button
              key={t.id}
              type="button"
              className="btn sm ghost"
              onClick={() => open(t, pick.day, pick.at)}
            >
              {t.name}
            </button>
          ))}
          <button className="btn sm ghost" type="button" onClick={() => setPick(null)}>
            {m.close()}
          </button>
        </div>
      ) : null}
    </div>
  );
}
