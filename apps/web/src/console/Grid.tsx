import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { canPropose, isComputed, type Entry, type Field, type Type } from './api.ts';
import { BulkBar } from './BulkBar.tsx';
import { useConsole } from './context.tsx';
import { FieldInput, toPatch } from './FieldInput.tsx';
import { formatValue, titleOf, total } from './format.ts';
import { ValueView } from './ValueView.tsx';

/** Entries in the order of one field; empty values always come last. */
function sortEntries(entries: Entry[], field: Field, desc: boolean): Entry[] {
  const key = (e: Entry): string | number | null => {
    const v = e.values[field.key];
    if (v === undefined) return null;
    // A date keeps its own text; an amount or a number, written or computed, sorts by its value.
    if (field.kind === 'date' && typeof v === 'string') return v;
    if (typeof v === 'object' && v !== null && 'amount' in v) return Number(v.amount);
    if (typeof v === 'number') return v;
    if (isComputed(field) && typeof v === 'string') return v;
    return formatValue(field, v).toLocaleLowerCase();
  };
  return [...entries].sort((a, b) => {
    const x = key(a);
    const y = key(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    const order =
      typeof x === 'number' && typeof y === 'number'
        ? x - y
        : String(x).localeCompare(String(y), getLocale());
    return desc ? -order : order;
  });
}

/** The first five fields people write, then the computed ones (spec 029), so a total is never hidden. */
const columns = (type: Type): Field[] => [
  ...type.fields
    .filter((f) => !(f.kind === 'text' && f.long) && f.kind !== 'file' && !isComputed(f))
    .slice(0, 5),
  ...type.fields.filter(isComputed).slice(0, 3),
];

/** Kinds chosen with one gesture: the choice itself is the save. */
const instant = (f: Field) => (f.kind === 'choice' || f.kind === 'link') && !f.multiple;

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

/**
 * One collection as a table (spec 032): a click on the name opens the entry, a click on a value
 * changes it in place, boxes choose entries to change together. Computed values are read only.
 */
export function TypeTable({
  type,
  entries,
  selected,
  filtered,
}: Readonly<{ type: Type; entries: Entry[]; selected: string | undefined; filtered: boolean }>) {
  const { space, submit } = useConsole();
  const navigate = useNavigate();
  const sortBy = useSearch({ strict: false }) as { s?: string };
  const writes = canPropose(space.role);
  const cols = columns(type);
  const [sortKey, sortDir] = (sortBy.s ?? '').split(':');
  const sortField = cols.find((f) => f.key === sortKey);
  const rows = sortField ? sortEntries(entries, sortField, sortDir === 'desc') : entries;

  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const lastPicked = useRef<number | null>(null);
  // What the filter hides is no longer chosen: an action never touches what is not in sight.
  const chosen = rows.filter((e) => picked.has(e.id));
  const [editing, setEditing] = useState<{ id: string; key: string } | null>(null);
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
  const toggle = (key: string) =>
    void navigate({
      to: '.',
      replace: true,
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        s: key !== sortKey ? `${key}:asc` : sortDir === 'asc' ? `${key}:desc` : undefined,
      }),
    });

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
  function edit(entry: Entry, field: Field) {
    if (!writes || isComputed(field)) return open(entry.id);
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
    setEditing({ id: entry.id, key: field.key });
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
      else edit(entry, cols[col]!);
    } else if (e.key === 'F2') edit(entry, cols[col]!);
    else if (e.key === ' ' && writes) pick(row, e.shiftKey);
    else return;
    e.preventDefault();
  }

  const all = rows.length > 0 && chosen.length === rows.length;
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
                className={f.kind === 'money' || isComputed(f) ? 'r' : ''}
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
            rows.map((entry, row) => (
              <tr
                key={entry.id}
                className={`${entry.id === selected ? 'sel' : ''}${picked.has(entry.id) ? ' picked' : ''}`}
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
                  const now = editing?.id === entry.id && editing.key === f.key;
                  const editable = writes && col > 0 && !isComputed(f);
                  return (
                    <td
                      key={f.key}
                      role="gridcell"
                      data-cell={`${row}:${col}`}
                      aria-readonly={!writes || isComputed(f)}
                      tabIndex={
                        Math.min(at.row, rows.length - 1) === row &&
                        Math.min(at.col, cols.length - 1) === col
                          ? 0
                          : -1
                      }
                      className={`${col === 0 ? 't' : ''}${f.kind === 'money' || isComputed(f) ? ' r' : ''}${editable ? ' ed' : ''}${now ? ' now' : ''}`}
                      onFocus={() => setAt({ row, col })}
                      onClick={() =>
                        col === 0 || byFinger() ? open(entry.id) : now ? null : edit(entry, f)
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
                                edit(entry, f);
                              }}
                            >
                              <Icon name="i-pen" />
                            </button>
                          ) : null}
                        </span>
                      ) : entry.values[f.key] === undefined && f.kind !== 'checkbox' ? (
                        <span className="muted">—</span>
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
            ))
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
      {chosen.length ? (
        <BulkBar type={type} entries={chosen} onDone={() => setPicked(new Set())} />
      ) : null}
    </>
  );
}
