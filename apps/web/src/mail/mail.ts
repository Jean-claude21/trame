import { useEffect, useRef, useState } from 'react';
import { mailLogo } from '@trame/design';
import { call, type Value } from '@/console/api.ts';
import { myTimeZone } from '@/console/routines.ts';
import type { Tool } from '@/console/tools.ts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';

export interface Box {
  id: string;
  name: string;
  preset: string | null;
  email: string | null;
  state: Tool['state'];
  paused: boolean;
  detail: string | null;
  files: boolean;
}
interface Tied {
  id: string;
  type: string;
  title: string;
}
export interface MailItem {
  id: string;
  spaceId: string;
  box: string;
  from: string;
  name: string;
  subject: string;
  date: string;
  url: string | null;
  kind: 'reply' | 'know' | 'rest';
  summary: string;
  draft: string;
  state: 'open' | 'done';
  entry: Tied | null;
  maybe: Tied[];
  change: { id: string; values: Record<string, Value>; before: Record<string, Value> } | null;
}
export interface Leaving {
  id: string;
  box: string;
  at: string;
  to: string[];
  subject: string;
  files: number;
  why: string;
  state?: 'waiting' | 'running' | 'done' | 'failed';
}
export interface Mail {
  boxes: Box[];
  offers: { id: string; name: string; address: string; ready: boolean }[];
  items: MailItem[];
  /** How many of the last days are left where they are. */
  rest: number;
  rule: string;
  box: string | null;
  sortedAt: string | null;
  /** Whether Trame's AI is there to sort and write. */
  writes: boolean;
  sent: Leaving[];
  scheduled: Leaving[];
}
export interface Sorting {
  found: number;
  closed: { box: string; words: string }[];
  unsorted: string | null;
  more: boolean;
}
/** How many parts one opening reads, each shown as it comes; the next opening goes on. */
const PARTS = 6;
export interface Found {
  id: string;
  box: string;
  from: string;
  name: string;
  subject: string;
  date: string;
}

export const isOpen = (box: Box) => !box.paused && box.state === 'connected';
export const logoOf = (box: Box | undefined) => mailLogo(box?.preset ?? null, box?.email ?? null);

/** « 08:42 » today, « 27 déc. » before. */
export function whenOf(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const tag = getLocale() === 'en' ? 'en-GB' : 'fr-FR';
  if (at.toDateString() === new Date().toDateString())
    return at.toLocaleTimeString(tag, { hour: '2-digit', minute: '2-digit' });
  return at.toLocaleDateString(tag, { day: 'numeric', month: 'short' });
}

/**
 * Has what came sorted, when the page opens and when a mailbox is added: the server does it again only after a while, and
 * nothing asks it to in between.
 */
export function useSorting(space: string, boxes: number, onFound: () => Promise<void>) {
  const [reading, setReading] = useState(false);
  const [last, setLast] = useState<Sorting | null>(null);
  const found = useRef(onFound);
  found.current = onFound;
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  async function sort(now = false) {
    setReading(true);
    try {
      for (let part = 0; part < PARTS && here.current; part += 1) {
        const sorted = await call<Sorting>('POST', `/v1/spaces/${space}/mail/sort`, {
          timeZone: myTimeZone(),
          now: now || part > 0,
        });
        setLast(sorted);
        if (sorted.found || sorted.closed.length || now) await found.current();
        if (!sorted.more) break;
      }
    } catch {
      setLast({ found: 0, closed: [], unsorted: 'failed', more: false });
    } finally {
      setReading(false);
    }
  }
  const run = useRef(sort);
  run.current = sort;
  useEffect(() => {
    if (boxes) void run.current();
  }, [space, boxes]);
  return { reading, last, sort };
}

/** The number of messages that wait for an answer, read again after a write. */
export function useWaitingMail(revision: number): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let here = true;
    call<{ count: number }>('GET', '/v1/me/mail/waiting').then(
      (r) => here && setCount(r.count),
      () => undefined,
    );
    return () => {
      here = false;
    };
  }, [revision]);
  return count;
}

export const groupsOf = (items: MailItem[]) =>
  [
    { name: m.mail_to_answer(), items: items.filter((i) => i.kind === 'reply') },
    { name: m.mail_to_know(), items: items.filter((i) => i.kind !== 'reply') },
  ].filter((g) => g.items.length);
