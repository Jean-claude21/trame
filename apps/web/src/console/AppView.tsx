import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { Icon, type IconName } from '@trame/design';
import {
  pruneSettings,
  sortEntries,
  groupEntries,
  type Group,
  stageOf,
  summarize,
  type Names,
  type SummaryOp,
  type TableSettings,
} from '@trame/contracts';
import {
  canApply,
  canPropose,
  fileUrl,
  isImage,
  MAX_ENTRIES,
  type EntriesRead,
  type Entry,
  type Field,
  type Type,
  type View,
  type ViewKind,
} from './api.ts';
import { useConsole } from './context.tsx';
import { daysUntil, formatDate, formatValue, relative, titleOf } from './format.ts';
import { allHolders, HolderLink, HolderMark, viewScope, viewsOf, type Holder } from './holders.tsx';
import { datedEntries, filterEntries, linkedIn, viewEntries, viewKindsFor } from './views.ts';
import { KanbanView } from './KanbanView.tsx';
import { openProps } from './press.ts';
import { columnsOf, isNamed, linkText, omit, SUMMARY_NAME, summaryText } from './table.ts';
import { csvOf, saveText } from './csv.ts';
import { TableTools } from './TableTools.tsx';
import { Calendar } from './Calendar.tsx';
import { TypeTable } from './Grid.tsx';
import { TypeOptions } from './TypeOptions.tsx';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';

export const KIND_ICON: Record<ViewKind, IconName> = {
  table: 'i-table',
  kanban: 'i-kanban',
  calendar: 'i-cal',
  gallery: 'i-gallery',
  overview: 'i-group',
};
export const KIND_NAME: Record<ViewKind, () => string> = {
  table: m.view_table,
  kanban: m.view_kanban,
  calendar: m.view_calendar,
  gallery: m.view_gallery,
  overview: m.view_overview,
};

/** The holder's own table, first tab when no saved view is a table (mockup's first tab). */
const tableView = (holder: Holder): View => ({
  id: '',
  ...viewScope(holder),
  name: m.view_table(),
  kind: 'table',
  filter: {},
  tables: {},
  mode: null,
  pinned: false,
});

