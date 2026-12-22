import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { Icon, type IconName } from '@trame/design';
import {
  canApply,
  canPropose,
  fileUrl,
  isImage,
  isComputed,
  type Entry,
  type Field,
  type Type,
  type View,
  type ViewKind,
} from './api.ts';
import { useConsole } from './context.tsx';
import { daysUntil, formatDate, formatMoney, formatValue, formatWhen, titleOf } from './format.ts';
import { allHolders, HolderLink, HolderMark, viewScope, viewsOf, type Holder } from './holders.tsx';
import { datedEntries, filterEntries, keptBy, stageField, viewKindsFor } from './views.ts';
import { Calendar } from './Calendar.tsx';
import { ValueView } from './ValueView.tsx';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';

export const KIND_ICON: Record<ViewKind, IconName> = {
  table: 'i-table',
  kanban: 'i-kanban',
  deadline: 'i-timeline',
  calendar: 'i-cal',
  gallery: 'i-gallery',
  overview: 'i-group',
};
export const KIND_NAME: Record<ViewKind, () => string> = {
  table: m.view_table,
  kanban: m.view_kanban,
  deadline: m.view_deadline,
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
  pinned: false,
});

type Money = { amount: string; currency: string };
const cents = (v: Money) => Math.round(Number(v.amount) * 100);

/** The total of a money field over entries, in its currency. */
function total(field: Extract<Field, { kind: 'money' }>, entries: Entry[]): string {
  const sum = entries.reduce((s, e) => {
    const v = e.values[field.key] as Money | undefined;
    return v && v.currency === field.currency ? s + cents(v) : s;
  }, 0);
  return formatMoney({ amount: (sum / 100).toFixed(2), currency: field.currency });
}

/** « dans 3 jours », « aujourd’hui », « il y a 2 jours ». */
function relative(date: string): string {
  const days = daysUntil(date);
  if (days === 0) return m.today();
  return days > 0 ? m.in_days({ count: days }) : m.days_ago({ count: -days });
}

function useOpen() {
  const navigate = useNavigate();
  return (id: string) =>
    void navigate({
      to: '.',
      search: (prev: Record<string, unknown>) => ({ ...prev, e: id, add: undefined }),
    });
}

/** A row or card that opens an entry, by pointer or keyboard. */
const openProps = (open: () => void) => ({
  tabIndex: 0,
  role: 'button' as const,
  onClick: open,
  onKeyDown: (e: React.KeyboardEvent) =>
    (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open()),
});

