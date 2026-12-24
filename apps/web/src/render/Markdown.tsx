import { Fragment, useMemo, type ReactNode } from 'react';
import { blocksOf, type Block, type Run } from '@trame/render';
import { fence, Sign } from './fences.tsx';

/**
 * Markdown read as a page (spec 022, 056): long texts, `.md` files, what Trame answers. Drawn as React
 * elements from the blocks every surface shares, never as HTML, so a text cannot run anything.
 */
export function Markdown({
  text,
  onTick,
  onEntry,
}: Readonly<{
  text: string;
  /** Ticks the box on a line (counted from 0); without it, boxes only show. */
  onTick?: ((line: number) => void) | undefined;
  /** Opens an entry the text links to (spec 036). */
  onEntry?: ((id: string) => void) | undefined;
}>) {
  const all = useMemo(() => blocksOf(text), [text]);
  return <div className="mdown">{draw(all, { onTick, onEntry })}</div>;
}

interface Doing {
  onTick?: ((line: number) => void) | undefined;
  onEntry?: ((id: string) => void) | undefined;
}

const words = (text: string) =>
  text.split('\n').map((part, i) => (
    <Fragment key={i}>
      {i ? <br /> : null}
      {part}
    </Fragment>
  ));
function look(r: Run): ReactNode {
  let out: ReactNode = r.math ? (
    <Sign text={r.text} />
  ) : r.code ? (
    <code>{r.text}</code>
  ) : (
    words(r.text)
  );
  if (r.strike) out = <del>{out}</del>;
  if (r.italic) out = <em>{out}</em>;
  return r.bold ? <strong>{out}</strong> : out;
}
/** Words with their looks; those of one link stay one link. */
function said(runs: Run[], { onEntry }: Doing): ReactNode[] {
  const groups: Run[][] = [];
  for (const r of runs) {
    const last = groups.at(-1);
    if (last && (r.link || r.entry) && last[0]!.link === r.link && last[0]!.entry === r.entry)
      last.push(r);
    else groups.push([r]);
  }
  return groups.map((g, i) => {
    const { link, entry } = g[0]!;
    const inside = g.map((r, j) => <Fragment key={j}>{look(r)}</Fragment>);
    if (entry && onEntry)
      return (
        <button key={i} type="button" className="mdown-e" onClick={() => onEntry(entry)}>
          {inside}
        </button>
      );
    return link ? (
      <a key={i} href={link} target="_blank" rel="noreferrer noopener">
        {inside}
      </a>
    ) : (
      <Fragment key={i}>{inside}</Fragment>
    );
  });
}

type Item = Extract<Block, { kind: 'item' }>;
const inList = (b: Block, depth: number) => b.kind === 'item' || (b.depth ?? 0) > depth;

function draw(all: Block[], doing: Doing, depth = 0): ReactNode[] {
  const out: ReactNode[] = [];
  for (let i = 0; i < all.length;) {
    const start = i;
    const b = all[i]!;
    if (b.quote) {
      while (i < all.length && all[i]!.quote) i++;
      const inside = all.slice(start, i).map((x) => ({ ...x, quote: false }));
      out.push(<blockquote key={start}>{draw(inside, doing, depth)}</blockquote>);
    } else if (b.kind === 'item') {
      // One list: its items, and all that stands inside of them.
      const mine = (x: Block) => (x.kind === 'item' && x.depth === b.depth ? x.list === b.list : true); // prettier-ignore
      while (i < all.length && !all[i]!.quote && inList(all[i]!, b.depth) && mine(all[i]!)) i++;
      out.push(<List key={start} all={all.slice(start, i)} doing={doing} />);
    } else {
      out.push(<Fragment key={start}>{one(b, doing)}</Fragment>);
      i++;
    }
  }
  return out;
}

function List({ all, doing }: Readonly<{ all: Block[]; doing: Doing }>) {
  const first = all[0] as Item;
  const items: { item: Item; inside: Block[] }[] = [];
  for (const b of all)
    if (b.kind === 'item' && b.depth === first.depth) items.push({ item: b, inside: [] });
    else items.at(-1)!.inside.push(b);
  const { onTick } = doing;
  const rows = items.map(({ item, inside }) => (
    <li key={item.line} className={item.checked === undefined ? undefined : 'tick'}>
      {item.checked === undefined ? null : (
        <>
          <input
            type="checkbox"
            checked={item.checked}
            aria-label={item.runs.map((r) => r.text).join('')}
            readOnly={!onTick}
            disabled={!onTick}
            onChange={() => onTick?.(item.line)}
          />{' '}
        </>
      )}
      {said(item.runs, doing)}
      {inside.length ? draw(inside, doing, first.depth + 1) : null}
    </li>
  ));
  return first.ordered === undefined ? (
    <ul>{rows}</ul>
  ) : (
    <ol start={first.ordered === 1 ? undefined : first.ordered}>{rows}</ol>
  );
}

function one(b: Exclude<Block, Item>, doing: Doing): ReactNode {
  switch (b.kind) {
    case 'heading': {
      const Tag = `h${Math.min(b.level + 2, 6)}` as 'h3';
      return <Tag>{said(b.runs, doing)}</Tag>;
    }
    case 'words':
      return <p>{said(b.runs, doing)}</p>;
    case 'rule':
      return <hr />;
    case 'code':
      return fence(b);
    case 'table':
      return (
        <div className="mdown-table" tabIndex={0}>
          <table>
            <thead>
              <tr>
                {b.head.map((c, i) => (
                  <th key={i} className={b.right[i] ? 'r' : undefined}>
                    {said(c, doing)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((row, r) => (
                <tr key={r}>
                  {b.head.map((_, i) => (
                    <td key={i} className={b.right[i] ? 'r num' : undefined}>
                      {said(row[i] ?? [], doing)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

/** Whether a file is read as Markdown: by its name or its type. */
export const isMarkdown = (name: string, mime: string) =>
  /\.(md|markdown)$/i.test(name) || mime === 'text/markdown';
