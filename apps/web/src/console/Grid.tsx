import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import {
  groupEntries,
  sortEntries,
  summarize,
  summaryOps,
  type Group,
  type Names,
  type SummaryOp,
  type TableSettings,
} from '@trame/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { canPropose, isComputed, isLocked, type Entry, type Field, type Type } from './api.ts';
import { BulkBar } from './BulkBar.tsx';
import { useConsole } from './context.tsx';
import { FieldInput, toPatch } from './FieldInput.tsx';
import { titleOf } from './format.ts';
import {
  columnsOf,
  groupText,
  isNamed,
  linkText,
  omit,
  SUMMARY_NAME,
  summaryText,
} from './table.ts';
import { ValueView } from './ValueView.tsx';

/** How many lines show at first, and how many more each time: a long table stays quick. */
const SLICE = 200;

/** Kinds chosen with one gesture: the choice itself is the save. */
const instant = (f: Field) =>
  ['choice', 'link', 'person'].includes(f.kind) && !('multiple' in f && f.multiple);

/** By finger or on a narrow screen, a row opens its sheet: a cell is too small to edit there. */
const byFinger = () => matchMedia('(max-width: 760px), (pointer: coarse)').matches;

/** The input laid over a cell. It stays open, with what was typed, when the write is refused. */
function CellEditor({
  entry,
  field,
  onClose,
}: Readonly<{ entry: Entry; field: Field; onClose: (refocus: boolean) => void }>) {
  const { submit } = useConsole();
  const [value, setValue] = useState<unknown>(entry.values[field.key]);
  const box = useRef<HTMLDivElement>(null);
  const sending = useRef(false);
  useEffect(() => {
    const input = box.current?.querySelector<HTMLElement>('input, select, textarea');
    input?.focus();
    if (input instanceof HTMLInputElement && input.type === 'text') input.select();
  }, []);
  async function save(next: unknown, refocus: boolean) {
    if (sending.current) return;
    const patch = toPatch([field], { [field.key]: next }, entry.values);
    if (!Object.keys(patch).length) return onClose(refocus);
    sending.current = true;
    const change = await submit(
      { ops: [{ op: 'entry.update', entry: entry.id, values: patch }] },
      m.toast_entry_saved(),
    );
    sending.current = false;
    if (change) onClose(refocus);
    else box.current?.querySelector<HTMLElement>('input, select, textarea')?.focus();
  }
  return (
    <div
      ref={box}
      className="cell-ed"
      role="group"
      aria-label={field.label}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          sending.current = true;
          onClose(true);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          void save(value, true);
        }
      }}
      onBlur={(e) => {
        if (!box.current?.contains(e.relatedTarget)) void save(value, false);
      }}
    >
      <FieldInput
        plain
        field={field}
        value={value}
        onChange={(v) => {
          setValue(v);
          if (instant(field)) void save(v, true);
        }}
      />
    </div>
  );
}

/** A line of the table: a group's heading, or an entry (in each of its groups). */
type Line =
  | { group: Group<Entry>; path: string; depth: number; open: boolean }
  | { entry: Entry; path: string; depth: number };

/** Right-aligned like figures: amounts, numbers and what Trame computes. */
const alignOf = (f: Field) =>
  f.kind === 'money' || f.kind === 'number' || isComputed(f) ? 'r' : '';

