import { useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { OnDevice } from '@/shared/ui/OnDevice.tsx';
import { call } from '@/shared/data/api.ts';
import { canApply } from '@/shared/data/shapes.ts';
import type { Routine } from '@/shared/data/routineShapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import {
  formatMoment,
  isWay,
  myTimeZone,
  throughWays,
  timeText,
  waysIn,
} from '@/shared/words/routines.ts';
import { Ways } from '@/shared/ui/Ways.tsx';
import { useTalk } from '@/shared/data/talk.ts';
import { WithPlus } from '@/shared/ui/WithPlus.tsx';
import { lacksPlus, usePlan } from '@/shared/data/plan.ts';
import * as m from '@/paraglide/messages.js';

/** Late enough for the day's notes, early enough to be read before the night. */
const HOUR = 21;

/** Settings › Space: the quick notes are filed by Trame's AI each day (spec 062), a routine like another. */
export function Tidy({ routines, name }: Readonly<{ routines: Routine[]; name: string }>) {
  const { space, submit, toast } = useConsole();
  const talk = useTalk();
  const router = useRouter();
  const less = lacksPlus(usePlan().mine);
  const [busy, setBusy] = useState(false);
  const tidy = routines.find((r) => r.what.kind === 'tidy');
  const on = Boolean(tidy && !tidy.paused);
  const time = tidy && 'hour' in tidy.when ? timeText(tidy.when.hour, tidy.when.minute) : '';

  async function change(op: Record<string, unknown>, done: string) {
    setBusy(true);
    if (await submit({ ops: [op] }, done)) await router.invalidate();
    setBusy(false);
  }
  const update = (values: Record<string, unknown>, done: string) =>
    change({ op: 'routine.update', routine: tidy!.id, values }, done);
  async function now() {
    setBusy(true);
    try {
      const { state } = await call<{ state: string }>(
        'POST',
        `/v1/spaces/${space.id}/routines/${tidy!.id}/run`,
      );
      toast(
        state === 'failed'
          ? m.routine_failed({ reason: m.routine_failed_delivery() })
          : state === 'nothing'
            ? m.routine_tidy_nothing()
            : m.routine_tried_tidy(),
      );
      await router.invalidate();
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }

  if (!talk.available && !tidy) return <p className="muted tidy">{m.tidy_unavailable()}</p>;
  return (
    <div className="tidy">
      <div className="tidy-h">
        <div>
          <b id="tidy">{m.tidy_title()}</b>
          <small>{m.tidy_hint({ name })}</small>
        </div>
        {less ? (
          <WithPlus />
        ) : (
          <button
            className={`sw${on ? '' : ' off'}`}
            type="button"
            role="switch"
            aria-checked={on}
            aria-labelledby="tidy"
            disabled={busy || space.role === 'read'}
            onClick={() =>
              void (tidy
                ? update({ paused: on }, on ? m.tidy_off() : m.tidy_on())
                : change(
                    {
                      op: 'routine.create',
                      routine: {
                        when: { kind: 'daily', hour: HOUR, minute: 0 },
                        what: { kind: 'tidy' },
                        timeZone: myTimeZone(),
                      },
                    },
                    m.tidy_on(),
                  ))
            }
          />
        )}
      </div>
      {tidy && on && !less ? (
        <>
          <div className="tidy-set">
            <label>
              <span>{m.tidy_hour()}</span>
              <input
                key={time}
                className="finp"
                type="time"
                defaultValue={time}
                disabled={busy || space.role === 'read'}
                onBlur={(e) => {
                  const [hour, minute] = e.target.value.split(':').map(Number);
                  if (e.target.value && e.target.value !== time)
                    void update({ when: { ...tidy.when, hour, minute } }, m.toast_saved());
                }}
              />
            </label>
          </div>
          <Ways
            label={m.tidy_where()}
            ways={waysIn(tidy).filter(isWay)}
            silent={m.tidy_silent()}
            disabled={busy || space.role === 'read'}
            onChange={(ways) => void update(throughWays(tidy, ways), m.toast_saved())}
          />
          <div className="tidy-now">
            <small>
              <OnDevice>
                {tidy.nextRunAt ? m.tidy_next({ when: formatMoment(tidy.nextRunAt) }) : null}
              </OnDevice>
            </small>
            {canApply(space.role) ? (
              <button
                className="btn sm"
                type="button"
                disabled={busy}
                aria-busy={busy}
                onClick={() => void now()}
              >
                {busy ? m.tidy_running() : m.tidy_now()}
              </button>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
