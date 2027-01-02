import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearch } from '@tanstack/react-router';
import {
  BLOCK_SIZES,
  FIRST_BLOCKS,
  happenedOn,
  isOwnCard,
  listHue,
  PERIODS,
  periodSpan,
  proposeBlocks,
  soundBlocks,
  type Block,
  type BlockSize,
  type Names,
  type OwnCard,
  type Period,
} from '@trame/contracts';
import { Icon } from '@trame/design';
import {
  canApply,
  canPropose,
  type Entry,
  type Operation,
  type View,
} from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { DashCard } from './DashCard.tsx';
import { DashCatalogue } from './DashCatalogue.tsx';
import { CardSettings } from './CardSettings.tsx';
import { cardName, OWN_NAME, PERIOD_NAME } from './dashText.ts';
import { HolderLink, holderOfView, viewScope, type Holder } from '@/shared/words/holders.tsx';
import { Own, type Shown } from './OwnBlocks.tsx';
import { VIEW_TOOLS } from '../AppHead.tsx';
import { iso } from '@/shared/words/time.ts';
import { useViewEntries, ViewBlock } from '../ViewBlock.tsx';
import * as m from '@/paraglide/messages.js';

const SIZE_NAME: Record<BlockSize, () => string> = {
  s: m.dash_s,
  m: m.dash_m,
  w: m.dash_w,
  l: m.dash_l,
};
const MOST = 24;
/** A block being arranged: it keeps its key while its settings change. */
interface Placed {
  key: number;
  block: Block;
}