/** The calculation under a column, chosen where its figure is read (spec 033). */
function SummaryCell({
  field,
  op,
  entries,
  onChange,
}: Readonly<{
  field: Field;
  op: SummaryOp | undefined;
  entries: Entry[];
  onChange: (op: SummaryOp | undefined) => void;
}>) {
  return (
    <label className={`sum-pick${op ? '' : ' none'}`}>
      <span className="sum-op">{op ? SUMMARY_NAME[op]() : m.sum_choose()}</span>
      {op ? <b className="num">{summaryText(op, field, summarize(op, field, entries))}</b> : null}
      <select
        aria-label={m.sum_label({ name: field.label })}
        value={op ?? ''}
        onChange={(e) => onChange((e.target.value || undefined) as SummaryOp | undefined)}
      >
        <option value="">{m.sum_nothing()}</option>
        {summaryOps(field).map((o) => (
          <option key={o} value={o}>
            {SUMMARY_NAME[o]()}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * One collection as a table (specs 032, 033): a click on the name opens the entry, a click on a
 * value changes it in place, boxes choose entries to change together. Its settings give the order,
 * the groups, the columns and what is computed under them.
 */
export function TypeTable({
  type,
  entries,
  selected,
  filtered,
  settings,
  onSettings,
  names,
}: Readonly<{
  type: Type;
  entries: Entry[];
  selected: string | undefined;
  filtered: boolean;
  settings: TableSettings;
  onSettings: (next: TableSettings) => void;
  /** The names of linked entries, by id. */
  names: Names;
}>) {
  const { space, submit } = useConsole();
  const navigate = useNavigate();
  const writes = canPropose(space.role);
  const cols = columnsOf(type, settings.columns);
  const lead = settings.sort?.[0];
  const reading = { names, locale: getLocale() };
  const sorted = sortEntries(entries, type.fields, settings.sort, reading);
  const groups = groupEntries(sorted, type.fields, settings.group, reading);
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [slice, setSlice] = useState(SLICE);
  const linesOf = (list: Group<Entry>[], path = '', depth = 0): Line[] =>
    list.flatMap((group): Line[] => {
      const here = `${path}/${JSON.stringify(group.value)}`;
      const open = !closed.has(here);
      const inside = group.groups.length
        ? linesOf(group.groups, here, depth + 1)
        : group.entries.map((entry) => ({ entry, path: here, depth: depth + 1 }));
      return [{ group, path: here, depth, open }, ...(open ? inside : [])];
    });
  const every: Line[] = groups.length
    ? linesOf(groups)
    : sorted.map((entry) => ({ entry, path: '', depth: 0 }));
  const lines = every.slice(0, slice);
  // What is in sight, in order: the keyboard, the boxes and the actions go by it.
  const rows = lines.flatMap((l) => ('entry' in l ? [l.entry] : []));

  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const lastPicked = useRef<number | null>(null);
  // What the filter hides is no longer chosen: an action never touches what is not in sight.
  const chosen = [...new Set(rows)].filter((e) => picked.has(e.id));
  const [editing, setEditing] = useState<{ row: number; id: string; key: string } | null>(null);
  // The one cell the keyboard stops on; arrows move it.
  const [at, setAt] = useState({ row: 0, col: 0 });
  const grid = useRef<HTMLTableElement>(null);
  const focusCell = (row: number, col: number) => {
    const next = {
      row: Math.max(0, Math.min(rows.length - 1, row)),
      col: Math.max(0, Math.min(cols.length - 1, col)),
    };
    setAt(next);
    grid.current?.querySelector<HTMLElement>(`[data-cell="${next.row}:${next.col}"]`)?.focus();
  };

  const open = (id: string) =>
    void navigate({
      to: '.',
      search: (prev: Record<string, unknown>) => ({ ...prev, e: id, add: undefined }),
    });
  // A click sorts up, a second down, a third gives back Trame's order (newest first).
  const toggle = (key: string) => {
    const rest = omit(settings, 'sort');
    const next =
      lead?.field !== key ? [{ field: key }] : lead.desc ? [] : [{ field: key, desc: true }];
    onSettings(next.length ? { ...rest, sort: next } : rest);
  };
  const summarizeBy = (key: string, op: SummaryOp | undefined) => {
    const { summary = {}, ...rest } = settings;
    const others = omit(summary, key);
    const next = op ? { ...others, [key]: op } : others;
    onSettings(Object.keys(next).length ? { ...rest, summary: next } : rest);
  };
  const fold = (path: string) => {
    const next = new Set(closed);
    if (!next.delete(path)) next.add(path);
    setClosed(next);
  };

  function pick(row: number, range: boolean) {
    const from = range && lastPicked.current !== null ? lastPicked.current : row;
    const on = !picked.has(rows[row]!.id);
    const next = new Set(chosen.map((e) => e.id));
    for (const e of rows.slice(Math.min(from, row), Math.max(from, row) + 1))
      if (on) next.add(e.id);
      else next.delete(e.id);
    lastPicked.current = row;
    setPicked(next);
  }

  /** Changes a value in place; what cannot be typed in a cell opens the entry instead. */
  function edit(entry: Entry, field: Field, row: number) {
    if (!writes || isLocked(field)) return open(entry.id);
    if (field.kind === 'checkbox')
      return void submit(
        {
          ops: [
            {
              op: 'entry.update',
              entry: entry.id,
              values: { [field.key]: entry.values[field.key] !== true },
            },
          ],
        },
        m.toast_entry_saved(),
      );
    setEditing({ row, id: entry.id, key: field.key });
  }

  function onKey(e: KeyboardEvent, row: number, col: number) {
    if (e.target !== e.currentTarget) return;
    const entry = rows[row]!;
    const moves: Record<string, [number, number]> = {
      ArrowUp: [row - 1, col],
      ArrowDown: [row + 1, col],
      ArrowLeft: [row, col - 1],
      ArrowRight: [row, col + 1],
      Home: [row, 0],
      End: [row, cols.length - 1],
    };
    const to = moves[e.key];
    if (to) focusCell(...to);
    else if (e.key === 'Enter') {
      if (col === 0) open(entry.id);
      else edit(entry, cols[col]!, row);
    } else if (e.key === 'F2') edit(entry, cols[col]!, row);
    else if (e.key === ' ' && writes) pick(row, e.shiftKey);
    else return;
    e.preventDefault();
  }

  const all = rows.length > 0 && chosen.length === new Set(rows).size;
  let seen = -1;
  return (
    <>
      <table className="tbl grid" ref={grid} role="grid" aria-label={type.name}>
        <thead>
          <tr>
            {writes ? (
              <th className="pk">
                <input
                  type="checkbox"
                  className="fcheck"
                  aria-label={m.grid_pick_all()}
                  checked={all}
                  disabled={!rows.length}
                  ref={(box) => {
                    if (box) box.indeterminate = chosen.length > 0 && !all;
                  }}
                  onChange={() => setPicked(all ? new Set() : new Set(rows.map((e) => e.id)))}
                />
              </th>
            ) : null}
            {cols.map((f) => (
              <th
                key={f.key}
                className={alignOf(f)}
                aria-sort={
                  f.key === lead?.field ? (lead.desc ? 'descending' : 'ascending') : undefined
                }
              >
                <button className="th-sort" type="button" onClick={() => toggle(f.key)}>
                  {f.label}
                  {f.key === lead?.field ? (
                    <span aria-hidden="true">{lead.desc ? ' ↓' : ' ↑'}</span>
                  ) : null}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.length ? (
            lines.map((line) => {
              if ('group' in line) {
                const field = type.fields.find((f) => f.key === line.group.field)!;
                const name = groupText(field, line.group.by, line.group.value, names);
                return (
                  <tr key={line.path} className={`gline d${line.depth}`}>
                    <td colSpan={writes ? 2 : 1}>
                      <button
                        type="button"
                        aria-expanded={line.open}
                        onClick={() => fold(line.path)}
                      >
                        <Icon name="i-chev" />
                        <span className="gline-f">{field.label}</span>
                        <b>{name}</b>
                        <span className="n">{line.group.entries.length}</span>
                      </button>
                    </td>
                    {cols.slice(1).map((f) => {
                      const op = settings.summary?.[f.key];
                      return (
                        <td key={f.key} className={alignOf(f)}>
                          {op ? (
                            <span className="num" title={SUMMARY_NAME[op]()}>
                              {summaryText(op, f, summarize(op, f, line.group.entries))}
                            </span>
                          ) : null}
                        </td>
                      );
                    })}
                  </tr>
                );
              }
              const { entry } = line;
              const row = ++seen;
              return (
                <tr
                  key={`${line.path}:${entry.id}`}
                  className={`${entry.id === selected ? 'sel' : ''}${picked.has(entry.id) ? ' picked' : ''}${line.depth ? ` in d${line.depth}` : ''}`}
                  aria-selected={writes ? picked.has(entry.id) : undefined}
                >
                  {writes ? (
                    <td className="pk">
                      <label>
                        <input
                          type="checkbox"
                          className="fcheck"
                          tabIndex={-1}
                          aria-label={m.grid_pick({ name: titleOf(entry) })}
                          checked={picked.has(entry.id)}
                          onChange={(e) =>
                            pick(row, Boolean((e.nativeEvent as unknown as MouseEvent).shiftKey))
                          }
                        />
                      </label>
                    </td>
                  ) : null}
                  {cols.map((f, col) => {
                    const now =
                      editing?.row === row && editing.id === entry.id && editing.key === f.key;
                    const editable = writes && col > 0 && !isLocked(f);
                    return (
                      <td
                        key={f.key}
                        role="gridcell"
                        data-cell={`${row}:${col}`}
                        aria-readonly={!writes || isLocked(f)}
                        tabIndex={
                          Math.min(at.row, rows.length - 1) === row &&
                          Math.min(at.col, cols.length - 1) === col
                            ? 0
                            : -1
                        }
                        className={`${col === 0 ? 't' : ''}${col && entry.values[f.key] === undefined ? ' none' : ''}${alignOf(f) ? ' r' : ''}${editable ? ' ed' : ''}${now ? ' now' : ''}`}
                        onFocus={() => setAt({ row, col })}
                        onClick={() =>
                          col === 0 || byFinger()
                            ? open(entry.id)
                            : now
                              ? null
                              : edit(entry, f, row)
                        }
                        onKeyDown={(e) => onKey(e, row, col)}
                      >
                        {col === 0 ? (
                          <span className="t-in">
                            <span>{titleOf(entry)}</span>
                            {writes ? (
                              <button
                                className="iconbtn t-pen"
                                type="button"
                                tabIndex={-1}
                                aria-label={m.grid_rename({ name: titleOf(entry) })}
                                title={m.edit()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  edit(entry, f, row);
                                }}
                              >
                                <Icon name="i-pen" />
                              </button>
                            ) : null}
                          </span>
                        ) : entry.values[f.key] === undefined && f.kind !== 'checkbox' ? (
                          <span className="muted">—</span>
                        ) : isNamed(f) ? (
                          <span>{linkText(f, entry.values[f.key], names)}</span>
                        ) : (
                          <ValueView field={f} value={entry.values[f.key]} />
                        )}
                        {now ? (
                          <CellEditor
                            entry={entry}
                            field={f}
                            onClose={(refocus) => {
                              setEditing((e) => (e?.id === entry.id && e.key === f.key ? null : e));
                              if (refocus) focusCell(row, col);
                            }}
                          />
                        ) : null}
                      </td>
                    );
                  })}
                </tr>
              );
            })
          ) : (
            <tr>
              <td
                colSpan={cols.length + (writes ? 1 : 0)}
                className="muted"
                style={{ padding: '20px 12px' }}
              >
                {filtered ? m.filter_none() : m.app_no_entries()}
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr>
            {writes ? <td className="pk" /> : null}
            {cols.map((f, i) => (
              <td key={f.key} className={alignOf(f)}>
                {i === 0 ? (
                  m.entries_count({ count: entries.length })
                ) : (
                  <SummaryCell
                    field={f}
                    op={settings.summary?.[f.key]}
                    entries={entries}
                    onChange={(op) => summarizeBy(f.key, op)}
                  />
                )}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
      {every.length > lines.length ? (
        <button className="btn sm ghost more" type="button" onClick={() => setSlice(slice + SLICE)}>
          {m.grid_more({ count: every.length - lines.length })}
        </button>
      ) : null}
      {chosen.length ? (
        <BulkBar type={type} entries={chosen} onDone={() => setPicked(new Set())} />
      ) : null}
    </>
  );
}
