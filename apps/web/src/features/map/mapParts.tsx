import type { Type } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { holderById, HolderMark } from '@/shared/words/holders.tsx';
import type { Access } from '@/features/connections/index.ts';
import * as m from '@/paraglide/messages.js';

/** What is plugged into the space, for the doors above the map. */
export interface MapDoors {
  accesses: Access[];
  drive: boolean | null;
  calendar: boolean | null;
  messenger: boolean | null;
}

/** The topic's own mark, the same as in the bar. */
export function AppMark({ id }: Readonly<{ id: string | null }>) {
  const { structure } = useConsole();
  const holder = id ? holderById(structure, id) : null;
  return holder ? <HolderMark holder={holder} /> : null;
}

/** Whether a collection sits in an app of the space (one whose app is gone counts as on its own). */
export function inApp(t: Type, apps: { id: string }[]) {
  return t.appId !== null && apps.some((a) => a.id === t.appId);
}

export const KIND: Record<string, () => string> = {
  text: m.kind_text,
  date: m.kind_date,
  money: m.kind_money,
  number: m.kind_number,
  choice: m.kind_choice,
  checkbox: m.kind_checkbox,
  file: m.kind_file,
  link: m.kind_link,
  person: m.kind_person,
  rollup: m.kind_rollup,
  formula: m.kind_formula,
};
