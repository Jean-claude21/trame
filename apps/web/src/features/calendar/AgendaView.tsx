import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { BRANDS, Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import type { CalendarSync, Entry } from '@/shared/data/shapes.ts';
import type { Routine } from '@/shared/data/routineShapes.ts';
import { Calendar } from './Calendar.tsx';
import type { OuterEvent, RoutineMark } from './items.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { formatTime } from '@/shared/words/format.ts';
import { keepFresh } from './fresh.ts';
import { OnDevice } from '@/shared/ui/OnDevice.tsx';
import { routineTimes, routineWhat } from '@/shared/words/routines.ts';
import { PageHead } from '@/shared/ui/PageHead.tsx';
import { addDays } from '@/shared/words/time.ts';
import * as m from '@/paraglide/messages.js';

/** What the agenda knows of the person's calendar (spec 017). */
export type CalendarState = 'unavailable' | 'off' | 'connected' | 'broken';
interface CalendarRead {
  state: CalendarState | 'unreachable';
  events: OuterEvent[];
  calendars?: { id: string; name: string; color: string }[];
  missing?: string[];
}

/** Sends the person to allow Trame to read their calendar, then back to this page. */
export async function connectCalendar(): Promise<void> {
  const back = `${location.pathname}${location.search}`;
  const { url } = await call<{ url: string }>('POST', '/v1/me/calendar/connect', { back });
  location.assign(url);
}

function CalendarAlert({
  state,
  missing,
}: Readonly<{ state: CalendarRead['state']; missing: string[] }>) {
  if (missing.length)
    return (
      <div className="alert inpanel" role="status">
        <Icon name={BRANDS.calendar!.icon} />
        <span>{m.agenda_calendar_missing({ names: missing.join(', ') })}</span>
      </div>
    );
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
/** What Google paints a calendar with when it says no colour. */
const GOOGLE_BLUE = '#4285f4';
const OUTER = 'outer';
const outerId = (calendar: string) => `${OUTER}:${calendar}`;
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

  // The days on screen are read, then read again while someone looks at them (spec 076).
  const shown = useRef<[from: string, to: string] | null>(null);
  const [at, setAt] = useState<Date | null>(null);
  const [reading, setReading] = useState(false);
  const readOuter = useCallback(async () => {
    if (calendar !== 'connected' || !shown.current) return;
    const days = shown.current;
    const tz = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
    const next = await call<CalendarRead>(
      'GET',
      `/v1/me/calendar/events?from=${days[0]}&to=${days[1]}&tz=${tz}`,
    ).catch((): CalendarRead => ({ state: 'unreachable', events: [] }));
    // Another period was opened meanwhile: this answer is not for it.
    if (shown.current !== days) return;
    // A silence of a moment does not empty the screen.
    setRead((was) => (next.state === 'unreachable' ? { ...was, state: next.state } : next));
    if (next.state === 'connected') setAt(new Date());
  }, [calendar]);
  const onRange = useCallback(
    (from: string, to: string) => {
      const days: string[] = [];
      for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
      setRange(days);
      shown.current = [from, to];
      setAt(new Date());
      setRead((was) => ({ ...was, events: [] }));
      void readOuter();
    },
    [readOuter],
  );
  const again = useCallback(async () => {
    setReading(true);
    try {
      await Promise.all([refresh(), readOuter()]);
      setAt(new Date());
    } catch {
      // The hour shown stays the last good one.
    } finally {
      setReading(false);
    }
  }, [refresh, readOuter]);
  useEffect(() => keepFresh(again), [again]);

  const sources = structure.types.filter((t) => t.fields.some((f) => f.kind === 'date'));
  const types = sources.filter((t) => !hidden.includes(t.id));
  // Sources as a list grouped by app (audit 028): it holds at 20 collections, chips did not.
  const hasRoutines = routines.some((r) => !r.paused);
  // One line for each calendar chosen; the whole of it when Trame does not know them apart.
  const calendars = read.calendars ?? [];
  const outers =
    calendar !== 'connected'
      ? []
      : calendars.length
        ? calendars.map((c) => outerId(c.id))
        : [OUTER];
  const colors = new Map(calendars.map((c) => [c.id, c.color]));
  const events = hidden.includes(OUTER)
    ? []
    : read.events
        .filter((e) => !e.calendar || !hidden.includes(outerId(e.calendar)))
        .map((e) => ({ ...e, color: colors.get(e.calendar ?? '') ?? GOOGLE_BLUE }));
  const extra = [...(hasRoutines ? [ROUTINES] : []), ...outers];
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
      <PageHead title={m.agenda_title()} sub={m.agenda_sub()}>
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
                {outers.length ? (
                  <>
                    {(calendars.length ? calendars : [null]).map((c) => (
                      <label className="check" key={c?.id ?? OUTER}>
                        <input
                          type="checkbox"
                          checked={!hidden.includes(c ? outerId(c.id) : OUTER)}
                          onChange={() => toggle(c ? outerId(c.id) : OUTER)}
                        />
                        <Icon name={BRANDS.calendar!.icon} />
                        {c ? (
                          <>
                            <i className="cal-dot" style={{ background: c.color }} />
                            <span className="cut">{c.name}</span>
                          </>
                        ) : (
                          m.calendar_brand()
                        )}
                      </label>
                    ))}
                    <Link
                      className="lk"
                      to="/s/$space/settings"
                      params={{ space: space.id }}
                      search={{ tab: 'services' }}
                    >
                      {m.calendar_choose()}
                    </Link>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        </details>
        {calendar === 'off' ? (
          <button className="btn sm ghost" type="button" onClick={() => void connectCalendar()}>
            <Icon name={BRANDS.calendar!.icon} />
            {m.calendar_connect()}
          </button>
        ) : null}
        <button
          className="btn sm ghost cal-again"
          type="button"
          disabled={reading}
          aria-busy={reading}
          title={m.agenda_again()}
          aria-label={m.agenda_again()}
          onClick={() => void again()}
        >
          <Icon name="i-refresh" />
          <OnDevice>
            {at ? (
              <span aria-live="off">{m.agenda_at({ time: formatTime(at.toISOString()) })}</span>
            ) : null}
          </OnDevice>
        </button>
      </PageHead>
      <CalendarAlert state={read.state} missing={read.missing ?? []} />
      {sources.length ? null : <p className="agenda-hint">{m.cal_no_dates()}</p>}
      <div className="vbody">
        <OnDevice>
          <Calendar
            types={types}
            entries={entries}
            events={events}
            marks={marks}
            onRange={onRange}
          />
        </OnDevice>
      </div>
    </>
  );
}
