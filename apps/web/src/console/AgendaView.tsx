import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { BRANDS, Icon } from '@trame/design';
import { getLocale } from '@/paraglide/runtime.js';
import { call, type Entry } from './api.ts';
import { useConsole } from './context.tsx';
import { titleOf, typeById } from './format.ts';
import { PageHead } from './Shell.tsx';
import * as m from '@/paraglide/messages.js';
import { holderOfType, HolderLink } from './holders.tsx';

/** What the agenda knows of the person's calendar (spec 017). */
export type CalendarState = 'unavailable' | 'off' | 'connected' | 'broken';
interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  link: string | null;
}
interface CalendarRead {
  state: CalendarState | 'unreachable';
  events: CalendarEvent[];
}

type Mode = 'week' | 'month';
const HOURS = Array.from({ length: 15 }, (_, i) => i + 7); // 07:00 to 21:00
const DAY = 86_400_000;

/** A calendar day as YYYY-MM-DD, in local time. */
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const atNoon = (day: string) => new Date(`${day}T12:00:00`);
const addDays = (day: string, n: number) => iso(new Date(atNoon(day).getTime() + n * DAY));
/** The Monday of the week of `day`. */
const monday = (day: string) => addDays(day, -((atNoon(day).getDay() + 6) % 7));
const locale = () => (getLocale() === 'fr' ? 'fr-FR' : 'en-GB');
const label = (day: string, options: Intl.DateTimeFormatOptions) =>
  atNoon(day).toLocaleDateString(locale(), options);
const hourOf = (when: string) => when.slice(11, 16);
/** The row a timed event sits in: its hour, held between the first and last rows. */
const slotOf = (when: string) => Math.min(21, Math.max(7, Number(when.slice(11, 13))));

/** The days a view shows: one week, or the month's weeks from Monday to Sunday. */
function rangeOf(mode: Mode, anchor: string): { days: string[]; month: number } {
  if (mode === 'week') {
    const first = monday(anchor);
    return { days: Array.from({ length: 7 }, (_, i) => addDays(first, i)), month: -1 };
  }
  const a = atNoon(anchor);
  const first = monday(iso(new Date(a.getFullYear(), a.getMonth(), 1, 12)));
  const last = iso(new Date(a.getFullYear(), a.getMonth() + 1, 0, 12));
  const days: string[] = [];
  for (let d = first; d <= last || days.length % 7; d = addDays(d, 1)) days.push(d);
  return { days, month: a.getMonth() };
}

interface Dated {
  entry: Entry;
  day: string;
  label: string;
  deadline: boolean;
}

/** Every date of every entry of the space, as a dated item. */
function datedItems(entries: Entry[], structure: ReturnType<typeof useConsole>['structure']) {
  const out: Dated[] = [];
  for (const entry of entries) {
    const type = typeById(structure, entry.typeId);
    for (const field of type?.fields ?? []) {
      if (field.kind !== 'date') continue;
      const value = entry.values[field.key];
      if (typeof value === 'string')
        out.push({ entry, day: value.slice(0, 10), label: field.label, deadline: field.deadline });
    }
  }
  return out;
}

/** Sends the person to allow Trame to read their calendar, then back to this page. */
export async function connectCalendar(): Promise<void> {
  const back = `${location.pathname}${location.search}`;
  const { url } = await call<{ url: string }>('POST', '/v1/me/calendar/connect', { back });
  location.assign(url);
}

function CalendarAlert({ state }: Readonly<{ state: CalendarRead['state'] }>) {
  if (state !== 'broken' && state !== 'unreachable') return null;
  return (
    <div className="alert inpanel" role="status">
      <Icon name={BRANDS.calendar!.icon} />
      <span>
        {state === 'broken' ? m.agenda_calendar_broken() : m.agenda_calendar_unreachable()}
      </span>
      {state === 'broken' ? (
        <button className="btn sm" type="button" onClick={() => void connectCalendar()}>
          {m.calendar_reconnect()}
        </button>
      ) : null}
    </div>
  );
}

