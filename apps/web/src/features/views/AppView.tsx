import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import {
  pruneSettings,
  sortEntries,
  groupEntries,
  type Group,
  stageOf,
  type Names,
  type TableSettings,
  viewKindsFor,
} from '@trame/contracts';
import {
  canApply,
  canAddIn,
  canPropose,
  MAX_ENTRIES,
  type EntriesRead,
  type Entry,
  type Field,
  type Type,
  type View,
} from '@/shared/data/api.ts';
import { AppHead } from './AppHead.tsx';
import { AskHow } from '@/shared/ui/AskHow.tsx';
import { useConsole } from '@/shared/data/context.tsx';
import { useOpened } from '@/features/follows/index.ts';
import { formatValue } from '@/shared/words/format.ts';
import { viewScope, viewsOf, type Holder } from '@/shared/words/holders.tsx';
import { filterEntries, linkedIn, viewEntries } from '@/shared/words/views.ts';
import { ChartView } from './ChartView.tsx';
import { Dashboard } from './dashboard/Dashboard.tsx';
import { FeedView } from './FeedView.tsx';
import { GalleryView } from './GalleryView.tsx';
import { TimelineView } from './TimelineView.tsx';
import { TreeView } from './TreeView.tsx';
import { TrackerView } from './TrackerView.tsx';
import { KanbanView } from './KanbanView.tsx';
import { columnsOf, isNamed, linkText, omit } from '@/shared/words/table.ts';
import { csvOf, saveText } from '@/shared/words/csv.ts';
import { TableTools } from './TableTools.tsx';
import { Calendar } from '@/features/calendar/index.ts';
import { TypeTable } from './Grid.tsx';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { OnDevice } from '@/shared/ui/OnDevice.tsx';

/** The views that read today's date. */
const CLOCKED = new Set<string>(['calendar', 'timeline', 'tracker', 'chart', 'overview']);

