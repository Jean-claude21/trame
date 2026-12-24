import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon, type IconName } from '@trame/design';
import { columnDecimals, placeDiagram, type Visual } from '@trame/contracts';
import { readEntries, type Entry, type Structure } from './api.ts';
import { useConsole } from './context.tsx';
import { formatDate, formatNumber, titleOf, typeById } from './format.ts';
import { Pinned } from './Home.tsx';
import { Markdown } from './Markdown.tsx';
import { useOpenEntry } from './open.ts';
import { part } from './part.ts';
import { Question } from './Question.tsx';
import { Chart } from './DrawnChart.tsx';
import { StructureDrawing } from './StructureDrawing.tsx';
import { isDesk } from '@/companion/desk.ts';
import * as m from '@/paraglide/messages.js';

type Lasting = Extract<Visual, { kind: 'entries' | 'view' }>;
type Of<K extends Visual['kind']> = Extract<Visual, { kind: K }>;

const VISUAL_NAME: Record<Visual['kind'], () => string> = {
  diagram: m.talk_v_diagram,
  steps: m.talk_v_steps,
  chart: m.talk_v_chart,
  table: m.talk_v_table,
  options: m.talk_v_options,
  figures: m.talk_v_figures,
  structure: m.talk_v_structure,
  question: m.talk_v_question,
  text: m.talk_v_text,
  entries: m.talk_v_entries,
  view: m.talk_v_view,
  document: m.talk_v_document,
  images: m.talk_v_images,
};
export const VISUAL_ICON: Record<Visual['kind'], IconName> = {
  diagram: 'i-merge',
  steps: 'i-steps',
  chart: 'i-chart',
  table: 'i-table',
  options: 'i-kanban',
  figures: 'i-chart',
  structure: 'i-layers',
  question: 'i-chat',
  text: 'i-note',
  entries: 'i-list',
  view: 'i-layers',
  document: 'i-file',
  images: 'i-photo',
};

/** What a drawing is called: its title, the name of its view, else its kind. */
export const visualName = (visual: Visual, structure: Structure) =>
  visual.title ||
  (visual.kind === 'view' && structure.views.find((v) => v.id === visual.view)?.name) ||
  VISUAL_NAME[visual.kind]();

/** One thing Trame shows (spec 049): drawn by the console from its shape, never a page it wrote. */
export function VisualBlock({ visual }: Readonly<{ visual: Visual }>) {
  return (
    <div className={`vis vis-${visual.kind}`}>
      {visual.title ? <h3>{visual.title}</h3> : null}
      {visual.kind === 'diagram' ? (
        <Diagram d={visual} />
      ) : visual.kind === 'steps' ? (
        <Steps d={visual} />
      ) : visual.kind === 'chart' ? (
        <Chart d={visual} />
      ) : visual.kind === 'table' ? (
        <Table d={visual} />
      ) : visual.kind === 'options' ? (
        <Options d={visual} />
      ) : visual.kind === 'figures' ? (
        <Figures d={visual} />
      ) : visual.kind === 'structure' ? (
        <StructureDrawing d={visual} />
      ) : visual.kind === 'question' ? (
        <Question d={visual} />
      ) : visual.kind === 'text' ? (
        <Words body={visual.body} />
      ) : visual.kind === 'document' ? (
        <Paper d={visual} />
      ) : visual.kind === 'images' ? (
        <Pictures d={visual} />
      ) : (
        <Live d={visual} />
      )}
    </div>
  );
}

function Words({ body }: Readonly<{ body: string }>) {
  const open = useOpenEntry();
  return <Markdown text={body} onEntry={open} />;
}

