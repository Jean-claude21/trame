import { useEffect, useState } from 'react';
import { call } from '@/shared/data/api.ts';

export type FollowWay = 'reference' | 'copy' | 'follow';
export interface Follow {
  id: string;
  spaceId: string;
  typeId: string;
  tool: string;
  toolName: string;
  placeName: string;
  way: FollowWay;
  sends: boolean;
  /** Its tool has a page of its own, with its places and figures. */
  ownPage: boolean;
  lastAt: string | null;
  problem: string | null;
  problemAt: string | null;
  toSettle: number;
  /** What may already be there, and waits for a word. */
  toSay: number;
}
export type ClashValue = string | number | boolean | string[] | null;
export interface Clash {
  follow: string;
  entry: string;
  title: string;
  tool: string;
  detail: string;
  label: string;
  here: ClashValue;
  there: ClashValue;
}
export interface Origin {
  tool: string;
  name: string;
  place: string;
  link: string | null;
  gone: boolean;
  follow: string;
  /** Two things kept as one: they can be taken apart. */
  joined: boolean;
}
export type Told = { label: string; value: ClashValue; unit?: string }[];
/** What came from a tool and may be an entry already here (spec 130). */
export interface Same {
  follow: string;
  /** The tool, by its identifier and by its name. */
  source: string;
  tool: string;
  item: string;
  there: Told;
  entries: { id: string; title: string; values: Told }[];
  /** Nothing beside it: what is this? One answer for all those alike (spec 135). */
  what?: { like: string; count: number; sorts: Sort[] };
}
/** What a line of a tool can be; `side`: only when it goes out, or only when it comes in. */
export interface Sort {
  id: string;
  name: string;
  side?: -1 | 1;
}

export const settleClash = (c: Clash, keep: 'here' | 'there') =>
  call('POST', `/v1/me/follows/${c.follow}/settle`, { entry: c.entry, detail: c.detail, keep });

/** Where an entry comes from, and what waits for a choice on it (spec 110). */
export function useOrigin(entry: string, revision: number) {
  const [found, setFound] = useState<{ origins: Origin[]; clashes: Clash[] }>();
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let here = true;
    void (async () => {
      const { origins } = await call<{ origins: Origin[] }>('GET', `/v1/me/origins/${entry}`);
      const clashes = origins.length
        ? (await call<{ clashes: Clash[] }>('GET', '/v1/me/follows/clashes')).clashes
        : [];
      if (here) setFound({ origins, clashes: clashes.filter((c) => c.entry === entry) });
    })().catch(() => undefined);
    return () => {
      here = false;
    };
  }, [entry, revision, version]);
  return [found, () => setVersion((v) => v + 1)] as const;
}

/** A list is on screen: what it follows is read again, if it was not just now. */
export function useOpened(types: string[]) {
  const key = types.join(' ');
  useEffect(() => {
    for (const type of key.split(' ').filter(Boolean))
      void call('POST', `/v1/me/follows/opened/${type}`).catch(() => undefined);
  }, [key]);
}
