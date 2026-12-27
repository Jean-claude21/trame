import { useState, type ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  BLOCK_SIZES,
  FIRST_BLOCKS,
  OWN_BLOCKS,
  doneOption,
  summarize,
  type Block,
  type BlockSize,
  type Names,
  type OwnBlock,
  type SummaryOp,
  type TableSettings,
} from '@trame/contracts';
import { Icon } from '@trame/design';
import { canApply, canPropose, type Entry, type Field, type Type, type View } from './api.ts';
import { useConsole } from './context.tsx';
import { daysUntil, formatDate, relative, titleOf } from './format.ts';
import { HolderLink, holderOfView, type Holder } from './holders.tsx';
import { openProps } from './press.ts';
import { SUMMARY_NAME, summaryText } from './table.ts';
import { useViewEntries, ViewBlock } from './ViewBlock.tsx';
import { datedEntries } from './views.ts';
import * as m from '@/paraglide/messages.js';

type Choice = Extract<Field, { kind: 'choice' }>;
/** The summaries worth a place in the overview: values, not counts of filled cells. */
const FIGURES: SummaryOp[] = ['sum', 'avg', 'min', 'max'];
const OWN_NAME: Record<OwnBlock, () => string> = {
  figures: m.dash_figures,
  stages: m.overview_by_stage,
  coming: m.overview_coming,
};
const SIZE_NAME: Record<BlockSize, () => string> = { s: m.dash_s, m: m.dash_m, l: m.dash_l };

interface Shown {
  types: Type[];
  /** The entries this view keeps: what its own blocks read. */
  entries: Entry[];
  /** The collection whose stages are counted, and the choice they follow (spec 034). */
  staged: Type | undefined;
  stage: Choice | null;
  /** Where the figures to show were chosen: under the columns of a table (spec 033). */
  tables: Record<string, TableSettings>;
}

/**
 * The overview, now a dashboard (spec 042): its own figures, stages and what comes next, and any
 * other view of the same collections, in the order and the width the person gives them.
 */