function useOpen() {
  const navigate = useNavigate();
  return (id: string) =>
    void navigate({
      to: '.',
      search: (prev: Record<string, unknown>) => ({ ...prev, e: id, add: undefined }),
    });
}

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
              {canPropose(space.role) ? (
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

/** Cards with each entry's files (mockup `VK.gallery`): the first image shows, from the Drive. */
function GalleryView({ types, entries }: Readonly<{ types: Type[]; entries: Entry[] }>) {
  const open = useOpen();
  const { space, files: known } = useConsole();
  const refs = (entry: Entry) => {
    const type = types.find((t) => t.id === entry.typeId);
    return (type?.fields ?? [])
      .filter((f) => f.kind === 'file')
      .flatMap((f) =>
        Array.isArray(entry.values[f.key]) ? (entry.values[f.key] as unknown[]) : [],
      )
      .map((r) => (typeof r === 'string' ? r : (r as { file: string }).file));
  };
  return (
    <div className="pb">
      <div className="gal">
        {entries.map((entry) => {
          const ids = refs(entry);
          const image = ids
            .map((id) => known.find((f) => f.id === id))
            .find((f) => f && isImage(f.mime) && !f.missingSince);
          return (
            <button className="gcard" type="button" key={entry.id} onClick={() => open(entry.id)}>
              <span className="gpv">
                {image ? (
                  <img src={fileUrl(space.id, image)} alt="" loading="lazy" />
                ) : (
                  <Icon name="i-file" />
                )}
              </span>
              <b>{titleOf(entry)}</b>
              <small>
                {types.find((t) => t.id === entry.typeId)?.name} ·{' '}
                {ids.length ? m.value_files({ count: ids.length }) : m.no_file()}
              </small>
            </button>
          );
        })}
      </div>
      <p className="kfoot">{m.entries_count({ count: entries.length })}</p>
    </div>
  );
}

function Kpi({ label, value, note }: Readonly<{ label: string; value: ReactNode; note: string }>) {
  return (
    <div>
      <small>{label}</small>
      <span className="v">{value}</span>
      <div className="d">{note}</div>
    </div>
  );
}

type Choice = Extract<Field, { kind: 'choice' }>;
/** The summaries worth a place in the overview: values, not counts of filled cells. */
const FIGURES: SummaryOp[] = ['sum', 'avg', 'min', 'max'];

/** The app at a glance (mockup `VK.summary`): counts, stages, sums, what comes next. */
function OverviewView({
  types,
  entries,
  tables,
  staged,
  stage,
}: Readonly<{
  types: Type[];
  entries: Entry[];
  /** The collection whose stages are counted, and the choice they follow (spec 034). */
  staged: Type | undefined;
  stage: Choice | null;
  /** Where the figures to show were chosen: under the columns of a table (spec 033). */
  tables: Record<string, TableSettings>;
}>) {
  const open = useOpen();
  const dated = datedEntries(entries, types);
  const ahead = dated.filter((x) => daysUntil(x.date) >= 0);
  const soon = dated.filter(
    (x) => x.field.deadline && daysUntil(x.date) >= 0 && daysUntil(x.date) <= 30,
  );
  const kpis: { label: string; value: ReactNode; note: string }[] = [
    {
      label: m.overview_entries(),
      value: entries.length,
      note: types
        .map((t) => `${t.name} : ${entries.filter((e) => e.typeId === t.id).length}`)
        .join(' · '),
    },
  ];
  if (staged && stage) {
    const last = stage.options[stage.options.length - 1];
    const open = entries.filter((e) => e.typeId === staged.id && e.values[stage.key] !== last);
    kpis.push({
      label: m.overview_open(),
      value: open.length,
      note: m.overview_open_note({ stage: last ?? '' }),
    });
  }
  for (const type of types)
    for (const field of type.fields) {
      const op = tables[type.id]?.summary?.[field.key];
      if (!op || !FIGURES.includes(op)) continue;
      const mine = entries.filter((e) => e.typeId === type.id);
      kpis.push({
        label: `${SUMMARY_NAME[op]()} · ${field.label}`,
        value: summaryText(op, field, summarize(op, field, mine)),
        note: types.length > 1 ? type.name : m.overview_sum_note(),
      });
    }
  if (dated.some((x) => x.field.deadline))
    kpis.push({
      label: m.overview_deadlines(),
      value: soon.length,
      note: soon.length ? m.overview_to_look() : m.overview_nothing_urgent(),
    });
  const stageCounts = stage
    ? stage.options.map((o) => ({
        o,
        n: entries.filter((e) => e.typeId === staged!.id && e.values[stage.key] === o).length,
      }))
    : [];
  const most = Math.max(1, ...stageCounts.map((s) => s.n));
  return (
    <div className="pb" style={{ maxWidth: 980 }}>
      <div className="kpis" style={{ '--n': kpis.length } as React.CSSProperties}>
        {kpis.map((k) => (
          <Kpi key={k.label} {...k} />
        ))}
      </div>
      {stage ? (
        <section className="blk" style={{ marginTop: 16 }}>
          <div className="blk-h">
            <h2>{m.overview_by_stage()}</h2>
          </div>
          <div className="bars">
            {stageCounts.map(({ o, n }) => (
              <div className="br" key={o}>
                <span>{o}</span>
                <span className="tr">
                  <i style={{ width: n ? `${Math.max(2, (n / most) * 100)}%` : 0 }} />
                </span>
                <span className="num" style={{ textAlign: 'right' }}>
                  {n}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <section className="blk" style={{ marginTop: 16 }}>
        <div className="blk-h">
          <h2>{m.overview_coming()}</h2>
        </div>
        {ahead.length ? (
          ahead.slice(0, 4).map((x) => (
            <div className="it click" key={x.entry.id} {...openProps(() => open(x.entry.id))}>
              <span className="t num">{formatDate(x.date).slice(0, 5)}</span>
              <span className="body">
                <b>{titleOf(x.entry)}</b>
                <small>
                  {x.field.label} · {relative(x.date)}
                </small>
              </span>
              <span className="end">
                <Icon name="i-chev" />
              </span>
            </div>
          ))
        ) : (
          <div className="empty">{m.overview_nothing_ahead()}</div>
        )}
      </section>
    </div>
  );
}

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
  const tabsRef = useRef<HTMLDivElement>(null);
  // When the tabs overflow, the chosen one is scrolled into sight.
  useEffect(() => {
    tabsRef.current
      ?.querySelector('.vt.on')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [viewId]);
  const chosen = holder.types.find((t) => t.id === only);
  const saved = viewsOf(structure, holder);
  // The table is always there: saved views come after it, unless one of them is a table.
  const tabs = saved.some((v) => v.kind === 'table') ? saved : [tableView(holder), ...saved];
  const view = tabs.find((v) => v.id === viewId) ?? tabs[0]!;
  // A view made for some collections shows those, unless one is picked.
  const kept = holder.types.filter((t) => view.filter.types?.includes(t.id));
  const types = chosen ? [chosen] : kept.length ? kept : holder.types;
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
  const first = holder.whole ? undefined : types[0];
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
        onlyWhere={kind !== 'table'}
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
  const body = () => {
    const props = { types, entries: shown };
    switch (kind) {
      case 'kanban':
        return <KanbanView {...props} tables={tables} tools={tools} onSettings={keepWhere} />;
      case 'calendar':
        return <Calendar key={view.id} types={types} entries={shown} opens={view.mode} />;
      case 'gallery':
        return <GalleryView {...props} />;
      case 'overview':
        return (
          <OverviewView
            {...props}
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
      <div className="apph">
        <h1>
          <HolderMark holder={holder} />
          {holder.name}
        </h1>
        <div className="vts" ref={tabsRef} role="tablist" aria-label={m.views_label()}>
          {tabs.map((v) => (
            <Link
              key={v.id || 'table'}
              role="tab"
              aria-selected={v === view}
              className={`vt${v === view ? ' on' : ''}`}
              to="."
              search={(p: Record<string, unknown>) => ({
                ...p,
                v: v.id || undefined,
                add: undefined,
                set: undefined,
              })}
            >
              <Icon name={KIND_ICON[v.kind]} />
              {v.name}
            </Link>
          ))}
        </div>
        {view.id && canApply(space.role) ? (
          <Link
            className="iconbtn"
            to="."
            search={(p: Record<string, unknown>) => ({
              ...p,
              add: `view:${view.id}`,
              e: undefined,
            })}
            aria-label={m.view_edit({ name: view.name })}
            title={m.view_edit({ name: view.name })}
          >
            <Icon name="i-pen" />
          </Link>
        ) : null}
        {types.length && canPropose(space.role) ? (
          <Link
            className="iconbtn"
            to="."
            search={(p: Record<string, unknown>) => ({ ...p, add: 'view', e: undefined })}
            aria-label={m.view_new()}
            title={m.view_new()}
          >
            <Icon name="i-plus" />
          </Link>
        ) : null}
        <div className="sp" />
        {holder.types.length > 1 ? (
          <select
            className="finp sm only-pick"
            aria-label={m.only_label()}
            value={chosen?.id ?? ''}
            onChange={(e) => search({ t: e.target.value || undefined, e: undefined })}
          >
            <option value="">{m.only_all({ count: holder.types.length })}</option>
            <TypeOptions structure={structure} types={holder.types} />
          </select>
        ) : null}
        <button
          className={`iconbtn${barOpen ? ' on' : ''}`}
          type="button"
          aria-label={m.filter()}
          aria-expanded={barOpen}
          title={m.filter()}
          onClick={() => setFilterOpen(!filterOpen)}
        >
          <Icon name="i-filter" />
        </button>
        {holder.whole ? null : (
          <HolderLink
            className="btn sm ghost"
            space={space.id}
            holder={holder}
            structure
            aria-label={m.structure()}
          >
            <Icon name="i-layers" />
            <span className="hm-l">{m.structure()}</span>
          </HolderLink>
        )}
        {first && canPropose(space.role) ? (
          <Link
            className="btn sm pri"
            to="."
            search={(p: Record<string, unknown>) => ({ ...p, add: first.id, e: undefined })}
            aria-label={m.add()}
          >
            <Icon name="i-plus" />
            <span className="hm-l">{m.add()}</span>
          </Link>
        ) : null}
      </div>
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
              {canPropose(space.role) ? (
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
      <div className="vbody">
        {types.length === 0 ? (
          <div className="empty big">
            <b>{m.app_no_types()}</b>
            <p>{m.app_no_types_lead()}</p>
          </div>
        ) : entries.length === 0 ? (
          <div className="empty big">
            <b>{m.app_empty()}</b>
            <p>{m.app_empty_lead()}</p>
            {first && canPropose(space.role) ? (
              <Link
                className="btn pri"
                to="."
                search={(p: Record<string, unknown>) => ({ ...p, add: first.id })}
              >
                <Icon name="i-plus" />
                {m.add()}
              </Link>
            ) : null}
          </div>
        ) : (
          body()
        )}
      </div>
    </>
  );
}

/** The phone's list of apps (mockup `V.apps`). */
export function AppsList() {
  const { space, structure } = useConsole();
  const holders = allHolders(structure);
  return (
    <>
      <div className="ph">
        <h1>{m.nav_apps()}</h1>
        <div className="sp" />
        <Link className="btn sm ghost" to="/s/$space/all" params={{ space: space.id }}>
          <Icon name="i-layers" />
          {m.nav_views()}
        </Link>
        <Link className="btn sm ghost" to="/s/$space/map" params={{ space: space.id }}>
          <Icon name="i-merge" />
          {m.nav_map()}
        </Link>
        <Link className="btn sm ghost" to="/s/$space/files" params={{ space: space.id }}>
          <Icon name="i-file" />
          {m.nav_files()}
        </Link>
        <Link className="btn sm ghost" to="/s/$space/skills" params={{ space: space.id }}>
          <Icon name="i-book" />
          {m.nav_skills()}
        </Link>
        {canApply(space.role) ? (
          <Link className="btn sm" to="/s/$space/new-app" params={{ space: space.id }}>
            <Icon name="i-plus" />
            {m.app_new()}
          </Link>
        ) : null}
      </div>
      <div className="pb">
        {holders.length ? (
          <section className="blk" style={{ maxWidth: 560 }}>
            {holders.map((holder) => (
              <HolderLink key={holder.id} className="it click" space={space.id} holder={holder}>
                <span className="body">
                  <b style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <HolderMark holder={holder} />
                    {holder.name}
                  </b>
                  <small>
                    {holder.app ? holder.types.map((t) => t.name).join(', ') : m.collection_alone()}
                  </small>
                </span>
                <span className="end">
                  <Icon name="i-chev" />
                </span>
              </HolderLink>
            ))}
          </section>
        ) : (
          <div className="empty">{m.nav_no_apps()}</div>
        )}
      </div>
    </>
  );
}