/** Entries in the order of one field; empty values always come last. */
function sortEntries(entries: Entry[], field: Field, desc: boolean): Entry[] {
  const key = (e: Entry): string | number | null => {
    const v = e.values[field.key];
    if (v === undefined) return null;
    // An amount or a number, written or computed, sorts by its value.
    if (typeof v === 'object' && v !== null && 'amount' in v) return Number(v.amount);
    if (typeof v === 'number') return v;
    if (isComputed(field) && typeof v === 'string') return v;
    return formatValue(field, v).toLocaleLowerCase();
  };
  const dated = field.kind === 'date';
  return [...entries].sort((a, b) => {
    const x = dated ? ((a.values[field.key] as string | undefined) ?? null) : key(a);
    const y = dated ? ((b.values[field.key] as string | undefined) ?? null) : key(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    const order =
      typeof x === 'number' && typeof y === 'number'
        ? x - y
        : String(x).localeCompare(String(y), getLocale());
    return desc ? -order : order;
  });
}

/** Columns of a table: the title, then short fields, up to five (mockup `colsFor`). */
/** The first five fields people write, then the computed ones (spec 029), so a total is never hidden. */
const columns = (type: Type): Field[] => [
  ...type.fields
    .filter((f) => !(f.kind === 'text' && f.long) && f.kind !== 'file' && !isComputed(f))
    .slice(0, 5),
  ...type.fields.filter(isComputed).slice(0, 3),
];

function TypeTable({
  type,
  entries,
  selected,
  filtered,
}: Readonly<{ type: Type; entries: Entry[]; selected: string | undefined; filtered: boolean }>) {
  const open = useOpen();
  const navigate = useNavigate();
  const sortBy = useSearch({ strict: false }) as { s?: string };
  const cols = columns(type);
  const [sortKey, sortDir] = (sortBy.s ?? '').split(':');
  const sortField = cols.find((f) => f.key === sortKey);
  const rows = sortField ? sortEntries(entries, sortField, sortDir === 'desc') : entries;
  // A click sorts up, a second down, a third gives back Trame's order (newest first).
  const toggle = (key: string) =>
    void navigate({
      to: '.',
      replace: true,
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        s: key !== sortKey ? `${key}:asc` : sortDir === 'asc' ? `${key}:desc` : undefined,
      }),
    });
  return (
    <table className="tbl">
      <thead>
        <tr>
          {cols.map((f) => (
            <th
              key={f.key}
              className={f.kind === 'money' ? 'r' : ''}
              aria-sort={
                f.key === sortKey ? (sortDir === 'desc' ? 'descending' : 'ascending') : undefined
              }
            >
              <button className="th-sort" type="button" onClick={() => toggle(f.key)}>
                {f.label}
                {f.key === sortKey ? (
                  <span aria-hidden="true">{sortDir === 'desc' ? ' ↓' : ' ↑'}</span>
                ) : null}
              </button>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.length ? (
          rows.map((entry) => (
            <tr
              key={entry.id}
              className={entry.id === selected ? 'sel' : ''}
              {...openProps(() => open(entry.id))}
            >
              {cols.map((f, i) => (
                <td
                  key={f.key}
                  className={`${i === 0 ? 't' : ''} ${f.kind === 'money' || isComputed(f) ? 'r' : ''}`}
                >
                  {i === 0 ? (
                    titleOf(entry)
                  ) : entry.values[f.key] === undefined && f.kind !== 'checkbox' ? (
                    <span className="muted">—</span>
                  ) : (
                    <ValueView field={f} value={entry.values[f.key]} />
                  )}
                </td>
              ))}
            </tr>
          ))
        ) : (
          <tr>
            <td colSpan={cols.length} className="muted" style={{ padding: '20px 12px' }}>
              {filtered ? m.filter_none() : m.app_no_entries()}
            </td>
          </tr>
        )}
      </tbody>
      <tfoot>
        <tr>
          {cols.map((f, i) => (
            <td key={f.key} className={f.kind === 'money' ? 'r num' : ''}>
              {i === 0
                ? m.entries_count({ count: entries.length })
                : f.kind === 'money' && type.rules.sum
                  ? `${m.total()} ${total(f, entries)}`
                  : ''}
            </td>
          ))}
        </tr>
      </tfoot>
    </table>
  );
}

function TableView({
  types,
  entries,
  selected,
  filtered,
}: Readonly<{ types: Type[]; entries: Entry[]; selected: string | undefined; filtered: boolean }>) {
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
          <TypeTable
            type={type}
            entries={entries.filter((e) => e.typeId === type.id)}
            selected={selected}
            filtered={filtered}
          />
        </section>
      ))}
    </>
  );
}

/** Columns, one per stage (mockup `VK.kanban`); entries outside the options come first. */
function KanbanView({ types, entries }: Readonly<{ types: Type[]; entries: Entry[] }>) {
  const { space } = useConsole();
  const open = useOpen();
  const type = types.find((t) => t.rules.stages && stageField(t))!;
  const stage = stageField(type)!;
  const mine = entries.filter((e) => e.typeId === type.id);
  const none = mine.filter((e) => !stage.options.includes(e.values[stage.key] as string));
  const date = type.fields.find((f) => f.kind === 'date');
  const columnsOf: { key: string; label: string; list: Entry[] }[] = [
    ...(none.length ? [{ key: '', label: m.stage_none(), list: none }] : []),
    ...stage.options.map((o) => ({
      key: o,
      label: o,
      list: mine.filter((e) => e.values[stage.key] === o),
    })),
  ];
  return (
    <>
      <div className="kb">
        {columnsOf.map((col) => (
          <div className="kcol" key={col.key || '-'}>
            <h4>
              {col.label}
              <span>{col.list.length}</span>
            </h4>
            {col.list.map((entry) => (
              <button className="kc" type="button" key={entry.id} onClick={() => open(entry.id)}>
                <b>{titleOf(entry)}</b>
                {date && typeof entry.values[date.key] === 'string' ? (
                  <span className="row">
                    <span className="muted" style={{ fontSize: 12 }}>
                      {formatDate(entry.values[date.key] as string)}
                    </span>
                  </span>
                ) : null}
              </button>
            ))}
            {col.key && canPropose(space.role) ? (
              <Link
                className="kadd"
                to="."
                search={(p: Record<string, unknown>) => ({
                  ...p,
                  add: type.id,
                  stage: col.key,
                  e: undefined,
                })}
              >
                <Icon name="i-plus" />
                {m.add()}
              </Link>
            ) : null}
          </div>
        ))}
      </div>
      <p className="kfoot">{m.entries_count({ count: mine.length })}</p>
    </>
  );
}