/** The holder's own table, first tab when no saved view is a table (mockup's first tab). */
const tableView = (holder: Holder): View => ({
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

const countBy = (entries: Entry[]) => {
  const counts: Record<string, number> = {};
  for (const e of entries) counts[e.typeId] = (counts[e.typeId] ?? 0) + 1;
  return counts;
};

/** A dashboard one tab away, proposed and kept only once saved (spec 088). */
const DASH = 'dashboard';
const dashView = (holder: Holder): View => ({
  ...tableView(holder),
  id: DASH,
  name: m.dash_tab(),
  kind: 'overview',
});

function TableView({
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
  const { space } = useConsole();
  return (
    <>
      {types.map((type) => (
        <section key={type.id} className="type-block">
          {types.length > 1 ? (
            <div className="sec-h">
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
          <TypeTable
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

type Choice = Extract<Field, { kind: 'choice' }>;

/**
 * An app or a collection on its own (mockup `V.app`, spec 021): its saved views in tabs, a word
 * filter, « Structure » and « Ajouter ». A view whose layout the fields no longer allow shows as a
 * table.
 */
export function AppView({
  holder,
  read,
  selected,
  viewId,
  query,
  only,
  draft = {},
}: Readonly<{
  holder: Holder;
  /** What the page read: its collections' entries are shown, the others are what they link to. */
  read: EntriesRead;
  selected: string | undefined;
  viewId: string | undefined;
  query: string;
  /** One collection chosen among several, from `?t=` (audit 028). */
  only?: string;
  /** Settings not saved yet, by collection, from `?set=` (spec 033). */
  draft?: Record<string, TableSettings> | undefined;
}>) {
  const { viewer, space, structure, submit } = useConsole();
  const navigate = useNavigate();
  const [filterOpen, setFilterOpen] = useState(Boolean(query));
  const chosen = holder.types.find((t) => t.id === only);
  const saved = viewsOf(structure, holder);
  // The table is always there: saved views come after it, unless one of them is a table.
  // Of a view shared alone, only that view shows.
  const tabs: View[] =
    saved.some((v) => v.kind === 'table') || space.shared?.kind === 'view'
      ? [...saved]
      : [tableView(holder), ...saved];
  if (
    holder.types.length &&
    canPropose(space.role) &&
    !space.shared &&
    !saved.some((v) => v.kind === 'overview')
  )
    tabs.push(dashView(holder));
  const tab = tabs.find((v) => v.id === viewId) ?? tabs[0]!;
  // Not saved yet, it has no id of its own.
  const view = tab.id === DASH ? { ...tab, id: '' } : tab;
  // A view made for some collections shows those, unless one is picked.
  const kept = holder.types.filter((t) => view.filter.types?.includes(t.id));
  const types = chosen ? [chosen] : kept.length ? kept : holder.types;
  useOpened(types.map((t) => t.id));
  const names = {
    ...read.names,
    ...Object.fromEntries(structure.people.map((p) => [p.id, p.name])),
  };
  // As many entries were read as can be: there may be more.
  const partial = read.entries.length === MAX_ENTRIES;
  const entries = read.entries.filter((e) => types.some((t) => t.id === e.typeId));
  const linked = linkedIn(structure, read.entries, read.linked, viewer.id);
  const kind = viewKindsFor(types).includes(view.kind) ? view.kind : 'table';
  // What is set on the screen takes the place of what the view keeps, collection by collection.
  const tables = Object.fromEntries(
    types.map((t) => [
      t.id,
      pruneSettings(t.fields, draft[t.id] ?? view.tables[t.id] ?? {}, linked),
    ]),
  );
  // The panels show the settings as typed, a condition half written included.
  const asSet = (type: string): TableSettings => draft[type] ?? view.tables[type] ?? {};
  const drafted = types.some((t) => draft[t.id]);
  const narrowed = types.some((t) => tables[t.id]?.where);
  const shown = filterEntries(
    viewEntries(entries, types, view.filter, tables, linked),
    structure,
    query,
    names,
  );
  // A filter always shows; so does what is not saved.
  const barOpen = filterOpen || Boolean(query) || narrowed || drafted;
  // The whole space adds nowhere in particular: each collection has its own « Ajouter ».
  const first =
    holder.whole && !space.shared ? undefined : types.find((t) => canAddIn(space, t.id));
  const search = (patch: Record<string, unknown>) =>
    void navigate({
      to: '.',
      search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }),
      replace: true,
    });
  const setTable = (type: string, next: TableSettings) => {
    const rest = omit(draft, type);
    const same = JSON.stringify(next) === JSON.stringify(view.tables[type] ?? {});
    const all = same ? rest : { ...rest, [type]: next };
    search({ set: Object.keys(all).length ? all : undefined });
  };
  const [saving, setSaving] = useState(false);
  // On a phone: choosing several entries.
  const [picking, setPicking] = useState(false);
  async function save() {
    setSaving(true);
    const changed = Object.fromEntries(
      types.filter((t) => draft[t.id]).map((t) => [t.id, tables[t.id]!]),
    );
    const change = view.id
      ? await submit(
          { ops: [{ op: 'view.update', view: view.id, values: { tables: changed } }] },
          m.toast_view_saved(),
        )
      : await submit(
          {
            ops: [
              {
                op: 'view.create',
                view: { ...viewScope(holder), name: view.name, kind: 'table', tables: changed },
              },
            ],
          },
          m.toast_view_created({ name: view.name }),
        );
    setSaving(false);
    // Proposed, it waits: the screen keeps what was set.
    if (change?.state !== 'applied') return;
    search({ set: undefined, v: view.id || change.effects[0]?.id });
  }
  /** The rows and columns on screen, as a file a spreadsheet opens (spec 035). */
  const exportTable = (type: Type) => {
    const mine = shown.filter((e) => e.typeId === type.id);
    const reading = { names, locale: getLocale() };
    const sorted = sortEntries(mine, type.fields, tables[type.id]?.sort, reading);
    // Grouped, the rows go group after group, as on screen; one in several groups is written once.
    const inside = (list: Group<Entry>[]): Entry[] =>
      list.flatMap((g) => (g.groups.length ? inside(g.groups) : g.entries));
    const groups = groupEntries(sorted, type.fields, tables[type.id]?.group, reading);
    const rows = groups.length ? [...new Set(inside(groups))] : sorted;
    const csv = csvOf(columnsOf(type, tables[type.id]?.columns), rows, {
      french: getLocale() === 'fr',
      yes: m.value_yes(),
      no: m.value_no(),
      text: (f, v) => (isNamed(f) ? linkText(f, v, names) : formatValue(f, v)),
    });
    saveText(`${type.name.replace(/[\\/:*?"<>|]/g, ' ').trim()}.csv`, 'text/csv', csv);
  };
  const tools = (type: Type) =>
    barOpen ? (
      <TableTools
        type={type}
        settings={asSet(type.id)}
        onChange={(next) => setTable(type.id, next)}
        kind={kind}
      >
        <button className="btn sm ghost" type="button" onClick={() => exportTable(type)}>
          <Icon name="i-file" />
          {m.table_export()}
        </button>
      </TableTools>
    ) : null;
  // The overview shows the figures chosen under a table's columns: this view's, else the first one's.
  const figures = types.some((t) => tables[t.id]?.summary)
    ? tables
    : (saved.find((v) => v.kind === 'table')?.tables ?? {});
  // Its stages: those this view says, else those of the first columns saved here.
  const board = saved.find((v) => v.kind === 'kanban');
  const followed = [view, board].flatMap((v) =>
    types.flatMap((t) => {
      const asked = (v === view ? tables[t.id] : v?.tables[t.id])?.stage;
      const stage = asked || v?.kind === 'kanban' ? stageOf(t.fields, asked) : null;
      return stage ? [{ staged: t, stage: stage as Choice }] : [];
    }),
  )[0];
  // A condition still being filled in stays in its panel.
  const keepWhere = (type: string, next: TableSettings) => {
    const rest = omit(next, 'where');
    const { where } = asSet(type);
    setTable(type, where ? { ...rest, where } : rest);
  };
  /** Collection after collection as each is sorted; sorted by nothing, the newest of all first. */
  const inOrder = () =>
    types.some((t) => tables[t.id]?.sort?.length)
      ? types.flatMap((t) =>
          sortEntries(
            shown.filter((e) => e.typeId === t.id),
            t.fields,
            tables[t.id]?.sort,
            { names, locale: getLocale() },
          ),
        )
      : shown;
  /** A branch reads in the order it was written, unless the collection is sorted. */
  const treeOrder = () => {
    const sorted = tables[view.layout.tree?.type ?? '']?.sort?.length;
    return sorted ? inOrder() : [...shown].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  };
  const body = () => {
    const props = { types, entries: shown };
    switch (kind) {
      case 'kanban':
        return (
          <KanbanView
            {...props}
            tables={tables}
            names={names}
            tools={tools}
            onSettings={keepWhere}
          />
        );
      case 'calendar':
        return <Calendar key={view.id} types={types} entries={shown} opens={view.mode} />;
      case 'timeline':
        return (
          <TimelineView
            key={view.id}
            {...props}
            spans={view.layout.spans}
            tables={tables}
            names={names}
          />
        );
      case 'tree':
        return (
          <TreeView
            key={view.id}
            view={view}
            type={types.find((t) => t.id === view.layout.tree?.type)}
            all={entries}
            shown={treeOrder()}
            settings={tables[view.layout.tree?.type ?? '']}
            names={names}
          />
        );
      case 'feed':
        return (
          <FeedView key={view.id} types={types} entries={inOrder()} tables={tables} names={names} />
        );
      case 'tracker':
        return (
          <TrackerView
            key={view.id}
            view={view}
            entries={read.entries}
            held={holder.types.map((t) => t.id)}
            rows={shown}
          />
        );
      case 'gallery':
        return <GalleryView types={types} entries={inOrder()} tables={tables} names={names} />;
      case 'chart':
        return (
          <div className="pb">
            <section className="blk ch-page">
              <ChartView
                key={view.id}
                chart={view.layout.chart}
                type={types.find((t) => t.id === view.layout.chart?.type)}
                entries={shown}
                names={names}
                name={view.name}
                viewId={view.id}
              />
            </section>
          </div>
        );
      case 'overview':
        return (
          <Dashboard
            {...props}
            key={view.id}
            view={view}
            holder={holder}
            all={read.entries}
            names={names}
            tables={figures}
            staged={followed?.staged}
            stage={followed?.stage ?? null}
          />
        );
      default:
        return (
          <TableView
            {...props}
            selected={selected}
            filtered={Boolean(query)}
            tables={tables}
            names={names}
            tools={tools}
            onSettings={keepWhere}
          />
        );
    }
  };
  return (
    <>
      <AppHead
        holder={holder}
        types={types}
        tabs={tabs}
        tab={tab}
        view={view}
        picked={chosen?.id}
        onPicked={(t) => search({ t, e: undefined })}
        filter={
          tab.id === DASH ? undefined : { open: barOpen, toggle: () => setFilterOpen(!filterOpen) }
        }
        picking={
          kind === 'table' && canApply(space.role) ? { on: picking, set: setPicking } : undefined
        }
        addTo={first?.id}
        counts={countBy(read.entries)}
      />
      {barOpen ? (
        <div className="filterbar">
          <span className="fb-q">
            <Icon name="i-search" />
            <input
              className="finp"
              value={query}
              placeholder={m.filter_placeholder()}
              aria-label={m.filter_placeholder()}
              autoFocus={filterOpen && !query}
              onChange={(e) => search({ q: e.target.value || undefined })}
            />
            {query ? (
              <button
                className="btn sm ghost"
                type="button"
                onClick={() => search({ q: undefined })}
              >
                {m.filter_clear()}
              </button>
            ) : null}
          </span>
          {types.length === 1 ? (
            tools(types[0]!)
          ) : kind === 'table' || kind === 'kanban' ? null : (
            <span className="muted">{m.tool_pick_one()}</span>
          )}
          {drafted ? (
            <span className="fb-save">
              <span className="muted">{m.table_not_saved()}</span>
              {canPropose(space.role) && !space.shared ? (
                <button
                  className="btn sm pri"
                  type="button"
                  disabled={saving}
                  onClick={() => void save()}
                >
                  {canApply(space.role) ? m.table_save() : m.propose_submit()}
                </button>
              ) : null}
              <button
                className="btn sm ghost"
                type="button"
                onClick={() => search({ set: undefined })}
              >
                {m.table_reset()}
              </button>
            </span>
          ) : null}
        </div>
      ) : null}
      {partial ? (
        <p className="capture-hint warnc">{m.entries_partial({ count: MAX_ENTRIES })}</p>
      ) : null}
      {types.length === 1 && types[0]!.id === space.captureTypeId ? (
        <p className="capture-hint">{m.capture_page_hint()}</p>
      ) : null}
      <div className={`vbody${picking ? ' picking' : ''}`}>
        {types.length === 0 ? (
          <div className="empty big">
            <b>{m.app_no_types()}</b>
            <p>{m.app_no_types_lead()}</p>
            {space.shared ? null : <AskHow question={m.how_start({ name: holder.name })} />}
          </div>
        ) : entries.length === 0 && kind !== 'tracker' && kind !== 'tree' ? (
          <div className="empty big">
            <b>{m.app_empty()}</b>
            <p>{m.app_empty_lead()}</p>
            {first ? (
              <Link
                className="btn pri"
                to="."
                search={(p: Record<string, unknown>) => ({ ...p, add: first.id })}
              >
                <Icon name="i-plus" />
                {m.add()}
              </Link>
            ) : null}
            {space.shared ? null : <AskHow question={m.how_fill({ name: holder.name })} />}
          </div>
        ) : CLOCKED.has(kind) ? (
          <OnDevice>{body()}</OnDevice>
        ) : (
          body()
        )}
      </div>
    </>
  );
}
