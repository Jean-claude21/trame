import { useMemo } from 'react';
import type { Names, Period } from '@trame/contracts';
import { canPropose, type Entry, type View } from './api.ts';
import { ChartView } from './ChartView.tsx';
import { TimelineView } from './TimelineView.tsx';
import { TreeView } from './TreeView.tsx';
import { TrackerView } from './TrackerView.tsx';
import { useConsole } from './context.tsx';
import { formatWhen, titleOf, typeById } from './format.ts';
import { holderOfType, HolderLink, type Holder } from './holders.tsx';
import { datedEntries, linkedIn, viewEntries } from './views.ts';
import * as m from '@/paraglide/messages.js';

/** The entries a saved view keeps, wherever it is shown. */
export function useViewEntries(view: View, holder: Holder | null, entries: Entry[]): Entry[] {
  const { viewer, structure } = useConsole();
  return useMemo(
    () =>
      holder
        ? viewEntries(
            entries,
            holder.types,
            view.filter,
            view.tables,
            linkedIn(structure, entries, {}, viewer.id),
          )
        : [],
    [view, holder, entries, structure, viewer.id],
  );
}

/**
 * What a saved view shows in a small space, on the home page or in a dashboard (specs 023, 042): its
 * chart, else its first entries, soonest first when dated; a box left unticked is ticked from here.
 */
export function ViewBlock({
  view,
  kept,
  holder,
  entries,
  held,
  names = {},
  period,
}: Readonly<{
  view: View;
  kept: Entry[];
  holder: Holder;
  /** What the page read, and the collections it read. */
  entries: Entry[];
  held: string[];
  names?: Names;
  period?: Period | undefined;
}>) {
  const { space, structure, submit } = useConsole();
  if (view.kind === 'chart')
    return (
      <ChartView
        chart={view.layout.chart}
        type={typeById(structure, view.layout.chart?.type ?? '') ?? undefined}
        entries={kept}
        names={names}
        name={view.name}
        viewId={view.id}
        period={period}
      />
    );
  if (view.kind === 'tracker')
    return <TrackerView view={view} entries={entries} held={held} rows={kept} compact />;
  if (view.kind === 'tree')
    return (
      <TreeView
        view={view}
        type={typeById(structure, view.layout.tree?.type ?? '') ?? undefined}
        all={entries}
        shown={[...kept].sort((a, b) => a.createdAt.localeCompare(b.createdAt))}
        compact
      />
    );
  if (view.kind === 'timeline')
    return <TimelineView types={holder.types} entries={kept} spans={view.layout.spans} compact />;
  const dated = datedEntries(kept, holder.types);
  const order = [
    ...dated.map((d) => d.entry),
    ...kept.filter((e) => !dated.some((d) => d.entry.id === e.id)),
  ];
  const whenOf = (entry: Entry) => dated.find((d) => d.entry.id === entry.id)?.date;
  const box = (entry: Entry) =>
    typeById(structure, entry.typeId)?.fields.find(
      (f) => f.kind === 'checkbox' && entry.values[f.key] !== true,
    );
  return (
    <>
      {order.slice(0, 6).map((entry) => {
        const tick = canPropose(space.role) ? box(entry) : undefined;
        const when = whenOf(entry);
        return (
          <div className="it" key={entry.id}>
            {tick ? (
              <input
                type="checkbox"
                className="fcheck"
                aria-label={m.home_tick({ field: tick.label, title: titleOf(entry) })}
                onChange={() =>
                  void submit(
                    {
                      ops: [{ op: 'entry.update', entry: entry.id, values: { [tick.key]: true } }],
                    },
                    m.home_ticked({ title: titleOf(entry) }),
                  )
                }
              />
            ) : null}
            <HolderLink
              className="body"
              space={space.id}
              holder={holderOfType(structure, typeById(structure, entry.typeId)!)}
              search={{ e: entry.id }}
            >
              <b>{titleOf(entry)}</b>
              <small>
                {typeById(structure, entry.typeId)?.name}
                {when ? ` · ${formatWhen(when)}` : ''}
              </small>
            </HolderLink>
          </div>
        );
      })}
      {kept.length ? null : <div className="empty">{m.home_pinned_empty()}</div>}
    </>
  );
}