export function AgendaView({
  entries,
  calendar,
}: Readonly<{ entries: Entry[]; calendar: CalendarState }>) {
  const { space, structure } = useConsole();
  const today = iso(new Date());
  const [mode, setMode] = useState<Mode>('week');
  const [anchor, setAnchor] = useState(today);
  const [read, setRead] = useState<CalendarRead>({ state: calendar, events: [] });
  const { days, month } = rangeOf(mode, anchor);
  const from = days[0]!;
  const to = days[days.length - 1]!;

  useEffect(() => {
    if (calendar !== 'connected') return;
    let live = true;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    call<CalendarRead>(
      'GET',
      `/v1/me/calendar/events?from=${from}&to=${to}&tz=${encodeURIComponent(tz)}`,
    )
      .then((r) => live && setRead(r))
      .catch(() => live && setRead({ state: 'unreachable', events: [] }));
    return () => {
      live = false;
    };
  }, [calendar, from, to]);

  const dated = useMemo(() => datedItems(entries, structure), [entries, structure]);
  const onDay = (day: string) => dated.filter((d) => d.day === day);
  const eventsOn = (day: string) =>
    read.events.filter((e) =>
      e.allDay
        ? e.start <= day && (e.end > day || (e.end <= e.start && day === e.start))
        : e.start.slice(0, 10) === day,
    );

  const step = (n: number) => {
    if (mode === 'week') return setAnchor(addDays(anchor, 7 * n));
    const a = atNoon(anchor);
    setAnchor(iso(new Date(a.getFullYear(), a.getMonth() + n, 1, 12)));
  };
  const title =
    mode === 'week'
      ? `${label(from, { day: 'numeric', month: 'short' })} – ${label(to, { day: 'numeric', month: 'short', year: 'numeric' })}`
      : label(anchor, { month: 'long', year: 'numeric' });

  const entryLink = (d: Dated, className: string) => {
    const type = typeById(structure, d.entry.typeId);
    if (!type) return null;
    return (
      <HolderLink
        key={`${d.entry.id}-${d.label}`}
        className={d.deadline ? `${className} warnc` : className}
        space={space.id}
        holder={holderOfType(structure, type)}
        search={{ e: d.entry.id }}
        title={`${titleOf(d.entry)} · ${d.label}`}
      >
        {d.deadline ? <Icon name="i-bell" /> : null}
        {titleOf(d.entry)}
      </HolderLink>
    );
  };
  const eventChip = (e: CalendarEvent, className: string) => {
    const text = `${e.allDay ? '' : `${hourOf(e.start)} `}${e.title || m.agenda_untitled()}`;
    return e.link ? (
      <a key={e.id} className={`${className} gev`} href={e.link} target="_blank" rel="noreferrer">
        {text}
      </a>
    ) : (
      <span key={e.id} className={`${className} gev`}>
        {text}
      </span>
    );
  };

  const nothing = !days.some((d) => onDay(d).length || eventsOn(d).length);

  return (
    <>
      <PageHead title={m.agenda_title()} sub={m.agenda_sub()}>
        <div className="agenda-nav">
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
          <b className="agenda-when">{title}</b>
        </div>
        <div className="seg" role="group" aria-label={m.agenda_mode()}>
          {(['week', 'month'] as const).map((k) => (
            <button
              key={k}
              type="button"
              className={mode === k ? 'on' : undefined}
              aria-pressed={mode === k}
              onClick={() => setMode(k)}
            >
              {k === 'week' ? m.agenda_week() : m.agenda_month()}
            </button>
          ))}
        </div>
      </PageHead>
      <CalendarAlert state={read.state} />
      {calendar === 'off' ? (
        <p className="agenda-hint">
          <Icon name={BRANDS.calendar!.icon} />
          {m.agenda_calendar_off()}{' '}
          <button className="lk" type="button" onClick={() => void connectCalendar()}>
            {m.calendar_connect()}
          </button>
        </p>
      ) : null}

      <div className="vbody">
        {mode === 'week' ? (
          <>
            <div className="wk agenda-wk">
              <div className="hd" />
              {days.map((d) => (
                <div key={d} className={d === today ? 'hd now' : 'hd'}>
                  <b>{label(d, { day: 'numeric' })}</b>
                  {label(d, { weekday: 'short' })}
                </div>
              ))}
              <div className="hr agenda-allday">{m.agenda_all_day()}</div>
              {days.map((d) => (
                <div
                  key={d}
                  className={d === today ? 'cell agenda-allday now' : 'cell agenda-allday'}
                >
                  {onDay(d).map((x) => entryLink(x, 'ev'))}
                  {eventsOn(d)
                    .filter((e) => e.allDay)
                    .map((e) => eventChip(e, 'ev'))}
                </div>
              ))}
              {HOURS.map((h) => (
                <HourRow
                  key={h}
                  hour={h}
                  days={days}
                  today={today}
                  events={(d) => eventsOn(d).filter((e) => !e.allDay && slotOf(e.start) === h)}
                  chip={eventChip}
                />
              ))}
            </div>
            <div className="agenda-list">
              {days.map((d) => {
                const items = onDay(d);
                const evs = eventsOn(d);
                if (!items.length && !evs.length) return null;
                return (
                  <div key={d}>
                    <div className="sec-h">
                      <h3>{label(d, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
                      {d === today ? <span className="n">{m.agenda_today()}</span> : null}
                    </div>
                    <section className="blk">
                      {evs.map((e) => (
                        <div key={e.id} className="it">
                          <span className="t num">
                            {e.allDay ? m.agenda_all_day() : hourOf(e.start)}
                          </span>
                          <span className="lead-ic">
                            <Icon name={BRANDS.calendar!.icon} />
                          </span>
                          <span className="body">
                            <b>{e.title || m.agenda_untitled()}</b>
                            <small>{m.calendar_brand()}</small>
                          </span>
                        </div>
                      ))}
                      {items.map((x) => (
                        <div key={`${x.entry.id}-${x.label}`} className="it">
                          <span className={x.deadline ? 't warnc' : 't'}>
                            {x.deadline ? m.agenda_deadline() : '·'}
                          </span>
                          <span className="body">
                            {entryLink(x, 'agenda-link')}
                            <small>{x.label}</small>
                          </span>
                        </div>
                      ))}
                    </section>
                  </div>
                );
              })}
              {nothing ? <div className="empty">{m.agenda_nothing_week()}</div> : null}
            </div>
          </>
        ) : (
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
                  atNoon(d).getMonth() !== month ? 'out' : '',
                ].join(' ')}
              >
                <span className="md">{label(d, { day: 'numeric' })}</span>
                {eventsOn(d).map((e) => eventChip(e, 'mi ev0'))}
                {onDay(d).map((x) => entryLink(x, 'mi'))}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function HourRow({
  hour,
  days,
  today,
  events,
  chip,
}: Readonly<{
  hour: number;
  days: string[];
  today: string;
  events: (day: string) => CalendarEvent[];
  chip: (e: CalendarEvent, className: string) => ReactNode;
}>) {
  return (
    <>
      <div className="hr">{String(hour).padStart(2, '0')}:00</div>
      {days.map((d) => (
        <div key={d} className={d === today ? 'cell now' : 'cell'}>
          {events(d).map((e) => chip(e, 'ev'))}
        </div>
      ))}
    </>
  );
}
