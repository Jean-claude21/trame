import { useMemo } from 'react';
import { Icon } from '@trame/design';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { useOutbox } from '@/shared/data/outbox.ts';
import * as m from '@/paraglide/messages.js';

/** What was written without a network and is not in Trame yet (spec 075); nothing otherwise. */
export function Waiting() {
  const { viewer, space, refresh, toast } = useConsole();
  const told = useMemo(
    () => ({
      sent: () => void refresh().then(() => toast(m.queue_sent())),
      refused: (error: unknown) =>
        toast(m.queue_refused({ reason: failure(error) }), { refused: true }),
    }),
    [refresh, toast],
  );
  const { count, flush } = useOutbox(viewer.id, space.id, told);
  if (!count) return null;
  return (
    <button
      className="btn sm queue"
      type="button"
      title={m.queue_waits_hint()}
      aria-label={m.queue_waits({ count })}
      onClick={() => void flush().catch(() => undefined)}
    >
      <Icon name="i-upload" />
      <span>{m.queue_waits({ count })}</span>
      <b aria-hidden="true">{count}</b>
    </button>
  );
}
