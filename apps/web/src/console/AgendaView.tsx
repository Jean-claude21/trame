import { useCallback, useEffect, useMemo, useState } from 'react';
import { BRANDS, Icon } from '@trame/design';
import { call, type Entry, type Routine } from './api.ts';
import { Calendar, type OuterEvent, type RoutineMark } from './Calendar.tsx';
import { useConsole } from './context.tsx';
import { routineTimes, routineWhat } from './routines.ts';
import { PageHead } from './Shell.tsx';
import { addDays } from './time.ts';
import * as m from '@/paraglide/messages.js';

/** What the agenda knows of the person's calendar (spec 017). */
export type CalendarState = 'unavailable' | 'off' | 'connected' | 'broken';
interface CalendarRead {
  state: CalendarState | 'unreachable';
  events: OuterEvent[];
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

const OUTER = 'outer';
const ROUTINES = 'routines';

/**
 * The space's agenda (spec 023): the calendar of every collection with a date, and the person's
 * own calendar beside it. Each source can be hidden; what is hidden is kept on this device.
 */
export function AgendaView({
  entries,
  calendar,
  routines,
}: Readonly<{ entries: Entry[]; calendar: CalendarState; routines: Routine[] }>) {
  const { space, structure } = useConsole();
  const [range, setRange] = useState<string[]>([]);
  const [read, setRead] = useState<CalendarRead>({ state: calendar, events: [] });
  const [hidden, setHidden] = useState<string[]>([]);
  const memory = `trame.agenda.hidden.${space.id}`;
  useEffect(() => {
    try {
      setHidden(JSON.parse(localStorage.getItem(memory) ?? '[]') as string[]);
    } catch {
      setHidden([]);
    }
  }, [memory]);
  const toggle = (id: string) => {
    const next = hidden.includes(id) ? hidden.filter((h) => h !== id) : [...hidden, id];
    setHidden(next);
    localStorage.setItem(memory, JSON.stringify(next));
  };

  const onRange = useCallback(
    (from: string, to: string) => {
      const days: string[] = [];
      for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
      setRange(days);
      if (calendar !== 'connected') return;
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      call<CalendarRead>(
        'GET',
        `/v1/me/calendar/events?from=${from}&to=${to}&tz=${encodeURIComponent(tz)}`,
      )
        .then(setRead)
        .catch(() => setRead({ state: 'unreachable', events: [] }));
    },
    [calendar],
  );

  const sources = structure.types.filter((t) => t.fields.some((f) => f.kind === 'date'));
  const types = sources.filter((t) => !hidden.includes(t.id));
  // Each routine at the times it runs on the days shown, said as its sentence.
  const marks = useMemo<RoutineMark[]>(
    () =>
      hidden.includes(ROUTINES)
        ? []
        : routines.flatMap((r) =>
            routineTimes(r, range, entries).map((at) => ({
              key: `${r.id}:${at}`,
              at,
              title: routineWhat(r, structure),
            })),
          ),
    [routines, range, entries, structure, hidden],
  );
  return (
    <>
      <PageHead title={m.agenda_title()} sub={m.agenda_sub()} />
      <CalendarAlert state={read.state} />
      <div className="cal-sources" role="group" aria-label={m.cal_sources()}>
        {sources.map((t) => (
          <button
            key={t.id}
            type="button"
            className={hidden.includes(t.id) ? 'chip' : 'chip on'}
            aria-pressed={!hidden.includes(t.id)}
            onClick={() => toggle(t.id)}
          >
            {t.name}
          </button>
        ))}
        {routines.some((r) => !r.paused) ? (
          <button
            type="button"
            className={hidden.includes(ROUTINES) ? 'chip' : 'chip on'}
            aria-pressed={!hidden.includes(ROUTINES)}
            onClick={() => toggle(ROUTINES)}
          >
            <Icon name="i-repeat" />
            {m.cal_routines()}
          </button>
        ) : null}
        {calendar === 'connected' ? (
          <button
            type="button"
            className={hidden.includes(OUTER) ? 'chip' : 'chip on'}
            aria-pressed={!hidden.includes(OUTER)}
            onClick={() => toggle(OUTER)}
          >
            <Icon name={BRANDS.calendar!.icon} />
            {m.calendar_brand()}
          </button>
        ) : calendar === 'off' ? (
          <button className="lk" type="button" onClick={() => void connectCalendar()}>
            <Icon name={BRANDS.calendar!.icon} />
            {m.calendar_connect()}
          </button>
        ) : null}
      </div>
      {sources.length ? null : <p className="agenda-hint">{m.cal_no_dates()}</p>}
      <div className="vbody">
        <Calendar
          types={types}
          entries={entries}
          events={hidden.includes(OUTER) ? [] : read.events}
          marks={marks}
          onRange={onRange}
        />
      </div>
    </>
  );
}
