import { useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '@trame/design';
import { placeDiagram, structureLinks, type Visual } from '@trame/contracts';
import { KIND_ICON } from '@/shared/words/kinds.ts';
import { part } from '@/shared/ui/part.ts';
import * as m from '@/paraglide/messages.js';

type Drawn = Extract<Visual, { kind: 'structure' }>;
type DrawnField = Drawn['collections'][0]['fields'][0];

const KIND: Record<DrawnField['kind'], () => string> = {
  text: m.kind_text,
  date: m.kind_date,
  money: m.kind_money,
  number: m.kind_number,
  choice: m.kind_choice,
  checkbox: m.kind_checkbox,
  file: m.kind_file,
  link: m.kind_link,
  person: m.kind_person,
  rollup: m.kind_rollup,
  formula: m.kind_formula,
};
const OP: Record<string, () => string> = {
  count: m.rollup_op_count,
  sum: m.rollup_op_sum,
  avg: m.rollup_op_avg,
  min: m.rollup_op_min,
  max: m.rollup_op_max,
  share: m.rollup_op_share,
};
const MARK = {
  new: m.talk_mark_new,
  changed: m.talk_mark_changed,
  gone: m.talk_mark_gone,
};
/** The room a column needs to be read, and what an arrow needs beside it. */
const COLUMN = 176;
const GAP = 46;

/**
 * Collections with every field, and an arrow from the field that points to what it points to: side
 * by side when there is room, else one under the other with the arrows along the edge.
 */
export function StructureDrawing({ d }: Readonly<{ d: Drawn }>) {
  const box = useRef<HTMLDivElement>(null);
  const [paths, setPaths] = useState<string[]>([]);
  const [width, setWidth] = useState(0);
  const links = structureLinks(d);
  const placed = placeDiagram(
    d.collections.map((c) => ({ id: c.name })),
    links.filter((l) => l.from !== l.to),
  );
  // What others point to comes first, as one would tell it.
  const last = Math.max(...placed.map((p) => p.rank));
  const columns: Drawn['collections'][] = [];
  for (const p of [...placed].sort((a, b) => a.place - b.place))
    (columns[last - p.rank] ??= []).push(d.collections.find((c) => c.name === p.id)!);
  const across = links.length > 0 && width >= columns.length * (COLUMN + GAP) - GAP;
  const column = new Map(placed.map((p) => [p.id, last - p.rank]));
  const layout = !links.length ? 'grid' : across ? 'across' : 'stack';

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const draw = () => {
      const at = el.getBoundingClientRect();
      const place = (e: Element | null | undefined) => {
        const r = e?.getBoundingClientRect();
        return r && { x: r.left - at.left, y: r.top - at.top, w: r.width };
      };
      const card = (name: string) =>
        [...el.querySelectorAll<HTMLElement>('[data-collection]')].find(
          (e) => e.dataset.collection === name,
        );
      let lane = 0;
      const next = links.flatMap((l) => {
        const from = card(l.from);
        const row = place(
          [...(from?.querySelectorAll<HTMLElement>('[data-link]') ?? [])].find(
            (e) => e.dataset.link === l.label,
          ),
        );
        const a = place(from);
        const b = place(card(l.to));
        if (!row || !a || !b) return [];
        const [y, to] = [row.y + 13, b.y + 19];
        const step = column.get(l.to)! - column.get(l.from)!;
        if (across && step > 0) {
          const [x1, x2] = [a.x + a.w, b.x - 5];
          const mid = x2 - 14 - 7 * (lane++ % 4);
          return [`M${x1} ${y}H${mid}V${to}H${x2}`];
        }
        if (across && step < 0) {
          const [x1, x2] = [a.x, b.x + b.w + 5];
          const mid = x1 - 14 - 7 * (lane++ % 4);
          return [`M${x1} ${y}H${mid}V${to}H${x2}`];
        }
        // Along the right edge: one column, or two collections of the same one.
        const x = Math.max(a.x + a.w, b.x + b.w) + 12 + 8 * (lane++ % 4);
        return [`M${a.x + a.w} ${y}H${x}V${to}H${b.x + b.w + 5}`];
      });
      setPaths((was) => (was.join() === next.join() ? was : next));
      setWidth(el.clientWidth);
    };
    draw();
    const watch = new ResizeObserver(draw);
    watch.observe(el);
    void document.fonts?.ready.then(draw);
    // The boxes come in with a small move: measured again where they land.
    el.addEventListener('animationend', draw);
    return () => {
      watch.disconnect();
      el.removeEventListener('animationend', draw);
    };
  }, [d, across]);

  const card = (c: Drawn['collections'][0], i: number) => (
    <section
      key={c.name}
      className="erd-t"
      data-collection={c.name}
      {...part(c.name)}
      style={{ animationDelay: `${i * 80}ms` }}
    >
      <header>
        <b>{c.name}</b>
        {c.mark ? <span className="mk">{MARK[c.mark]()}</span> : null}
        {c.note ? <small>{c.note}</small> : null}
      </header>
      <ul>
        {c.fields.map((f, n) => (
          <li
            key={n}
            className={f.mark ?? ''}
            data-part={`${c.name}, ${f.label}`}
            {...(f.kind === 'link' ? { 'data-link': f.label } : {})}
          >
            <span>
              {f.label}
              {f.mark && c.mark !== 'new' ? <span className="mk">{MARK[f.mark]()}</span> : null}
            </span>
            <span className={f.kind === 'link' ? 'erd-l' : 'k'}>{holds(f)}</span>
            {f.options?.length ? <span className="opts">{f.options.join(' · ')}</span> : null}
          </li>
        ))}
      </ul>
      {c.examples?.length ? (
        <div className="erd-x">
          <small>{m.talk_examples()}</small>
          {c.examples.map((row, n) => (
            <p key={n}>{row.filter(Boolean).join(' · ')}</p>
          ))}
        </div>
      ) : null}
    </section>
  );
  return (
    <>
      <div
        ref={box}
        className={`erd ${layout}`}
        style={
          layout === 'stack'
            ? ({ '--gut': `${16 + 8 * Math.min(4, links.length)}px` } as React.CSSProperties)
            : undefined
        }
      >
        <svg aria-hidden="true" width="100%" height="100%">
          <defs>
            <marker
              id="erd-end"
              viewBox="0 0 8 8"
              refX="4"
              refY="4"
              markerWidth="7"
              markerHeight="7"
              orient="auto"
            >
              <path d="M1 1 6.5 4 1 7" />
            </marker>
          </defs>
          {paths.map((p, i) => (
            <path key={i} d={p} markerEnd="url(#erd-end)" />
          ))}
        </svg>
        {layout === 'across'
          ? columns.map((all, i) => (
              <div className="erd-c" key={i}>
                {all.map((c, n) => card(c, i + n))}
              </div>
            ))
          : d.collections.map(card)}
      </div>
      {d.views?.length ? (
        <p className="erd-v">
          <b>{m.talk_views()}</b>
          {d.views.map((v, i) => (
            <span key={i}>
              <Icon name={KIND_ICON[v.kind]} />
              {v.name}
              {v.mark && v.mark !== 'new' ? <span className="mk">{MARK[v.mark]()}</span> : null}
            </span>
          ))}
        </p>
      ) : null}
    </>
  );
}

/** What a field holds, in the person's words. */
function holds(f: DrawnField): string {
  if (f.kind === 'link') return `→ ${f.to ?? ''}${f.multiple ? ` (${m.talk_several()})` : ''}`;
  if (f.kind === 'rollup')
    // An idea may say it all in its own words; what exists names the operation and what it reads.
    return f.op || !f.detail
      ? [OP[f.op ?? '']?.() ?? KIND.rollup(), f.detail, f.to].filter(Boolean).join(' · ')
      : f.detail;
  const extra =
    f.kind === 'formula' ? f.detail : (f.detail ?? (f.multiple ? m.talk_several() : ''));
  return `${KIND[f.kind]()}${extra ? ` · ${extra}` : ''}`;
}
