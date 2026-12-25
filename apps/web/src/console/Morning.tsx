import { useEffect, useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { OnDevice } from './OnDevice.tsx';
import { call, type Routine } from './api.ts';
import { failure, useConsole } from './context.tsx';
import { useDevices } from './push.ts';
import { formatMoment, myTimeZone, timeText } from './routines.ts';
import { REASON } from './RoutinesSection.tsx';
import * as m from '@/paraglide/messages.js';

const WAYS = [
  ['device', m.routine_where_device],
  ['messenger', m.routine_where_messenger],
  ['email', m.routine_where_email],
] as const;

/** The one message of the morning (spec 075): the person's, whichever space it was set in. */
export function Morning() {
  const { space, toast, revision } = useConsole();
  const router = useRouter();
  const devices = useDevices();
  const [mine, setMine] = useState<Routine | null>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let here = true;
    call<{ routine: Routine | null }>('GET', '/v1/me/morning')
      .then((r) => here && setMine(r.routine))
      .catch(() => undefined);
    return () => {
      here = false;
    };
  }, [revision, busy]);
  if (mine === undefined) return null;
  const on = Boolean(mine && !mine.paused);
  const time = mine && 'hour' in mine.when ? timeText(mine.when.hour, mine.when.minute) : '';
  const at = `/v1/spaces/${mine?.spaceId ?? space.id}`;

  async function change(op: Record<string, unknown>, done: string) {
    setBusy(true);
    try {
      await call('POST', `${at}/changes`, { via: 'console', ops: [op] });
      await router.invalidate();
      toast(done);
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  const update = (values: Record<string, unknown>, done: string) =>
    change({ op: 'routine.update', routine: mine!.id, values }, done);
  async function now() {
    setBusy(true);
    try {
      const { state, detail } = await call<{ state: string; detail: string | null }>(
        'POST',
        `${at}/routines/${mine!.id}/run`,
      );
      if (state === 'failed')
        toast(m.routine_failed({ reason: (REASON[detail ?? ''] ?? m.routine_failed_delivery)() }), {
          refused: true,
        });
      else toast(state === 'nothing' ? m.morning_nothing() : m.morning_sent());
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="blk tidy first">
      <div className="tidy-h">
        <div>
          <b id="morning">{m.morning_title()}</b>
          <small>{m.morning_hint()}</small>
        </div>
        <button
          className={`sw${on ? '' : ' off'}`}
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="morning"
          disabled={busy || (!mine && space.role === 'read')}
          onClick={() =>
            void (mine
              ? update({ paused: on }, on ? m.morning_off() : m.morning_on())
              : change(
                  {
                    op: 'routine.create',
                    routine: {
                      when: { kind: 'daily', hour: 7, minute: 30 },
                      what: { kind: 'morning' },
                      where: devices.devices.length ? 'device' : 'email',
                      timeZone: myTimeZone(),
                    },
                  },
                  m.morning_on(),
                ))
          }
        />
      </div>
      {mine && on ? (
        <>
          <div className="tidy-set">
            <label>
              <span>{m.tidy_hour()}</span>
              <input
                key={time}
                className="finp"
                type="time"
                defaultValue={time}
                disabled={busy}
                onBlur={(e) => {
                  const [hour, minute] = e.target.value.split(':').map(Number);
                  if (e.target.value && e.target.value !== time)
                    void update({ when: { ...mine.when, hour, minute } }, m.toast_saved());
                }}
              />
            </label>
            <label>
              <span>{m.morning_where()}</span>
              <select
                className="finp"
                value={mine.where ?? 'email'}
                disabled={busy}
                onChange={(e) => void update({ where: e.target.value }, m.toast_saved())}
              >
                {WAYS.map(([where, label]) => (
                  <option key={where} value={where}>
                    {label()}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="tidy-now">
            <small>
              <OnDevice>
                {mine.nextRunAt ? m.morning_next({ when: formatMoment(mine.nextRunAt) }) : null}
              </OnDevice>
            </small>
            <button className="btn sm" type="button" disabled={busy} onClick={() => void now()}>
              {m.morning_try()}
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}
