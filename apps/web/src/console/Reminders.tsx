import { useEffect, useState } from 'react';
import { clockOf, momentsBetween, type Moment, type MomentUnit } from '@trame/contracts';
import { Icon } from '@trame/design';
import { call, canPropose, type Entry, type Routine, type Type } from './api.ts';
import { useConsole } from './context.tsx';
import { titleOf } from './format.ts';
import { formatClock, myTimeZone, nowClock } from './routines.ts';
import { useDevices } from './push.ts';
import * as m from '@/paraglide/messages.js';

type Where = 'email' | 'device' | 'messenger';
const WHERE: Record<Where, () => string> = {
  device: m.routine_where_device,
  email: m.routine_where_email,
  messenger: m.routine_where_messenger,
};
const UNITS: Record<MomentUnit, () => string> = {
  minute: m.remind_unit_minute,
  hour: m.remind_unit_hour,
  day: m.remind_unit_day,
  week: m.remind_unit_week,
};
type MomentsRoutine = Routine & { when: Extract<Routine['when'], { kind: 'moments' }> };
const same = (a: Moment, b: Moment) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The reminders of one entry (spec 047): each moment with its date, « C'est fait », « Plus tard », and
 * the usual times one click away. They are ordinary routines: every click is a Change, undoable.
 */
