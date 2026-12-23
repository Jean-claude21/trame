import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BRANDS, Icon } from '@trame/design';
import { call, type CalendarSync, type Entry, type Routine } from './api.ts';
import { Calendar, type OuterEvent, type RoutineMark } from './Calendar.tsx';
import { useConsole } from './context.tsx';
import { OnDevice } from './OnDevice.tsx';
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

/** Read less than a minute ago, the calendar is not read again. */
const FRESH_MS = 60_000;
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
  const { space, structure, refresh } = useConsole();
  const [range, setRange] = useState<string[]>([]);
  const [read, setRead] = useState<CalendarRead>({ state: calendar, events: [] });
  const [hidden, setHidden] = useState<string[]>([]);
  const picker = useRef<HTMLDetailsElement>(null);
  // The sources list closes on a click elsewhere, like any menu.
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (picker.current?.open && !picker.current.contains(e.target as Node))
        picker.current.open = false;
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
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

  // Opened, the agenda catches up with what changed in the person's calendar (spec 050).
  const caughtUp = useRef(false);
  useEffect(() => {
    if (calendar !== 'connected' || caughtUp.current) return;
    caughtUp.current = true;
    void (async () => {
      const { syncs } = await call<{ syncs: CalendarSync[] }>('GET', '/v1/me/calendar/syncs');
      const late = syncs.filter(
        (s) =>
          s.spaceId === space.id && (!s.lastAt || Date.now() - Date.parse(s.lastAt) > FRESH_MS),
      );
      for (const s of late) await call('POST', `/v1/me/calendar/syncs/${s.id}/run`);
      if (late.length) await refresh();
    })().catch(() => undefined);
  }, [calendar, space.id, refresh]);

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
  // Sources as a list grouped by app (audit 028): it holds at 20 collections, chips did not.
  const hasRoutines = routines.some((r) => !r.paused);
  const extra = [...(hasRoutines ? [ROUTINES] : []), ...(calendar === 'connected' ? [OUTER] : [])];
  const allIds = [...sources.map((t) => t.id), ...extra];
  const allCount = allIds.length;
  const shownCount = allIds.filter((id) => !hidden.includes(id)).length;
  const groups = [
    ...structure.apps.map((a) => ({
      id: a.id,
      name: a.name,
      types: sources.filter((t) => t.appId === a.id),
    })),
    { id: 'alone', name: m.cal_sources_alone(), types: sources.filter((t) => !t.appId) },
  ].filter((g) => g.types.length);
  const setAll = (hide: boolean) => {
    const next = hide ? allIds : [];
    setHidden(next);
    localStorage.setItem(memory, JSON.stringify(next));
  };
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
      <div className="cal-sources">
        <details className="src-pick" ref={picker}>
          <summary className="btn sm">
            <Icon name="i-layers" />
            {m.cal_sources_count({ shown: shownCount, count: allCount })}
          </summary>
          <div className="src-list" role="group" aria-label={m.cal_sources()}>
            <div className="src-acts">
              <button className="lk" type="button" onClick={() => setAll(false)}>
                {m.cal_sources_all()}
              </button>
              <button className="lk" type="button" onClick={() => setAll(true)}>
                {m.cal_sources_none()}
              </button>
            </div>
            {groups.map((g) => (
              <div className="src-g" key={g.id}>
                {g.name ? <span className="src-gh">{g.name}</span> : null}
                {g.types.map((t) => (
                  <label className="check" key={t.id}>
                    <input
                      type="checkbox"
                      checked={!hidden.includes(t.id)}
                      onChange={() => toggle(t.id)}
                    />
                    {t.name}
                  </label>
                ))}
              </div>
            ))}
            {hasRoutines || calendar === 'connected' ? (
              <div className="src-g">
                <span className="src-gh">{m.cal_sources_more()}</span>
                {hasRoutines ? (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!hidden.includes(ROUTINES)}
                      onChange={() => toggle(ROUTINES)}
                    />
                    <Icon name="i-repeat" />
                    {m.cal_routines()}
                  </label>
                ) : null}
                {calendar === 'connected' ? (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!hidden.includes(OUTER)}
                      onChange={() => toggle(OUTER)}
                    />
                    <Icon name={BRANDS.calendar!.icon} />
                    {m.calendar_brand()}
                  </label>
                ) : null}
              </div>
            ) : null}
          </div>
        </details>
        {calendar === 'off' ? (
          <button className="lk" type="button" onClick={() => void connectCalendar()}>
            <Icon name={BRANDS.calendar!.icon} />
            {m.calendar_connect()}
          </button>
        ) : null}
      </div>
      {sources.length ? null : <p className="agenda-hint">{m.cal_no_dates()}</p>}
      <div className="vbody">
        <OnDevice>
          <Calendar
            types={types}
            entries={entries}
            events={hidden.includes(OUTER) ? [] : read.events}
            marks={marks}
            onRange={onRange}
          />
        </OnDevice>
      </div>
    </>
  );
}
