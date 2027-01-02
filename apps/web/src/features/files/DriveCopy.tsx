import { useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { OnDevice } from '@/shared/ui/OnDevice.tsx';
import { call } from '@/shared/data/api.ts';
import type { Routine } from '@/shared/data/routineShapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { connectDrive, useDrive } from './FilesView.tsx';
import { formatMoment, myTimeZone } from '@/shared/words/routines.ts';
import { WithPlus } from '@/shared/ui/WithPlus.tsx';
import { lacksPlus, usePlan } from '@/shared/data/plan.ts';
import * as m from '@/paraglide/messages.js';

/** When most people sleep: the copy may take a few minutes. */
const NIGHT = 3;

/** Settings › Data: the space, readable in the person's own Drive, up to date each night (spec 063). */
export function DriveCopy({ routines }: Readonly<{ routines: Routine[] }>) {
  const { space, viewer, submit, toast } = useConsole();
  const router = useRouter();
  const drive = useDrive();
  const less = lacksPlus(usePlan().mine);
  const [busy, setBusy] = useState(false);
  const [doing, setDoing] = useState('');
  const copy = routines.find((r) => r.what.kind === 'copy' && r.accountId === viewer.id);
  const on = Boolean(copy && !copy.paused);
  const ready = drive?.store === 'local' || drive?.connected;

  /** The first copy may be long: it goes by stretches, and says where it is. */
  async function now() {
    setBusy(true);
    let done = 0;
    try {
      for (;;) {
        const r = await call<{ written: number; removed: number; left: number }>(
          'POST',
          `/v1/spaces/${space.id}/copy`,
        );
        done += r.written + r.removed;
        // Nothing moved although something is left: asking again would not help.
        if (!r.left || !(r.written + r.removed)) break;
        setDoing(m.copy_doing({ done, left: r.left }));
      }
      toast(done ? m.copy_done({ count: done }) : m.copy_same());
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setDoing('');
      setBusy(false);
    }
  }
  async function toggle() {
    setBusy(true);
    const change = await submit(
      {
        ops: [
          copy
            ? { op: 'routine.update', routine: copy.id, values: { paused: on } }
            : {
                op: 'routine.create',
                routine: {
                  when: { kind: 'daily', hour: NIGHT, minute: 0 },
                  what: { kind: 'copy' },
                  timeZone: myTimeZone(),
                },
              },
        ],
      },
      on ? m.copy_off() : m.copy_on(),
    );
    setBusy(false);
    if (!change) return;
    await router.invalidate();
    if (!on) await now();
  }

  return (
    <section className="blk">
      <div className="tidy first">
        <div className="tidy-h">
          <Icon name="l-drive" />
          <div>
            <b id="copy">{m.copy_title()}</b>
            <small>{m.copy_hint({ space: space.name })}</small>
            <small>{m.copy_one_way()}</small>
          </div>
          {less ? (
            <WithPlus />
          ) : ready || copy ? (
            <button
              className={`sw${on ? '' : ' off'}`}
              type="button"
              role="switch"
              aria-checked={on}
              aria-labelledby="copy"
              disabled={busy || space.role === 'read'}
              onClick={() => void toggle()}
            />
          ) : null}
        </div>
        {less ? null : drive && !ready ? (
          <div className="tidy-now">
            <small>{drive.store === 'none' ? m.copy_unavailable() : m.copy_connect()}</small>
            {drive.store === 'drive' ? (
              <button className="btn sm" type="button" onClick={() => void connectDrive()}>
                {m.drive_connect()}
              </button>
            ) : null}
          </div>
        ) : on ? (
          <div className="tidy-now">
            <small role="status">
              <OnDevice>
                {doing ||
                  [
                    copy!.lastRunAt ? m.copy_last({ when: formatMoment(copy!.lastRunAt) }) : null,
                    copy!.nextRunAt ? m.copy_next({ when: formatMoment(copy!.nextRunAt) }) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
              </OnDevice>
            </small>
            <button
              className="btn sm"
              type="button"
              disabled={busy}
              aria-busy={busy}
              onClick={() => void now()}
            >
              {m.copy_now()}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