/** Dated entries, soonest first (mockup `VK.deadline`); a deadline within 30 days stands out. */
function DeadlineView({ types, entries }: Readonly<{ types: Type[]; entries: Entry[] }>) {
  const open = useOpen();
  const dated = datedEntries(entries, types);
  return (
    <div className="pb" style={{ maxWidth: 760 }}>
      <section className="blk">
        {dated.length ? (
          dated.map((x) => {
            const warn = x.field.deadline && daysUntil(x.date) <= 30;
            return (
              <div className="it click" key={x.entry.id} {...openProps(() => open(x.entry.id))}>
                <span className={`t num ${warn ? 'warnc' : ''}`} style={{ width: 86 }}>
                  {formatWhen(x.date)}
                </span>
                <span className="body">
                  <b className={warn ? 'warnc' : ''}>{titleOf(x.entry)}</b>
                  <small>
                    {x.field.label} · {x.type.name} · {relative(x.date)}
                  </small>
                </span>
                <span className="end">
                  <Icon name="i-chev" />
                </span>
              </div>
            );
          })
        ) : (
          <div className="empty">{m.view_no_dates()}</div>
        )}
      </section>
      <p className="kfoot">{m.dated_count({ count: dated.length })}</p>
    </div>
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

/** The app at a glance (mockup `VK.summary`): counts, stages, sums, what comes next. */
function OverviewView({ types, entries }: Readonly<{ types: Type[]; entries: Entry[] }>) {
  const open = useOpen();
  const staged = types.find((t) => t.rules.stages && stageField(t));
  const stage = staged ? stageField(staged)! : null;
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
  for (const type of types.filter((t) => t.rules.sum)) {
    const money = type.fields.find(
      (f): f is Extract<Field, { kind: 'money' }> => f.kind === 'money',
    );
    if (money)
      kpis.push({
        label: `${m.total()} · ${money.label}`,
        value: total(
          money,
          entries.filter((e) => e.typeId === type.id),
        ),
        note: m.overview_sum_note(),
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
                  <i style={{ width: `${Math.max(2, (n / most) * 100)}%` }} />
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
  entries,
  selected,
  viewId,
  query,
  only,
}: Readonly<{
  holder: Holder;
  entries: Entry[];
  selected: string | undefined;
  viewId: string | undefined;
  query: string;
  /** One collection chosen among several, from `?t=` (audit 028). */
  only?: string;
}>) {
  const { space, structure } = useConsole();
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
  const types = chosen ? [chosen] : holder.types;
  const saved = viewsOf(structure, holder);
  // The table is always there: saved views come after it, unless one of them is a table.
  const tabs = saved.some((v) => v.kind === 'table') ? saved : [tableView(holder), ...saved];
  const view = tabs.find((v) => v.id === viewId) ?? tabs[0]!;
  const kind = viewKindsFor(types).includes(view.kind) ? view.kind : 'table';
  const shown = filterEntries(keptBy(entries, types, view.filter), structure, query);
  // The whole space adds nowhere in particular: each collection has its own « Ajouter ».
  const first = holder.whole ? undefined : types[0];
  const search = (patch: Record<string, unknown>) =>
    void navigate({
      to: '.',
      search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }),
      replace: true,
    });
  const body = () => {
    const props = { types, entries: shown };
    switch (kind) {
      case 'kanban':
        return <KanbanView {...props} />;
      case 'deadline':
        return <DeadlineView {...props} />;
      case 'calendar':
        return <Calendar types={types} entries={shown} />;
      case 'gallery':
        return <GalleryView {...props} />;
      case 'overview':
        return <OverviewView {...props} />;
      default:
        return <TableView {...props} selected={selected} filtered={Boolean(query)} />;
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
            {holder.types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        ) : null}
        <button
          className={`iconbtn${filterOpen || query ? ' on' : ''}`}
          type="button"
          aria-label={m.filter()}
          aria-expanded={filterOpen}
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
      {filterOpen || query ? (
        <div className="filterbar">
          <Icon name="i-filter" />
          <input
            className="finp"
            value={query}
            placeholder={m.filter_placeholder()}
            aria-label={m.filter()}
            autoFocus={filterOpen && !query}
            onChange={(e) => search({ q: e.target.value || undefined })}
          />
          <button
            className="btn sm ghost"
            type="button"
            onClick={() => {
              search({ q: undefined });
              setFilterOpen(false);
            }}
          >
            {m.filter_clear()}
          </button>
        </div>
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
