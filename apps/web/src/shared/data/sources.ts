import { useEffect, useState } from 'react';
import { BRANDS } from '@trame/design';
import * as m from '@/paraglide/messages.js';
import { call } from './api.ts';
import { useConsole } from './context.tsx';

/** A tool whose places a list of Trame can go with (spec 110). */
export interface Source {
  id: string;
  name: string;
  open: boolean;
  keyAt: string | null;
  receives: boolean;
  /** Opened on its own page, with what it already opened. */
  signsIn: boolean;
  opened: { id: string; name: string; until: string }[];
  /** What it brings has a day: the person says from when. */
  dated: boolean;
}

/** The name of a tool known by its identifier alone, as the bar shows it. */
const NAMES: Record<string, () => string> = { bank: m.source_bank };
export const sourceName = (tool: string) => NAMES[tool]?.() ?? BRANDS[tool]?.name ?? tool;

/** The tools with a page of their own (spec 130); null while they are read. */
export function useSources(): Source[] | null {
  const { revision } = useConsole();
  const [sources, setSources] = useState<Source[] | null>(null);
  useEffect(() => {
    let here = true;
    call<{ sources: Source[] }>('GET', '/v1/me/sources').then(
      (r) => here && setSources(r.sources.filter((s) => s.signsIn)),
      () => here && setSources((was) => was ?? []),
    );
    return () => {
      here = false;
    };
  }, [revision]);
  return sources;
}

/** Every agreement of a tool is over: it reads nothing until one is renewed. */
export const isOver = (s: Source) => {
  const today = new Date().toISOString().slice(0, 10);
  return s.opened.length > 0 && s.opened.every((o) => o.until <= today);
};
