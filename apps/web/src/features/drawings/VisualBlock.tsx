import { useEffect, useState, type ComponentType } from 'react';
import type { IconName } from '@trame/design';
import { picturesIn, pieceOf } from '@trame/render';
import { columnDecimals, loneFence, type Visual } from '@trame/contracts';
import { readEntries } from '@/shared/data/api.ts';
import type { Entry, Structure } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { formatDate, formatNumber, titleOf, typeById } from '@/shared/words/format.ts';
import { Pinned } from '@/features/views/index.ts';
import { Placing } from '@/render/fences.tsx';
import { Markdown } from '@/render/Markdown.tsx';
import { useOpenEntry } from '@/shared/data/open.ts';
import { Question } from './Question.tsx';
import { Chart } from './DrawnChart.tsx';
import { StructureDrawing } from './StructureDrawing.tsx';
import * as m from '@/paraglide/messages.js';

type Of<K extends Visual['kind']> = Extract<Visual, { kind: K }>;

interface Shape<K extends Visual['kind']> {
  name: (d: Of<K>, structure: Structure) => string;
  icon: IconName;
  View: ComponentType<{ d: Of<K> }>;
  /** Trame's own data or a question: nothing in it to touch, file or keep. */
  live?: boolean;
  /** What the person asks to make it real, and the words of the button. */
  make?: (d: Of<K>) => { label: string; say: string } | null;
}
/** Every shape Trame shows, once: to add one, give its line here. */
const SHAPES: { [K in Visual['kind']]: Shape<K> } = {
  chart: { name: () => m.talk_v_chart(), icon: 'i-chart', View: Chart },
  structure: {
    name: () => m.talk_v_structure(),
    icon: 'i-layers',
    View: StructureDrawing,
    // Not what already is, nor what already waits.
    make: (d) =>
      d.held || d.collections.some((c) => c.mark)
        ? null
        : { label: m.talk_make_app(), say: m.talk_make_app_say() },
  },
  question: { name: () => m.talk_v_question(), icon: 'i-chat', View: Question, live: true },
  document: {
    name: (d) =>
      framedIn(d) !== null
        ? m.talk_v_page()
        : loneFence(d)
          ? m.talk_v_diagram()
          : m.talk_v_document(),
    icon: 'i-file',
    View: Paper,
    make: (d) =>
      loneFence(d) && framedIn(d) === null
        ? { label: m.talk_make(), say: m.talk_make_say() }
        : null,
  },
  images: { name: () => m.talk_v_images(), icon: 'i-photo', View: Pictures },
  entries: { name: () => m.talk_v_entries(), icon: 'i-list', View: Entries, live: true },
  view: {
    name: (d, structure) => structure.views.find((v) => v.id === d.view)?.name ?? m.talk_v_view(),
    icon: 'i-layers',
    View: Saved,
    live: true,
  },
};
export const shapeOf = <K extends Visual['kind']>(d: Of<K>): Shape<K> =>
  SHAPES[d.kind] as unknown as Shape<K>;

/** The page a drawing is, when it is one in a frame. */
export const framedIn = (d: Visual): string | null => {
  const lang = loneFence(d);
  return lang && pieceOf(lang)?.frame
    ? (picturesIn((d as Of<'document'>).body!)[0]?.text ?? null)
    : null;
};

/** What a drawing is called: its title, else what it is. */
export const visualName = (visual: Visual, structure: Structure) =>
  ('title' in visual && visual.title) || shapeOf(visual).name(visual, structure);

/** One thing Trame shows (spec 049): drawn by the console from its shape, never a page it wrote. */
export function VisualBlock({ visual }: Readonly<{ visual: Visual }>) {
  const { View } = shapeOf(visual);
  return (
    <div className={`vis vis-${visual.kind}`}>
      {visual.title ? <h3>{visual.title}</h3> : null}
      <View d={visual} />
    </div>
  );
}

function Words({ body }: Readonly<{ body: string }>) {
  const open = useOpenEntry();
  return (
    <Placing.Provider value={null}>
      <Markdown text={body} onEntry={open} />
    </Placing.Provider>
  );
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
                p.page ? (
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

/** The entries of the space, read as they are now and again after each change. */
function useEntries(): Entry[] | null {
  const { space, revision } = useConsole();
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
  return entries;
}
const Wait = () => <div className="vwait" aria-hidden="true" />;

function Saved({ d }: Readonly<{ d: Of<'view'> }>) {
  const { structure } = useConsole();
  const entries = useEntries();
  const view = structure.views.find((v) => v.id === d.view);
  if (!view) return <p className="muted">{m.talk_v_gone()}</p>;
  return entries ? <Pinned view={view} entries={entries} /> : <Wait />;
}
function Entries({ d }: Readonly<{ d: Of<'entries'> }>) {
  const { structure } = useConsole();
  const open = useOpenEntry();
  const entries = useEntries();
  if (!entries) return <Wait />;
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
