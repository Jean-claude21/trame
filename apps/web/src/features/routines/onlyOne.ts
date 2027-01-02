import { useEffect, useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { call } from '@/shared/data/api.ts';
import type { Routine, RoutineInput } from '@/shared/data/routineShapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import * as m from '@/paraglide/messages.js';
import { useDevices } from '@/shared/data/push.ts';
import { myTimeZone } from '@/shared/words/routines.ts';
import { REASON } from './reasons.ts';

/** A routine the person has only one of (spec 075, 083), whichever space holds it, read at `path`. */
export function useOnlyOne(path: string) {
  const { space, toast, revision } = useConsole();
  const router = useRouter();
  const devices = useDevices();
  const [mine, setMine] = useState<Routine | null>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let here = true;
    call<{ routine: Routine | null }>('GET', path)
      .then((r) => here && setMine(r.routine))
      .catch(() => undefined);
    return () => {
      here = false;
    };
  }, [path, revision, busy]);
  const at = `/v1/spaces/${mine?.spaceId ?? space.id}`;

  async function change(op: Record<string, unknown>, done: string): Promise<boolean> {
    setBusy(true);
    try {
      await call('POST', `${at}/changes`, { via: 'console', ops: [op] });
      await router.invalidate();
      toast(done);
      return true;
    } catch (error) {
      toast(failure(error), { refused: true });
      return false;
    } finally {
      setBusy(false);
    }
  }
  /** Where it speaks from the start: what is ready, the nearest first. */
  async function nearest() {
    if (devices.devices.length) return 'device' as const;
    const linked = await call<{ linked: boolean }>('GET', '/v1/messenger').then(
      (s) => s.linked,
      () => false,
    );
    return linked ? ('messenger' as const) : ('email' as const);
  }
  return {
    mine,
    busy,
    on: Boolean(mine && !mine.paused),
    locked: busy || (!mine && space.role === 'read'),
    update: (values: Record<string, unknown>, done: string) =>
      change({ op: 'routine.update', routine: mine!.id, values }, done),
    create: async (routine: Pick<RoutineInput, 'when' | 'what'>, done: string) =>
      change(
        {
          op: 'routine.create',
          routine: { ...routine, where: await nearest(), timeZone: myTimeZone() },
        },
        done,
      ),
    /** Runs it at once, and says how it went. */
    async now(said: { sent: string; nothing: string }) {
      setBusy(true);
      try {
        const { state, detail } = await call<{ state: string; detail: string | null }>(
          'POST',
          `${at}/routines/${mine!.id}/run`,
        );
        const why = REASON[detail ?? ''];
        if (state === 'failed')
          toast(m.routine_failed({ reason: (why ?? m.routine_failed_delivery)() }), {
            refused: true,
          });
        else if (state === 'sent' && why) toast(m.routine_partly_sent({ reason: why() }));
        else toast(state === 'nothing' ? said.nothing : said.sent);
        await router.invalidate();
      } catch (error) {
        toast(failure(error), { refused: true });
      } finally {
        setBusy(false);
      }
    },
  };
}
