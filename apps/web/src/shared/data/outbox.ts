import { useCallback, useEffect, useState } from 'react';
import { ApiError, call, readSpace } from './api.ts';
import type { Change } from './shapes.ts';
import { quickValues, typeById } from '@/shared/words/format.ts';

/** Something written without a network (spec 075): the words of a note, or a batch as it was made. */
export interface Kept {
  id: string;
  account: string;
  space: string;
  text?: string;
  ops?: unknown[];
}
/** What another app shared, waiting for the person's choice. */
export interface Shared {
  text: string;
  files: File[];
}
interface Outbox {
  add: (item: Omit<Kept, 'id'>) => Promise<unknown>;
  all: (account: string) => Promise<Kept[]>;
  drop: (id: string) => Promise<unknown>;
  setHere: (here: { account: string; space: string }) => Promise<unknown>;
  leave: () => Promise<unknown>;
  share: () => Promise<Shared | undefined>;
  dropShare: () => Promise<unknown>;
}
declare global {
  interface Window {
    trameOutbox?: Outbox;
  }
}
let loading: Promise<Outbox> | undefined;
/** The same small store the service worker and the offline page use: one script for the three. */
export const outbox = (): Promise<Outbox> =>
  (loading ??= new Promise((done, fail) => {
    if (window.trameOutbox) return done(window.trameOutbox);
    const script = document.createElement('script');
    script.src = '/outbox.js';
    script.onload = () => done(window.trameOutbox!);
    script.onerror = () => {
      loading = undefined;
      fail(new Error('outbox'));
    };
    document.head.append(script);
  }));

const CHANGED = 'trame:outbox';
/** Whether the server was not reached: nothing was written, so it can be sent later. */
export const unreached = (error: unknown) =>
  error instanceof TypeError ||
  (error instanceof ApiError && [502, 503, 504].includes(error.status));

/** Keeps new entries for later. Other changes are not: they would apply to what is no longer there. */
export async function keepForLater(
  account: string,
  space: string,
  ops: unknown[],
): Promise<boolean> {
  if (!ops.length || !ops.every((o) => (o as { op?: string }).op === 'entry.create')) return false;
  try {
    await (await outbox()).add({ account, space, ops });
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(CHANGED));
  return true;
}

async function send(item: Kept): Promise<void> {
  let ops = item.ops;
  if (!ops) {
    const at = await readSpace(item.space);
    const type = at && typeById(at.structure, at.space.captureTypeId);
    if (!type) throw new ApiError('capture_missing', 409);
    ops = [{ op: 'entry.create', type: type.id, values: quickValues(type, item.text ?? '') }];
  }
  await call<Change>('POST', `/v1/spaces/${item.space}/changes`, { via: 'console', ops });
}

/** What waits on this device for this person: sent on opening and when the network is back. */
export function useOutbox(
  account: string,
  space: string,
  told: { sent: () => void; refused: (error: unknown) => void },
) {
  const [count, setCount] = useState(0);
  const look = useCallback(
    async () => setCount((await (await outbox()).all(account)).length),
    [account],
  );
  const flush = useCallback(async () => {
    const box = await outbox();
    // Two tabs open do not send the same note twice.
    const all = async () => {
      let sent = 0;
      for (const item of await box.all(account)) {
        try {
          await send(item);
          await box.drop(item.id);
          sent += 1;
        } catch (error) {
          // Refused, it stays here: words are never lost.
          if (unreached(error)) break;
          told.refused(error);
        }
      }
      return sent;
    };
    const sent = navigator.locks ? await navigator.locks.request('trame-outbox', all) : await all();
    if (sent) told.sent();
    await look();
  }, [account, look, told]);
  useEffect(() => {
    const quiet = (work: () => Promise<unknown>) => () => void work().catch(() => undefined);
    const [again, seen] = [quiet(flush), quiet(look)];
    void outbox()
      .then((box) => box.setHere({ account, space }))
      .then(flush)
      .catch(() => undefined);
    window.addEventListener('online', again);
    window.addEventListener(CHANGED, seen);
    return () => {
      window.removeEventListener('online', again);
      window.removeEventListener(CHANGED, seen);
    };
  }, [account, space, flush, look]);
  return { count, flush };
}
