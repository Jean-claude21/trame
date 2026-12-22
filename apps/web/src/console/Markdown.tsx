import type { ReactNode } from 'react';

/**
 * Markdown read as a page (spec 022): long texts and `.md` files. Built as React elements, never
 * as HTML, so a text cannot run anything: headings, paragraphs, lists with check boxes, quotes, code,
 * tables, rules; inside a line, code, bold, italics and links (http, https, mailto only).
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
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  return <div className="mdown">{blocks(lines, { onTick, onEntry })}</div>;
}

interface Doing {
  onTick?: ((line: number) => void) | undefined;
  onEntry?: ((id: string) => void) | undefined;
}

const SAFE_LINK = /^(https?:\/\/|mailto:)/i;
const ENTRY_LINK = /^trame:([0-9a-f-]{36})$/i;
const LIST = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const TICK = /^\[([ xX])\]\s+(.*)$/;
const ROW = /^\s*\|.*\|\s*$/;
const RULE = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;

/** The text inside a line: code first (left as it is), then links, bold and italics. */
export function inline(
  text: string,
  key = 'i',
  onEntry?: ((id: string) => void) | undefined,
): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern =
    /(`[^`]+`)|\[([^\]]+)\]\(([^)\s]+)\)|(\*\*|__)(.+?)\4|(\*|(?<![\p{L}\p{N}])_)([^*_]+?)\6(?![\p{L}\p{N}])|~~(.+?)~~/gu;
  let last = 0;
  let n = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) out.push(text.slice(last, match.index));
    const k = `${key}-${n++}`;
    if (match[1]) out.push(<code key={k}>{match[1].slice(1, -1)}</code>);
    else if (match[2] !== undefined) {
      const entry = ENTRY_LINK.exec(match[3]!)?.[1];
      out.push(
        entry && onEntry ? (
          <button key={k} type="button" className="mdown-e" onClick={() => onEntry(entry)}>
            {inline(match[2], k)}
          </button>
        ) : SAFE_LINK.test(match[3]!) ? (
          <a key={k} href={match[3]} target="_blank" rel="noreferrer noopener">
            {inline(match[2], k)}
          </a>
        ) : (
          match[2]
        ),
      );
    } else if (match[5] !== undefined)
      out.push(<strong key={k}>{inline(match[5], k, onEntry)}</strong>);
    else if (match[7] !== undefined) out.push(<em key={k}>{inline(match[7], k, onEntry)}</em>);
    else if (match[8] !== undefined) out.push(<del key={k}>{inline(match[8], k, onEntry)}</del>);
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());

function blocks(lines: string[], { onTick, onEntry }: Doing): ReactNode[] {
  const said = (text: string, key: string) => inline(text, key, onEntry);
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const key = `b${i}`;
    if (!line.trim()) {
      i++;
      continue;
    }
    // A fenced block of code, kept exactly.
    if (/^\s*```/.test(line)) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i]!)) code.push(lines[i++]!);
      i++;
      out.push(
        <pre key={key}>
          <code>{code.join('\n')}</code>
        </pre>,
      );
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      const level = Math.min(heading[1]!.length + 2, 6);
      const Tag = `h${level}` as 'h3';
      out.push(<Tag key={key}>{said(heading[2]!.replace(/\s+#+\s*$/, ''), key)}</Tag>);
      i++;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      out.push(<hr key={key} />);
      i++;
      continue;
    }
    if (/^\s*>/.test(line)) {
      const quoted: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i]!))
        quoted.push(lines[i++]!.replace(/^\s*>\s?/, ''));
      out.push(<blockquote key={key}>{blocks(quoted, { onEntry })}</blockquote>);
      continue;
    }
    if (ROW.test(line) && i + 1 < lines.length && RULE.test(lines[i + 1]!)) {
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && ROW.test(lines[i]!)) rows.push(cells(lines[i++]!));
      out.push(
        <div className="mdown-table" key={key}>
          <table>
            <thead>
              <tr>
                {head.map((c, j) => (
                  <th key={j}>{said(c, `${key}h${j}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => (
                <tr key={r}>
                  {head.map((_, j) => (
                    <td key={j}>{said(row[j] ?? '', `${key}r${r}c${j}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (LIST.test(line)) {
      const ordered = /^\s*\d/.test(line);
      const levels = [LIST.exec(line)![1]!.replaceAll('\t', '    ').length];
      const items: ReactNode[] = [];
      while (i < lines.length && LIST.test(lines[i]!) && /^\s*\d/.test(lines[i]!) === ordered) {
        const body = LIST.exec(lines[i]!)![3]!;
        const tick = TICK.exec(body);
        const at = i;
        // Further in than the item above: one level down; back out, the level it lines up with.
        const indent = LIST.exec(lines[i]!)![1]!.replaceAll('\t', '    ').length;
        while (levels.length !== 1 && indent < levels.at(-1)!) levels.pop();
        if (indent > levels.at(-1)!) levels.push(indent);
        const depth = Math.min(4, levels.length - 1);
        items.push(
          <li
            key={i}
            className={
              [tick ? 'tick' : '', depth ? `in${depth}` : ''].join(' ').trim() || undefined
            }
          >
            {tick ? (
              <>
                <input
                  type="checkbox"
                  checked={tick[1] !== ' '}
                  aria-label={tick[2]}
                  readOnly={!onTick}
                  disabled={!onTick}
                  onChange={() => onTick?.(at)}
                />{' '}
                {said(tick[2]!, `${key}l${i}`)}
              </>
            ) : (
              said(body, `${key}l${i}`)
            )}
          </li>,
        );
        i++;
      }
      out.push(ordered ? <ol key={key}>{items}</ol> : <ul key={key}>{items}</ul>);
      continue;
    }
    // A paragraph: lines until a blank line or another block; a line break stays a break.
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i]!.trim() &&
      !/^\s*(```|#{1,6}\s|>)/.test(lines[i]!) &&
      !(para.length && LIST.test(lines[i]!))
    )
      para.push(lines[i++]!);
    out.push(
      <p key={key}>
        {para.flatMap((l, j) =>
          j ? [<br key={`br${j}`} />, ...said(l, `${key}p${j}`)] : said(l, `${key}p${j}`),
        )}
      </p>,
    );
  }
  return out;
}

/** Whether a file is read as Markdown: by its name or its type. */
export const isMarkdown = (name: string, mime: string) =>
  /\.(md|markdown)$/i.test(name) || mime === 'text/markdown';