/**
 * A dashboard (specs 042, 088): cards with their own settings, saved views and Trame's own blocks, in
 * the order and the width the person gives them. Trame proposes one from the data; nothing is kept
 * before it is saved.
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
  const { per } = useSearch({ strict: false }) as { per?: string };
  const { types } = shown;
  const today = iso(new Date());
  const last = useRef(0);
  const place = (blocks: Block[]): Placed[] =>
    blocks.map((block) => ({ key: ++last.current, block }));
  const [draft, setDraft] = useState<Placed[] | null>(() =>
    // Not saved yet: it opens on the proposal itself.
    view.id ? null : place(proposeBlocks(types, shown.entries, today)),
  );
  const [proposed, setProposed] = useState(!view.id);
  const [adding, setAdding] = useState(false);
  const [setting, setSetting] = useState<number | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  // On a wide screen the tools stand beside the tabs: the page starts with its figures.
  // Found once drawn: arriving from another page, the tabs are not there before.
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (window.innerWidth > 760) setSlot(document.getElementById(VIEW_TOOLS));
  }, []);
  const period = per === 'all' ? undefined : (PERIODS.find((p) => p === per) ?? view.layout.period);
  const mine = new Set(holder.types.map((t) => t.id));
  // Only what this dashboard's collections hold: a view of others belongs to their own.
  const usable = structure.views.filter((v) => {
    if (v.kind === 'overview') return false;
    const of = holderOfView(structure, v, m.space_all());
    const read = v.filter.types?.length ? v.filter.types : (of?.types ?? []).map((t) => t.id);
    return Boolean(of) && read.every((id) => mine.has(id));
  });
  const viewOf = (b: Block) => ('view' in b ? usable.find((v) => v.id === b.view) : undefined);
  const typeOf = (b: OwnCard) =>
    types.find((t) => t.id === ('chart' in b ? b.chart.type : b.list.type))!;
  /** Several lists: each has its colour. One alone: its figures wear the topic's. */
  const limited = (b: Block) => 'chart' in b && Boolean(b.chart.limit);
  const hueOf = (b: OwnCard) => {
    // What is left under a limit speaks first: it wears the topic's colour, the others stay calm.
    if (blocks.some(limited)) return limited(b) ? holder.app?.hue : undefined;
    const of = holder.types.findIndex((t) => t.id === typeOf(b).id);
    if (holder.types.length > 1) return listHue(holder.app?.hue, Math.max(0, of));
    return 'chart' in b && ['figure', 'progress'].includes(b.chart.form)
      ? listHue(holder.app?.hue, 0)
      : undefined;
  };
  const nameOf = (b: Block) =>
    'show' in b
      ? OWN_NAME[b.show]()
      : isOwnCard(b)
        ? cardName(b, typeOf(b))
        : (viewOf(b)?.name ?? '');
  /** What still holds: a view, a collection or a field removed since takes its card away. */
  const sound = (blocks: Block[]) =>
    soundBlocks(blocks, types).filter((b) => !('view' in b) || viewOf(b));
  const kept = view.layout.blocks;
  const placed: Placed[] =
    draft ?? sound(kept ?? FIRST_BLOCKS).map((block, key) => ({ key: -1 - key, block }));
  const blocks = placed.map((p) => p.block);
  const editing = draft !== null;
  const mayPropose = canPropose(space.role) && !space.shared;
  // The settings of a card changed outside the arranging are kept at once: only by who applies.
  const direct = mayPropose && canApply(space.role) && !editing && Boolean(view.id);
  const patch = (key: number, block: Block) =>
    setDraft((now) => now!.map((p) => (p.key === key ? { ...p, block } : p)));
  const move = (from: number, to: number) =>
    setDraft((now) => {
      const next = [...now!];
      const [one] = next.splice(from, 1);
      next.splice(to, 0, one!);
      return next;
    });
  const stop = () => {
    setDraft(null);
    setProposed(false);
    setSetting(null);
  };
  const setPeriod = (next: string) =>
    void navigate({
      to: '.',
      search: (p: Record<string, unknown>) => ({ ...p, per: next }),
      replace: true,
    });
  const show = (v: string | undefined) =>
    void navigate({
      to: '.',
      search: (p: Record<string, unknown>) => ({ ...p, v, per: undefined }),
      replace: true,
    });

  async function save(next: Block[]) {
    setBusy(true);
    const layout = { blocks: next, ...(period ? { period } : {}) };
    const change = await submit(
      {
        ops: [
          view.id
            ? { op: 'view.update', view: view.id, values: { layout } }
            : {
                op: 'view.create',
                view: { ...viewScope(holder), name: view.name, kind: 'overview', layout },
              },
        ],
      },
      m.dash_saved(),
    );
    setBusy(false);
    if (!change) return;
    if (view.id) return stop();
    const made = change.effects.find((e) => e.kind === 'view.created')?.id;
    show(change.state === 'applied' ? made : undefined);
  }

  /** An answer is kept on the card: what it writes and that it was given are one change. */
  function answer(at: number, key: string | null, ops: Operation[], said: string) {
    // What is settled leaves by itself: nothing to remember.
    if (key === null) return void submit({ ops }, said);
    const next = blocks.map((b, j) =>
      j === at && 'list' in b
        ? { ...b, list: { ...b.list, seen: [...(b.list.seen ?? []), key].slice(-200) } }
        : b,
    );
    const layout = { ...view.layout, blocks: next };
    void submit({ ops: [...ops, { op: 'view.update', view: view.id, values: { layout } }] }, said);
  }

  const dated = types.some((t) => t.fields.some((f) => f.kind === 'date'));
  const span = period && periodSpan(period, today);
  /** Trame's own figures and stages count what happened in the period; what comes is left whole. */
  const during = span
    ? shown.entries.filter((e) => {
        const date = happenedOn(types.find((t) => t.id === e.typeId)?.fields ?? []);
        const day = date && e.values[date.key];
        return (
          !date || (typeof day === 'string' && day >= span.from && day.slice(0, 10) <= span.to)
        );
      })
    : shown.entries;

  const tools = (
    <div className={`dash-top${editing ? ' ed' : ''}`}>
      {dated ? (
        <select
          className="finp dash-per"
          aria-label={m.dash_period()}
          value={period ?? 'all'}
          onChange={(e) => setPeriod(e.target.value)}
        >
          <option value="all">{m.dash_period_all()}</option>
          {PERIODS.map((p) => (
            <option key={p} value={p}>
              {PERIOD_NAME[p]()}
            </option>
          ))}
        </select>
      ) : null}
      <span className="sp" />
      {!mayPropose ? null : editing ? (
        <>
          <button
            className="btn sm"
            type="button"
            disabled={blocks.length >= MOST}
            title={blocks.length >= MOST ? m.dash_full() : undefined}
            onClick={() => setAdding(true)}
          >
            <Icon name="i-plus" />
            {m.dash_add_card()}
          </button>
          <button
            className="btn sm ghost"
            type="button"
            onClick={() => (view.id ? stop() : show(undefined))}
          >
            {m.dash_cancel()}
          </button>
          <button className="btn sm pri" type="button" disabled={busy} onClick={() => save(blocks)}>
            {canApply(space.role) ? m.dash_done() : m.propose_submit()}
          </button>
        </>
      ) : (
        <>
          <button
            className="btn sm ghost"
            type="button"
            onClick={() => {
              setDraft(place(proposeBlocks(types, shown.entries, today)));
              setProposed(true);
            }}
          >
            <Icon name="i-refresh" />
            {m.dash_propose()}
          </button>
          <button className="btn sm ghost" type="button" onClick={() => setDraft(place(blocks))}>
            <Icon name="i-pen" />
            {m.dash_arrange()}
          </button>
        </>
      )}
    </div>
  );
  return (
    <div className="pb dash">
      {slot && !editing ? createPortal(tools, slot) : tools}
      {editing && proposed ? <p className="dash-say">{m.dash_proposed()}</p> : null}
      {mayPropose && !editing && !kept ? <p className="dash-say">{m.dash_propose_hint()}</p> : null}
      {blocks.length ? null : <div className="empty">{m.dash_empty()}</div>}
      <div className="dash-g">
        {placed.map(({ key, block: b }, i) => {
          const name = nameOf(b);
          const own = isOwnCard(b) ? b : null;
          return (
            <section
              key={key}
              className={`dash-b w-${b.size}${editing ? ' ed' : ''}${dragged === i ? ' moving' : ''}`}
              aria-label={name}
              onDragOver={(e) => {
                if (dragged === null) return;
                e.preventDefault();
                if (dragged === i) return;
                move(dragged, i);
                setDragged(i);
              }}
              onDrop={(e) => e.preventDefault()}
            >
              {editing ? (
                <div className="dash-tools">
                  <span
                    className="dash-grip"
                    draggable
                    title={m.dash_drag({ name })}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', name);
                      e.dataTransfer.setDragImage(e.currentTarget.closest('section')!, 20, 20);
                      setDragged(i);
                    }}
                    onDragEnd={() => setDragged(null)}
                  ></span>
                  <select
                    className="dash-of"
                    aria-label={m.dash_size({ name })}
                    value={b.size}
                    onChange={(e) => patch(key, { ...b, size: e.target.value as BlockSize })}
                  >
                    {BLOCK_SIZES.map((size) => (
                      <option key={size} value={size}>
                        {SIZE_NAME[size]()}
                      </option>
                    ))}
                  </select>
                  <span className="sp" />
                  {(
                    [
                      ['up', i - 1, i === 0, m.dash_up({ name })],
                      ['dn', i + 1, i === placed.length - 1, m.dash_down({ name })],
                    ] as const
                  ).map(([way, to, off, label]) => (
                    <button
                      key={way}
                      className={`iconbtn ${way}`}
                      type="button"
                      disabled={off}
                      aria-label={label}
                      title={label}
                      onClick={() => move(i, to)}
                    >
                      <Icon name="i-chev" />
                    </button>
                  ))}
                  {own ? (
                    <>
                      <button
                        className={`iconbtn${setting === key ? ' on' : ''}`}
                        type="button"
                        aria-expanded={setting === key}
                        aria-label={m.dash_settings({ name })}
                        title={m.dash_settings({ name })}
                        onClick={() => setSetting(setting === key ? null : key)}
                      >
                        <Icon name="i-gear" />
                      </button>
                      <button
                        className="iconbtn"
                        type="button"
                        disabled={blocks.length >= MOST}
                        aria-label={m.dash_copy({ name })}
                        title={m.dash_copy({ name })}
                        onClick={() =>
                          setDraft([
                            ...placed.slice(0, i + 1),
                            ...place([own]),
                            ...placed.slice(i + 1),
                          ])
                        }
                      >
                        <Icon name="i-copy" />
                      </button>
                    </>
                  ) : null}
                  <button
                    className="iconbtn"
                    type="button"
                    aria-label={m.dash_remove({ name })}
                    title={m.dash_remove({ name })}
                    onClick={() => setDraft(placed.filter((p) => p.key !== key))}
                  >
                    <Icon name="i-x" />
                  </button>
                </div>
              ) : null}
              {own ? (
                <DashCard
                  card={own}
                  types={types}
                  entries={shown.entries}
                  names={names}
                  period={period}
                  hue={hueOf(own)}
                  editing={editing}
                  onAnswer={direct ? (key, ops, said) => answer(i, key, ops, said) : undefined}
                  onWrite={direct ? (ops, said) => void submit({ ops: [...ops] }, said) : undefined}
                  onChange={
                    editing
                      ? (next) => patch(key, next)
                      : direct
                        ? (next) => void save(blocks.map((x, j) => (j === i ? next : x)))
                        : undefined
                  }
                >
                  {editing && setting === key ? (
                    <CardSettings
                      card={own}
                      type={typeOf(own)}
                      structure={structure}
                      onChange={(next) => patch(key, next)}
                    />
                  ) : null}
                </DashCard>
              ) : 'show' in b ? (
                <Own
                  kind={b.show}
                  {...shown}
                  entries={b.show === 'coming' ? shown.entries : during}
                />
              ) : (
                <SavedBlock
                  view={viewOf(b)!}
                  all={all}
                  names={names}
                  held={holder.types.map((t) => t.id)}
                  period={period}
                />
              )}
            </section>
          );
        })}
      </div>
      {adding ? (
        <DashCatalogue
          types={types}
          entries={shown.entries}
          names={names}
          views={usable}
          blocks={blocks}
          onAdd={(block) =>
            setDraft((now) => (now!.length < MOST ? [...now!, ...place([block])] : now))
          }
          onNewChart={
            view.id
              ? () =>
                  void navigate({
                    to: '.',
                    search: (p: Record<string, unknown>) => ({
                      ...p,
                      add: 'view',
                      at: `chart:${view.id}`,
                      e: undefined,
                    }),
                  })
              : null
          }
          onClose={() => setAdding(false)}
        />
      ) : null}
    </div>
  );
}

function SavedBlock({
  view,
  all,
  names,
  held,
  period,
}: Readonly<{
  view: View;
  all: Entry[];
  names: Names;
  held: string[];
  period: Period | undefined;
}>) {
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
      <ViewBlock
        view={view}
        kept={kept}
        holder={holder}
        names={names}
        entries={all}
        held={held}
        period={period}
      />
    </div>
  );
}