const DAY = /^\d{4}-\d\d-\d\d(?=$|[T ])/;
/** A document as it will be: its words, then its sheets, saying what was read in Trame. */
function Paper({ d }: Readonly<{ d: Of<'document'> }>) {
  const cell = (v: string | number | boolean | null, decimals: number) =>
    v === null
      ? ''
      : typeof v === 'number'
        ? formatNumber(v, { decimals })
        : typeof v === 'boolean'
          ? v
            ? m.talk_yes()
            : m.talk_no()
          : DAY.test(v)
            ? `${formatDate(v)}${v.length > 10 ? ` ${v.slice(11, 16)}` : ''}`
            : v;
  const named = Boolean(d.body) || (d.sheets ?? []).length !== 1;
  return (
    <div className="paper">
      {d.body ? <Words body={d.body} /> : null}
      {(d.sheets ?? []).map((s, i) => {
        const total = s.total ?? s.rows.length;
        const decimals = s.columns.map((_, j) => columnDecimals(s.rows, j));
        const right = s.columns.map(
          (_, j) =>
            s.rows.some((r) => typeof r[j] === 'number') &&
            s.rows.every((r) => r[j] == null || typeof r[j] === 'number'),
        );
        return (
          <section key={i} aria-label={s.name}>
            {named ? <h4>{s.name}</h4> : null}
            <div className="vtab">
              <table>
                <thead>
                  <tr>
                    {s.columns.map((c, j) => (
                      <th key={j} className={right[j] ? 'r' : ''}>
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {s.rows.map((r, k) => (
                    <tr key={k}>
                      {s.columns.map((_, j) => (
                        <td key={j} className={right[j] ? 'r num' : ''}>
                          {cell(r[j] ?? null, decimals[j]!)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <small className="muted">
              {[
                s.from ? m.paper_read({ count: total }) : m.paper_rows({ count: total }),
                total > s.rows.length ? m.paper_first({ count: s.rows.length }) : null,
                s.partial ? m.paper_partial() : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </section>
        );
      })}
    </div>
  );
}

/** Pictures with where each is from; one of several grows when touched. */
function Pictures({ d }: Readonly<{ d: Of<'images'> }>) {
  const { space } = useConsole();
  const [big, setBig] = useState<number | null>(null);
  const [lost, setLost] = useState<number[]>([]);
  const one = d.images.length === 1;
  return (
    <div className={`vpics${one ? ' one' : ''}`}>
      {d.images.map((p, i) => {
        const name = p.caption || p.source || m.talk_v_images();
        const picture = lost.includes(i) ? (
          <span className="lost">{m.picture_lost()}</span>
        ) : (
          <img
            src={
              p.file
                ? `/v1/spaces/${space.id}/files/${p.file}/content`
                : `/v1/me/pictures?of=${encodeURIComponent(p.sealed ?? '')}`
            }
            alt={name}
            onError={() => setLost((all) => [...all, i])}
          />
        );
        return (
          <figure key={i} className={big === i ? 'big' : ''}>
            {one ? (
              picture
            ) : (
              <button
                type="button"
                aria-expanded={big === i}
                aria-label={m.picture_grow({ name })}
                onClick={() => setBig(big === i ? null : i)}
              >
                {picture}
              </button>
            )}
            <figcaption>
              {p.caption ? <span>{p.caption}</span> : null}
              {p.source ? (
                p.page && !isDesk() ? (
                  <a href={p.page} target="_blank" rel="noopener noreferrer nofollow">
                    {p.source}
                  </a>
                ) : (
                  <small>{p.source}</small>
                )
              ) : null}
            </figcaption>
          </figure>
        );
      })}
    </div>
  );
}

interface Arrow {
  key: string;
  path: string;
  back: boolean;
  label: string | undefined;
  x: number;
  y: number;
  /** The room its words have beside those of its neighbours. */
  room?: number;
}

/** Boxes in ranks, laid by the browser; the arrows are drawn once their places are known. */
function Diagram({ d }: Readonly<{ d: Of<'diagram'> }>) {
  const box = useRef<HTMLDivElement>(null);
  const [arrows, setArrows] = useState<Arrow[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const placed = placeDiagram(d.nodes, d.links);
  const rankOf = new Map(placed.map((p) => [p.id, p.rank]));
  const ranks: (typeof d.nodes)[] = [];
  for (const p of [...placed].sort((a, b) => a.place - b.place))
    (ranks[p.rank] ??= []).push(d.nodes.find((n) => n.id === p.id)!);
  const across = d.direction === 'right' && size.w > ranks.length * 168;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const draw = () => {
      const at = el.getBoundingClientRect();
      const rects = new Map(
        [...el.querySelectorAll<HTMLElement>('[data-node]')].map((n) => {
          const r = n.getBoundingClientRect();
          return [
            n.dataset.node!,
            { x: r.left - at.left, y: r.top - at.top, w: r.width, h: r.height },
          ];
        }),
      );
      let side = 0;
      const near = d.links.filter((l) => rankOf.get(l.to)! - rankOf.get(l.from)! === 1);
      const next = d.links.flatMap((l, i): Arrow[] => {
        const a = rects.get(l.from);
        const b = rects.get(l.to);
        if (!a || !b || l.from === l.to) return [];
        const gap = rankOf.get(l.to)! - rankOf.get(l.from)!;
        const one = { key: `${l.from}-${l.to}-${i}`, label: l.label };
        if (gap === 1) {
          const [x1, y1, x2, y2] = across
            ? [a.x + a.w, a.y + a.h / 2, b.x - 5, b.y + b.h / 2]
            : [a.x + a.w / 2, a.y + a.h + 1, b.x + b.w / 2, b.y - 6];
          const mid = across ? (x1 + x2) / 2 : (y1 + y2) / 2;
          // Several arrows from one box or to one: each says its words by its own box.
          const parts = near.filter((o) => o.from === l.from).length > 1;
          const meets = near.filter((o) => o.to === l.to).length > 1;
          const by = !across && parts !== meets ? (parts ? b : a) : null;
          return [
            {
              ...one,
              ...(by ? { room: by.w } : {}),
              back: false,
              path: across
                ? `M${x1} ${y1}C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`
                : `M${x1} ${y1}C${x1} ${mid} ${x2} ${mid} ${x2} ${y2}`,
              x: by ? by.x + by.w / 2 : (x1 + x2) / 2,
              y: by ? y1 + (y2 - y1) * (parts ? 0.56 : 0.44) : (y1 + y2) / 2,
            },
          ];
        }
        // A way back, a link inside a rank or over several goes around the boxes it would cross.
        const lane = 14 + 12 * (side++ % 3);
        if (across) {
          const y = Math.max(...[...rects.values()].map((r) => r.y + r.h)) + lane;
          const x1 = a.x + a.w / 2;
          const x2 = b.x + b.w / 2;
          return [
            {
              ...one,
              back: gap <= 0,
              path: `M${x1} ${a.y + a.h}C${x1} ${y} ${x1} ${y} ${(x1 + x2) / 2} ${y}S${x2} ${y} ${x2} ${b.y + b.h + 5}`,
              x: (x1 + x2) / 2,
              y,
            },
          ];
        }
        const x = Math.max(...[...rects.values()].map((r) => r.x + r.w)) + lane;
        const y1 = a.y + a.h / 2;
        const y2 = b.y + b.h / 2;
        return [
          {
            ...one,
            back: gap <= 0,
            path: `M${a.x + a.w} ${y1}C${x} ${y1} ${x} ${y1} ${x} ${(y1 + y2) / 2}S${x} ${y2} ${b.x + b.w + 5} ${y2}`,
            x,
            y: (y1 + y2) / 2,
          },
        ];
      });
      setArrows((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
      setSize((was) =>
        was.w === el.clientWidth && was.h === el.scrollHeight
          ? was
          : { w: el.clientWidth, h: el.scrollHeight },
      );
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
    // Drawn again when the drawing or its room changes.
  }, [d, across]);
  const around = d.links.some((l) => rankOf.get(l.to)! - rankOf.get(l.from)! !== 1);

  return (
    <div
      className={`dia${across ? ' across' : ''}${around ? ' around' : ''}`}
      ref={box}
      role="group"
      aria-label={d.title ?? m.talk_v_diagram()}
    >
      <svg width={size.w} height={size.h} aria-hidden="true">
        <defs>
          <marker
            id="dia-end"
            viewBox="0 0 8 8"
            refX="4"
            refY="4"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M1 1 6.5 4 1 7" />
          </marker>
        </defs>
        {arrows.map((a) => (
          <path key={a.key} d={a.path} className={a.back ? 'back' : ''} markerEnd="url(#dia-end)" />
        ))}
      </svg>
      {ranks.map((nodes, r) => (
        <div className="dia-r" key={r}>
          {nodes.map((n) => (
            <div
              key={n.id}
              data-node={n.id}
              {...part(n.label)}
              className={`dia-n${n.tone ? ` t-${n.tone}` : ''}`}
              style={{ animationDelay: `${r * 90}ms` }}
            >
              <b>{n.label}</b>
              {n.detail ? <small>{n.detail}</small> : null}
              <span className="sr">
                {d.links
                  .filter((l) => l.from === n.id)
                  .map(
                    (l) => `${l.label ?? '→'} ${d.nodes.find((x) => x.id === l.to)?.label ?? ''}`,
                  )
                  .join(', ')}
              </span>
            </div>
          ))}
        </div>
      ))}
      {arrows.map((a) =>
        a.label ? (
          <span
            key={a.key}
            className="dia-l"
            aria-hidden="true"
            style={{
              left: Math.min(a.x, size.w - 4),
              top: a.y,
              ...(a.room ? { maxWidth: a.room } : {}),
            }}
          >
            {a.label}
          </span>
        ) : null,
      )}
    </div>
  );
}

function Steps({ d }: Readonly<{ d: Of<'steps'> }>) {
  return (
    <ol className="stp">
      {d.steps.map((s, i) => (
        <li
          key={i}
          {...part(s.label)}
          className={s.state ?? ''}
          style={{ animationDelay: `${i * 60}ms` }}
        >
          <span className="num" aria-hidden="true">
            {s.state === 'done' ? <Icon name="i-check" /> : i + 1}
          </span>
          <div>
            <b>
              {s.label}
              {s.state === 'done' || s.state === 'now' ? (
                <span className="sr">
                  {' '}
                  ({s.state === 'done' ? m.talk_step_done() : m.talk_step_now()})
                </span>
              ) : null}
            </b>
            {s.detail ? <small>{s.detail}</small> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Table({ d }: Readonly<{ d: Of<'table'> }>) {
  const numeric = d.columns.map((_, i) =>
    d.rows.every((r) => !r[i] || /^[-+]?[\d\s.,]+\s?(%|€|\$|[a-z]{1,3})?$/i.test(r[i])),
  );
  return (
    <div className="vtab">
      <table>
        <thead>
          <tr>
            {d.columns.map((c, i) => (
              <th key={i} className={numeric[i] ? 'r' : ''}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {d.rows.map((r, i) => (
            <tr key={i} {...part(r.find(Boolean) ?? '')}>
              {d.columns.map((_, j) => (
                <td key={j} className={numeric[j] ? 'r num' : ''}>
                  {r[j] ?? ''}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Options({ d }: Readonly<{ d: Of<'options'> }>) {
  return (
    <div className="vpick">
      {d.options.map((o, i) => (
        <section key={i} {...part(o.label)} className={o.chosen ? 'chosen' : ''}>
          <h4>
            {o.label}
            {o.chosen ? <span>{m.talk_chosen()}</span> : null}
          </h4>
          <ul>
            {o.good.map((g, j) => (
              <li key={`g${j}`} className="good">
                <Icon name="i-plus" />
                <span className="sr">{m.talk_good()}</span>
                {g}
              </li>
            ))}
            {o.bad.map((b, j) => (
              <li key={`b${j}`} className="bad">
                <Icon name="i-minus" />
                <span className="sr">{m.talk_bad()}</span>
                {b}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Figures({ d }: Readonly<{ d: Of<'figures'> }>) {
  return (
    <dl className="vfig">
      {d.figures.map((f, i) => (
        <div key={i} {...part(f.label)}>
          <dt>{f.label}</dt>
          <dd>
            <b className="num">{f.value}</b>
            {f.detail ? <small>{f.detail}</small> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** What the space holds, read as it is now and again after each change. */
function Live({ d }: Readonly<{ d: Lasting }>) {
  const { space, structure, revision } = useConsole();
  const open = useOpenEntry();
  const [entries, setEntries] = useState<Entry[] | null>(null);
  useEffect(() => {
    let here = true;
    readEntries(space.id)
      .then((r) => here && setEntries(r.entries))
      .catch(() => here && setEntries([]));
    return () => {
      here = false;
    };
  }, [space.id, revision]);
  if (!entries) return <div className="vwait" aria-hidden="true" />;
  if (d.kind === 'view') {
    const view = structure.views.find((v) => v.id === d.view);
    return view ? (
      <Pinned view={view} entries={entries} />
    ) : (
      <p className="muted">{m.talk_v_gone()}</p>
    );
  }
  const found = d.entries.flatMap((id) => entries.find((e) => e.id === id) ?? []);
  if (!found.length) return <p className="muted">{m.talk_v_gone()}</p>;
  return (
    <section className="blk">
      {found.map((e) => (
        <button key={e.id} type="button" className="it click" onClick={() => open(e.id)}>
          <span className="body">
            <b>{titleOf(e)}</b>
            <small>{typeById(structure, e.typeId)?.name}</small>
          </span>
        </button>
      ))}
    </section>
  );
}
