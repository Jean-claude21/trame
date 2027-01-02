import { useEffect, useMemo, useState, type DragEvent, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import {
  branchLines,
  canHold,
  dateOf,
  doneOf,
  doneOption,
  isDone,
  treeOf,
  treeProblem,
  withHolders,
  type Branch,
  type Names,
  type TableSettings,
  type TreeSettings,
} from '@trame/contracts';
import { canAddIn, canPropose, type Entry, type Type, type View } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { formatWhen, titleOf } from '@/shared/words/format.ts';
import { CardFields } from '@/features/fields/index.ts';
import { useOpenEntry } from '@/shared/data/open.ts';
import { cardFields } from '@/shared/words/table.ts';
import { needsForm } from '@/shared/words/views.ts';
import * as m from '@/paraglide/messages.js';

const SLICE = 300;
const DRAG = 'text/x-trame-branch';

/**
 * Entries held one by another (spec 045): opened and folded, ticked, added under any of them, and dragged
 * to another branch. The same move is in the entry's sheet, by its link, for a phone or a keyboard.
 */
export function TreeView({
  view,
  type,
  all,
  shown,
  settings,
  names = {},
  compact = false,
}: Readonly<{
  view: View;
  type: Type | undefined;
  settings?: TableSettings | undefined;
  names?: Names;
  /** Every entry of the page: what a filter hides still holds its branch. */
  all: Entry[];
  shown: Entry[];
  compact?: boolean;
}>) {
  const tree = view.layout.tree;
  if (!tree || !type || treeProblem(tree, type))
    return <div className="empty">{m.tree_gone()}</div>;
  return <Tree {...{ view, type, tree, all, shown, compact, names }} settings={settings ?? {}} />;
}

function Tree({
  view,
  type,
  tree,
  all,
  shown,
  compact,
  settings,
  names,
}: Readonly<{
  view: View;
  type: Type;
  settings: TableSettings;
  names: Names;
  tree: TreeSettings;
  all: Entry[];
  shown: Entry[];
  compact: boolean;
}>) {
  const { space, submit } = useConsole();
  const open = useOpenEntry();
  const navigate = useNavigate();
  const { link } = tree;
  const kept_ = `trame.tree.${view.id}`;
  // What was opened or folded by hand; the first two levels are open otherwise.
  const [turned, setTurned] = useState<Record<string, boolean>>({});
  const [adding, setAdding] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [most, setMost] = useState(SLICE);
  const [said, setSaid] = useState<Record<string, Entry['values']>>({});
  useEffect(() => setSaid({}), [all]);
  useEffect(() => {
    try {
      setTurned(JSON.parse(localStorage.getItem(kept_) ?? '{}') as Record<string, boolean>);
    } catch {
      setTurned({});
    }
  }, [kept_]);
  const writes = canPropose(space.role);
  const adds = canAddIn(space, type.id);
  const done = doneOf(type.fields);
  const dated = dateOf(type.fields);

  const mine = useMemo(
    () =>
      all
        .filter((e) => e.typeId === type.id)
        .map((e) => (said[e.id] ? { ...e, values: { ...e.values, ...said[e.id] } } : e)),
    [all, type.id, said],
  );
  const { roots, hits } = useMemo(() => {
    const hits = new Set(shown.filter((e) => e.typeId === type.id).map((e) => e.id));
    const order = new Map(shown.map((e, i) => [e.id, i]));
    const held = withHolders(
      mine.filter((e) => hits.has(e.id)),
      mine,
      link,
    ).sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    return { roots: treeOf(held, link), hits };
  }, [mine, shown, type.id, link]);
  const isOpen = (b: Branch<Entry>, depth: number) =>
    b.children.length > 0 && (turned[b.entry.id] ?? depth < (compact ? 1 : 2));
  const lines = branchLines(roots, isOpen);
  const seen = lines.slice(0, compact ? 10 : most);

  const turn = (id: string, on: boolean) => {
    const next = { ...turned, [id]: on };
    setTurned(next);
    localStorage.setItem(kept_, JSON.stringify(next));
  };
  async function write(entry: Entry, values: Entry['values'], message: string) {
    setSaid((s) => ({ ...s, [entry.id]: { ...s[entry.id], ...values } }));
    const sent = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v ?? null]));
    const change = await submit(
      { ops: [{ op: 'entry.update', entry: entry.id, values: sent }] },
      message,
    );
    if (change?.state !== 'applied') setSaid({});
  }
  const tick = (entry: Entry, on: boolean) => {
    if (!done) return;
    const value = done.kind === 'choice' ? (on ? doneOption(done)! : done.options[0]!) : on;
    void write(entry, { [done.key]: value }, m.toast_entry_saved());
  };
  const allowed = (above: string | null) =>
    dragging !== null &&
    above !== dragging &&
    (above === null || canHold(mine, link, dragging, above)) &&
    (mine.find((e) => e.id === dragging)?.values[link] ?? null) !== above;
  const target = (above: string | null) => ({
    onDragOver: (e: DragEvent) => {
      if (!allowed(above)) return;
      e.preventDefault();
      e.stopPropagation();
      setOver(above ?? 'top');
    },
    onDragLeave: () => setOver(null),
    onDrop: (e: DragEvent) => {
      const entry = mine.find((x) => x.id === dragging);
      if (!entry || !allowed(above)) return;
      e.preventDefault();
      e.stopPropagation();
      setOver(null);
      setDragging(null);
      if (above) turn(above, true);
      const holder = mine.find((x) => x.id === above);
      void write(
        entry,
        { [link]: above as unknown as string },
        holder
          ? m.tree_moved({ title: titleOf(entry), to: titleOf(holder) })
          : m.tree_freed({ title: titleOf(entry) }),
      );
    },
  });
  const add = (above: string | null) => {
    if (needsForm(type))
      return void navigate({
        to: '.',
        search: (p: Record<string, unknown>) => ({
          ...p,
          add: type.id,
          at: above ? `${link}=${above}` : undefined,
          e: undefined,
        }),
      });
    if (above) turn(above, true);
    setAdding(above ?? 'top');
  };

  return (
    <div className={compact ? 'tree small' : 'tree'}>
      <ul>
        {seen.map(({ branch, depth }) => {
          const { entry, children } = branch;
          const title = titleOf(entry);
          const on = isOpen(branch, depth);
          const whole = done ? isDone(done, entry.values) : false;
          const day = dated ? entry.values[dated.key] : undefined;
          const ready = done ? children.filter((c) => isDone(done, c.entry.values)).length : 0;
          return (
            <li
              key={entry.id}
              aria-level={depth + 1}
              style={{ ['--depth' as string]: Math.min(depth, 8) }}
            >
              <div
                className={[
                  'tr-l',
                  whole ? 'over' : '',
                  hits.has(entry.id) ? '' : 'faint',
                  over === entry.id ? 'on' : '',
                  dragging === entry.id ? 'held' : '',
                ].join(' ')}
                draggable={writes && !compact}
                onDragStart={(e) => {
                  e.dataTransfer.setData(DRAG, entry.id);
                  e.dataTransfer.effectAllowed = 'move';
                  // The page may not change while the browser takes the picture of what is dragged.
                  setTimeout(() => setDragging(entry.id));
                }}
                onDragEnd={() => {
                  setDragging(null);
                  setOver(null);
                }}
                {...target(entry.id)}
              >
                {children.length ? (
                  <button
                    type="button"
                    className={on ? 'tr-o on' : 'tr-o'}
                    aria-expanded={on}
                    aria-label={on ? m.tree_fold({ title }) : m.tree_open({ title })}
                    onClick={() => turn(entry.id, !on)}
                  >
                    <Icon name="i-chev" />
                  </button>
                ) : (
                  <span className="tr-o" aria-hidden="true" />
                )}
                {done ? (
                  <label className="tr-x">
                    <input
                      type="checkbox"
                      className="fcheck"
                      checked={whole}
                      disabled={!writes}
                      aria-label={m.linked_tick({ field: done.label, title })}
                      onChange={(e) => tick(entry, e.target.checked)}
                    />
                  </label>
                ) : null}
                <button type="button" className="tr-n" onClick={() => open(entry.id)}>
                  {title}
                </button>
                {settings.columns ? (
                  <CardFields
                    fields={cardFields('tree', type, settings)}
                    entry={entry}
                    names={names}
                  />
                ) : typeof day === 'string' && day ? (
                  <small>{formatWhen(day)}</small>
                ) : null}
                {children.length ? (
                  <small className={done && ready === children.length ? 'full' : undefined}>
                    {done
                      ? m.track_done_of({ done: ready, of: children.length })
                      : m.tree_count({ count: children.length })}
                  </small>
                ) : null}
                {adds && !compact ? (
                  <button
                    type="button"
                    className="iconbtn tr-a"
                    aria-label={m.tree_add_under({ title })}
                    title={m.tree_add_under({ title })}
                    onClick={() => add(entry.id)}
                  >
                    <Icon name="i-plus" />
                  </button>
                ) : null}
              </div>
              {adding === entry.id ? (
                <Adder
                  type={type}
                  values={{ [link]: entry.id }}
                  name={m.tree_add_under({ title })}
                  onClose={() => setAdding(null)}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
      {lines.length ? null : <div className="empty">{m.screen_empty()}</div>}
      {lines.length > seen.length && !compact ? (
        <button className="btn sm" type="button" onClick={() => setMost(most + SLICE)}>
          {m.feed_next({ count: lines.length - seen.length })}
        </button>
      ) : null}
      {!adds || compact ? null : adding === 'top' ? (
        <Adder
          type={type}
          values={{}}
          name={m.track_add({ type: type.name })}
          onClose={() => setAdding(null)}
        />
      ) : (
        <button className="btn sm ghost tr-new" type="button" onClick={() => add(null)}>
          <Icon name="i-plus" />
          {m.track_add({ type: type.name })}
        </button>
      )}
      {dragging && !compact ? (
        <div className={over === 'top' ? 'tr-top on' : 'tr-top'} {...target(null)}>
          {m.tree_to_top()}
        </div>
      ) : null}
    </div>
  );
}

/** A line to type entries one after the other; Escape or leaving it empty closes it. */
function Adder({
  type,
  values,
  name,
  onClose,
}: Readonly<{
  type: Type;
  values: Record<string, string>;
  name: string;
  onClose: () => void;
}>) {
  const { submit } = useConsole();
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  async function add(event: FormEvent) {
    event.preventDefault();
    const said = title.trim();
    if (!said) return onClose();
    setBusy(true);
    const change = await submit(
      { ops: [{ op: 'entry.create', type: type.id, values: { ...values, title: said } }] },
      m.linked_added({ title: said }),
    );
    setBusy(false);
    if (change) setTitle('');
  }
  return (
    <form className="tk-add tr-add" onSubmit={add}>
      <Icon name="i-plus" />
      <input
        // The person just asked to type here.
        ref={(input) => input?.focus()}
        value={title}
        maxLength={200}
        readOnly={busy}
        aria-label={name}
        placeholder={name}
        enterKeyHint="done"
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.stopPropagation();
          onClose();
        }}
        onBlur={() => !title.trim() && !busy && onClose()}
      />
    </form>
  );
}