export function Reminders({ entry, type }: Readonly<{ entry: Entry; type: Type }>) {
  const { viewer, space, submit, revision } = useConsole();
  const devices = useDevices();
  const [all, setAll] = useState<MomentsRoutine[] | null>(null);
  const [version, setVersion] = useState(0);
  const [adding, setAdding] = useState(false);
  const [chosen, setWhere] = useState<Where | null>(null);
  const where = chosen ?? (devices.devices.length ? 'device' : 'email');
  const dates = type.fields.filter((f) => f.kind === 'date');
  const [fieldKey, setField] = useState('');
  const field =
    dates.find((f) => f.key === fieldKey) ?? dates.find((f) => entry.values[f.key]) ?? dates[0];
  const date = field ? ((entry.values[field.key] as string | undefined) ?? null) : null;
  const [exact, setExact] = useState('');
  const [count, setCount] = useState(2);
  const [unit, setUnit] = useState<MomentUnit>('day');
  const [time, setTime] = useState('');

  useEffect(() => {
    let live = true;
    call<{ routines: Routine[] }>('GET', `/v1/spaces/${space.id}/routines`)
      .then(({ routines }) => {
        if (live)
          setAll(
            routines.filter(
              (r): r is MomentsRoutine => r.when.kind === 'moments' && r.when.entry === entry.id,
            ),
          );
      })
      .catch(() => live && setAll([]));
    return () => {
      live = false;
    };
  }, [space.id, entry.id, version, revision]);

  if (!all) return null;
  const writes = canPropose(space.role);
  const dateOf = (r: MomentsRoutine) =>
    r.when.field ? ((entry.values[r.when.field] as string | undefined) ?? null) : null;
  const mine = all.filter((r) => r.accountId === viewer.id);
  const now = nowClock();

  async function write(op: unknown, done: string) {
    const change = await submit({ ops: [op] }, done);
    if (change) setVersion((v) => v + 1);
    return change;
  }
  const change = (r: MomentsRoutine, when: Partial<MomentsRoutine['when']>, done: string) =>
    write(
      {
        op: 'routine.update',
        routine: r.id,
        values: { when: { ...r.when, ...when }, paused: false },
      },
      done,
    );

  /** One more moment: in my routine for the same date when there is one, in a new one otherwise. */
  async function add(moment: Moment, done = m.toast_remind_added()) {
    const placed = { ...moment, where } as Moment;
    const home = mine.find(
      (r) =>
        r.what.kind === 'remind' &&
        r.when.moments.length < 12 &&
        (!('before' in moment) || !r.when.field || r.when.field === field?.key),
    );
    if (home) {
      // A finished one starts again with this moment alone.
      const kept = home.paused ? [] : home.when.moments.filter((x) => !same(x, placed));
      return change(
        home,
        {
          moments: [...kept, placed],
          ...('before' in moment && field ? { field: field.key } : {}),
        },
        done,
      );
    }
    return write(
      {
        op: 'routine.create',
        routine: {
          when: {
            kind: 'moments',
            entry: entry.id,
            ...(field ? { field: field.key } : {}),
            moments: [placed],
          },
          what: { kind: 'remind', text: (titleOf(entry) || type.name).slice(0, 400) },
          where,
          timeZone: myTimeZone(),
        },
      },
      done,
    );
  }
  function remove(r: MomentsRoutine, moment: Moment) {
    const moments = r.when.moments.filter((x) => x !== moment);
    return moments.length
      ? change(r, { moments }, m.toast_remind_removed())
      : write({ op: 'routine.delete', routine: r.id }, m.toast_remind_removed());
  }

  const timed = Boolean(date && date.length > 10 && date.slice(11, 16) !== '00:00');
  const usual: { label: string; moment: Moment }[] = date
    ? [
        ...(timed
          ? [
              { label: m.remind_at_time(), moment: { before: 0, unit: 'minute' as const } },
              { label: m.remind_hour_before(), moment: { before: 1, unit: 'hour' as const } },
            ]
          : [
              {
                label: m.remind_on_day(),
                moment: { before: 0, unit: 'day' as const, time: '09:00' },
              },
            ]),
        { label: m.remind_eve(), moment: { before: 1, unit: 'day' as const, time: '18:00' } },
        { label: m.remind_week(), moment: { before: 1, unit: 'week' as const } },
      ].filter(({ moment }) => (clockOf(moment, date) ?? '') > now)
    : [];
  const tomorrow = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return `${nowClock(d).slice(0, 10)}T09:00`;
  };

  return (
    <section className="reminders">
      <div className="sh-sec">{m.remind_title()}</div>
      {all.map((r) => {
        const own = r.accountId === viewer.id && writes;
        const at = dateOf(r);
        const again = momentsBetween({ moments: r.when.moments, again: r.when.again }, at, now);
        const ahead = !r.paused && again.length > 0;
        return (
          <div className="rem" key={r.id}>
            {r.what.kind === 'remind' && r.what.text !== titleOf(entry) ? (
              <p className="muted">{r.what.text}</p>
            ) : null}
            {r.paused ? (
              <p className="muted">{m.remind_stopped()}</p>
            ) : (
              <ul className="rem-l">
                {r.when.moments
                  .map((moment) => ({ moment, clock: clockOf(moment, at) }))
                  .sort((a, b) => (a.clock ?? '').localeCompare(b.clock ?? ''))
                  .map(({ moment, clock }, i) => (
                    <li key={i} className={clock && clock <= now ? 'dim-row' : ''}>
                      <Icon name="i-bell" />
                      <span>
                        <b>{clock ? formatClock(clock) : '—'}</b>
                        <small>
                          {clock && clock <= now
                            ? m.remind_past()
                            : WHERE[(moment.where ?? r.where ?? 'email') as Where]?.()}
                        </small>
                      </span>
                      {own ? (
                        <button
                          className="iconbtn"
                          type="button"
                          aria-label={m.remind_remove()}
                          title={m.remind_remove()}
                          onClick={() => void remove(r, moment)}
                        >
                          <Icon name="i-x" />
                        </button>
                      ) : null}
                    </li>
                  ))}
              </ul>
            )}
            {!at && r.when.field && r.when.moments.some((x) => 'before' in x) ? (
              <p className="muted">
                {m.remind_no_date({
                  field: type.fields.find((f) => f.key === r.when.field)?.label ?? r.when.field,
                })}
              </p>
            ) : null}
            {own && !r.paused ? (
              <>
                <div className="acts">
                  <button
                    className="btn sm"
                    type="button"
                    onClick={() =>
                      void write(
                        { op: 'routine.update', routine: r.id, values: { paused: true } },
                        m.toast_remind_done(),
                      )
                    }
                  >
                    <Icon name="i-check" />
                    {m.remind_done()}
                  </button>
                  <button
                    className="btn sm ghost"
                    type="button"
                    onClick={() =>
                      void add(
                        { at: nowClock(new Date(Date.now() + 3600000)) },
                        m.toast_remind_later(),
                      )
                    }
                  >
                    {m.remind_later_hour()}
                  </button>
                  <button
                    className="btn sm ghost"
                    type="button"
                    onClick={() => void add({ at: tomorrow() }, m.toast_remind_later())}
                  >
                    {m.remind_later_tomorrow()}
                  </button>
                </div>
                {ahead || r.when.again ? (
                  <label className="check rem-again">
                    <input
                      type="checkbox"
                      checked={Boolean(r.when.again)}
                      onChange={(e) =>
                        void change(
                          r,
                          { again: e.target.checked ? { every: 1, unit: 'day' } : undefined },
                          m.toast_entry_saved(),
                        )
                      }
                    />
                    {m.remind_again()}
                  </label>
                ) : null}
              </>
            ) : null}
          </div>
        );
      })}
      {writes && !adding ? (
        <button className="btn sm" type="button" onClick={() => setAdding(true)}>
          <Icon name="i-bell" />
          {m.remind_add()}
        </button>
      ) : null}
      {writes && adding ? (
        <div className="form rem-f">
          {dates.length > 1 ? (
            <label className="field">
              <span>{m.routine_field()}</span>
              <select
                className="finp"
                value={field?.key}
                onChange={(e) => setField(e.target.value)}
              >
                {dates.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="field">
            <span>{m.remind_where()}</span>
            <select
              className="finp"
              value={where}
              onChange={(e) => setWhere(e.target.value as Where)}
            >
              {(Object.keys(WHERE) as Where[]).map((w) => (
                <option key={w} value={w}>
                  {WHERE[w]()}
                </option>
              ))}
            </select>
          </label>
          {usual.length ? (
            <div className="acts">
              {usual.map(({ label, moment }) => (
                <button
                  className="btn sm"
                  type="button"
                  key={label}
                  onClick={() => void add(moment)}
                >
                  <Icon name="i-plus" />
                  {label}
                </button>
              ))}
            </div>
          ) : null}
          {field ? (
            <form
              className="rem-row"
              onSubmit={(e) => {
                e.preventDefault();
                void add({
                  before: count,
                  unit,
                  ...(time && (unit === 'day' || unit === 'week') ? { time } : {}),
                });
              }}
            >
              <label className="field">
                <span>{m.remind_before()}</span>
                <input
                  className="finp"
                  type="number"
                  min={0}
                  max={1000}
                  required
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                />
              </label>
              <label className="field">
                <span>{m.remind_unit()}</span>
                <select
                  className="finp"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as MomentUnit)}
                >
                  {(Object.keys(UNITS) as MomentUnit[]).map((u) => (
                    <option key={u} value={u}>
                      {UNITS[u]()}
                    </option>
                  ))}
                </select>
              </label>
              {unit === 'day' || unit === 'week' ? (
                <label className="field">
                  <span>{m.remind_hour_of_day()}</span>
                  <input
                    className="finp"
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                  />
                </label>
              ) : null}
              <button className="btn sm" type="submit">
                {m.remind_add_one()}
              </button>
            </form>
          ) : null}
          <form
            className="rem-row"
            onSubmit={(e) => {
              e.preventDefault();
              void add({ at: exact.slice(0, 16) });
            }}
          >
            <label className="field">
              <span>{m.remind_exact()}</span>
              <input
                className="finp"
                type="datetime-local"
                required
                min={now}
                value={exact}
                onChange={(e) => setExact(e.target.value)}
              />
            </label>
            <button className="btn sm" type="submit">
              {m.remind_add_one()}
            </button>
          </form>
          <button className="btn sm ghost" type="button" onClick={() => setAdding(false)}>
            {m.close()}
          </button>
        </div>
      ) : null}
    </section>
  );
}
