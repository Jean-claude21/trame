import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import type { TableSettings, Names } from '@trame/contracts';
import { type View, type Entry, type Type, canAddIn } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { type Holder, viewScope } from '@/shared/words/holders.tsx';
import { TypeTable } from './Grid.tsx';
import { useChips, useOrigins } from './Chips.tsx';
import { Mark, wornByType } from '@/shared/words/looks.tsx';
import * as m from '@/paraglide/messages.js';

/** The views that read today's date. */
export const CLOCKED = new Set<string>(['calendar', 'timeline', 'tracker', 'chart', 'overview']);

/** The holder's own table, first tab when no saved view is a table (mockup's first tab). */
export const tableView = (holder: Holder): View => ({
  id: '',
  ...viewScope(holder),
  name: m.view_table(),
  kind: 'table',
  filter: {},
  tables: {},
  mode: null,
  layout: {},
  pinned: false,
});

export const countBy = (entries: Entry[]) => {
  const counts: Record<string, number> = {};
  for (const e of entries) counts[e.typeId] = (counts[e.typeId] ?? 0) + 1;
  return counts;
};

/** A dashboard one tab away, proposed and kept only once saved (spec 088). */
export const DASH = 'dashboard';
export const dashView = (holder: Holder): View => ({
  ...tableView(holder),
  id: DASH,
  name: m.dash_tab(),
  kind: 'overview',
});

export function TableView({
  types,
  entries,
  selected,
  filtered,
  tables,
  names,
  tools,
  onSettings,
}: Readonly<{
  types: Type[];
  entries: Entry[];
  selected: string | undefined;
  filtered: boolean;
  tables: Record<string, TableSettings>;
  names: Names;
  /** The settings of one collection, shown over its table when there are several. */
  tools: (type: Type) => ReactNode;
  onSettings: (type: string, next: TableSettings) => void;
}>) {
  const { space, structure } = useConsole();
  return (
    <>
      {types.map((type) => (
        <section key={type.id} className="type-block">
          {types.length > 1 ? (
            <div className="sec-h">
              <Mark worn={wornByType(structure, type)} size="small" />
              <h3>{type.name}</h3>
              <div className="sp" />
              {canAddIn(space, type.id) ? (
                <Link
                  className="lk"
                  to="."
                  search={(p: Record<string, unknown>) => ({ ...p, add: type.id, e: undefined })}
                >
                  <Icon name="i-plus" />
                  {m.add()}
                </Link>
              ) : null}
            </div>
          ) : null}
          {types.length > 1 ? tools(type) : null}
          <OneTable
            type={type}
            entries={entries.filter((e) => e.typeId === type.id)}
            selected={selected}
            filtered={filtered || Boolean(tables[type.id]?.where)}
            settings={tables[type.id] ?? {}}
            onSettings={(next) => onSettings(type.id, next)}
            names={names}
          />
        </section>
      ))}
    </>
  );
}

function OneTable({ entries, ...rest }: Parameters<typeof TypeTable>[0]) {
  const { type, settings } = rest;
  const { kept, chips } = useChips(type, entries, settings.chips);
  const origin = useOrigins(type, Boolean(settings.origin));
  return (
    <>
      {chips}
      <TypeTable {...rest} entries={kept} origin={origin} />
    </>
  );
}