export function Dashboard({
  view,
  holder,
  all,
  names,
  ...shown
}: Shown & Readonly<{ view: View; holder: Holder; all: Entry[]; names: Names }>) {
  const { space, structure, submit } = useConsole();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Block[] | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = new Set(holder.types.map((t) => t.id));
  // Only what this dashboard's collections hold: a view of others belongs to their own.
  const usable = structure.views.filter((v) => {
    if (v.kind === 'overview') return false;
    const of = holderOfView(structure, v, m.space_all());
    const read = v.filter.types?.length ? v.filter.types : (of?.types ?? []).map((t) => t.id);
    return Boolean(of) && read.every((id) => mine.has(id));
  });
  const viewOf = (b: Block) => ('view' in b ? usable.find((v) => v.id === b.view) : undefined);
  const nameOf = (b: Block) => ('show' in b ? OWN_NAME[b.show]() : (viewOf(b)?.name ?? ''));
  const blocks = (draft ?? view.layout.blocks ?? FIRST_BLOCKS).filter(
    (b) => 'show' in b || viewOf(b),
  );
  const editing = draft !== null;
  const swap = (i: number, j: number) => {
    const next = [...blocks];
    [next[i], next[j]] = [next[j]!, next[i]!];
    setDraft(next);
  };
  async function save() {
    setBusy(true);
    const change = await submit(
      { ops: [{ op: 'view.update', view: view.id, values: { layout: { blocks } } }] },
      m.dash_saved(),
    );
    setBusy(false);
    if (change) setDraft(null);
  }
  const free = usable.filter((v) => !blocks.some((b) => 'view' in b && b.view === v.id));
  const own = OWN_BLOCKS.filter((k) => !blocks.some((b) => 'show' in b && b.show === k));
  return (
    <div className="pb dash">
      {canPropose(space.role) && !space.shared ? (
        <div className="dash-top">
          {editing ? (
            <>
              <select
                className="finp"
                value=""
                aria-label={m.dash_add()}
                onChange={(e) => {
                  const [what, id = ''] = e.target.value.split(':');
                  if (what === 'new')
                    void navigate({
                      to: '.',
                      search: (p: Record<string, unknown>) => ({
                        ...p,
                        add: 'view',
                        at: `chart:${view.id}`,
                        e: undefined,
                      }),
                    });
                  else if (what === 'own')
                    setDraft([...blocks, { show: id as OwnBlock, size: 'l' }]);
                  else setDraft([...blocks, { view: id, size: 'm' }]);
                }}
              >
                <option value="">{m.dash_add()}</option>
                <option value="new">{m.dash_new_chart()}</option>
                {free.map((v) => (
                  <option key={v.id} value={`view:${v.id}`}>
                    {v.name}
                  </option>
                ))}
                {own.map((k) => (
                  <option key={k} value={`own:${k}`}>
                    {OWN_NAME[k]()}
                  </option>
                ))}
              </select>
              <button className="btn sm pri" type="button" disabled={busy} onClick={save}>
                {canApply(space.role) ? m.dash_done() : m.propose_submit()}
              </button>
              <button className="btn sm ghost" type="button" onClick={() => setDraft(null)}>
                {m.dash_cancel()}
              </button>
            </>
          ) : (
            <button className="btn sm ghost" type="button" onClick={() => setDraft(blocks)}>
              <Icon name="i-group" />
              {m.dash_arrange()}
            </button>
          )}
        </div>
      ) : null}
      {blocks.length ? null : <div className="empty">{m.dash_empty()}</div>}
      <div className="dash-g">
        {blocks.map((b, i) => {
          const name = nameOf(b);
          const saved = viewOf(b);
          return (
            <section
              key={'show' in b ? b.show : b.view}
              className={`dash-b w-${b.size}${editing ? ' ed' : ''}`}
              aria-label={name}
            >
              {editing ? (
                <div className="dash-tools">
                  <b>{name}</b>
                  <span className="seg" role="group" aria-label={m.dash_size({ name })}>
                    {BLOCK_SIZES.map((size) => (
                      <button
                        key={size}
                        type="button"
                        className={b.size === size ? 'on' : ''}
                        aria-pressed={b.size === size}
                        onClick={() =>
                          setDraft(blocks.map((x, j) => (j === i ? { ...x, size } : x)))
                        }
                      >
                        {SIZE_NAME[size]()}
                      </button>
                    ))}
                  </span>
                  <button
                    className="iconbtn up"
                    type="button"
                    disabled={i === 0}
                    aria-label={m.dash_up({ name })}
                    title={m.dash_up({ name })}
                    onClick={() => swap(i, i - 1)}
                  >
                    <Icon name="i-chev" />
                  </button>
                  <button
                    className="iconbtn dn"
                    type="button"
                    disabled={i === blocks.length - 1}
                    aria-label={m.dash_down({ name })}
                    title={m.dash_down({ name })}
                    onClick={() => swap(i, i + 1)}
                  >
                    <Icon name="i-chev" />
                  </button>
                  <button
                    className="iconbtn"
                    type="button"
                    aria-label={m.dash_remove({ name })}
                    title={m.dash_remove({ name })}
                    onClick={() => setDraft(blocks.filter((_, j) => j !== i))}
                  >
                    <Icon name="i-x" />
                  </button>
                </div>
              ) : null}
              {'show' in b ? (
                <Own kind={b.show} {...shown} />
              ) : (
                <SavedBlock
                  view={saved!}
                  all={all}
                  names={names}
                  held={holder.types.map((t) => t.id)}
                />
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function SavedBlock({
  view,
  all,
  names,
  held,
}: Readonly<{ view: View; all: Entry[]; names: Names; held: string[] }>) {
  const { space, structure } = useConsole();
  const holder = holderOfView(structure, view, m.space_all());
  const kept = useViewEntries(view, holder, all);
  if (!holder) return null;
  return (
    <div className="blk">
      <div className="blk-h">
        <h2>{view.name}</h2>
        <span className="sp" />
        <HolderLink space={space.id} holder={holder} search={{ v: view.id }}>
          {['chart', 'tracker', 'timeline', 'tree'].includes(view.kind)
            ? m.open()
            : m.home_pinned_all({ count: kept.length })}
        </HolderLink>
      </div>
      <ViewBlock view={view} kept={kept} holder={holder} names={names} entries={all} held={held} />
    </div>
  );
}

function Own({ kind, ...shown }: Shown & { kind: OwnBlock }) {
  if (kind === 'figures') return <KeyFigures {...shown} />;
  if (kind === 'stages') return <Stages {...shown} />;
  return <Coming {...shown} />;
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

function KeyFigures({ types, entries, staged, stage, tables }: Shown) {
  const dated = datedEntries(entries, types);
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
  if (staged && stage && doneOption(stage)) {
    const last = doneOption(stage);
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
  return (
    <div className="kpis" style={{ '--n': kpis.length } as React.CSSProperties}>
      {kpis.map((k) => (
        <Kpi key={k.label} {...k} />
      ))}
    </div>
  );
}

function Stages({ entries, staged, stage }: Shown) {
  if (!stage || !staged) return null;
  const counts = stage.options.map((o) => ({
    o,
    n: entries.filter((e) => e.typeId === staged.id && e.values[stage.key] === o).length,
  }));
  const most = Math.max(1, ...counts.map((s) => s.n));
  return (
    <div className="blk">
      <div className="blk-h">
        <h2>{m.overview_by_stage()}</h2>
      </div>
      <div className="bars">
        {counts.map(({ o, n }) => (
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
    </div>
  );
}

function Coming({ types, entries }: Shown) {
  const navigate = useNavigate();
  const ahead = datedEntries(entries, types).filter((x) => daysUntil(x.date) >= 0);
  const open = (id: string) =>
    void navigate({
      to: '.',
      search: (prev: Record<string, unknown>) => ({ ...prev, e: id, add: undefined }),
    });
  return (
    <div className="blk">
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
    </div>
  );
}
