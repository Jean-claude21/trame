import type { ReactNode } from 'react';

/**
 * Markdown read as a page (spec 022): long texts and `.md` files. Built as React elements, never
 * as HTML, so a text cannot run anything: headings, paragraphs, lists with check boxes, quotes, code,
 * tables, rules; inside a line, code, bold, italics and links (http, https, mailto only).
 */
export function Markdown({ text }: Readonly<{ text: string }>) {
  return <div className="mdown">{blocks(text.replace(/\r\n?/g, '\n').split('\n'))}</div>;
}

const SAFE_LINK = /^(https?:\/\/|mailto:)/i;
const LIST = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const TICK = /^\[([ xX])\]\s+(.*)$/;
const ROW = /^\s*\|.*\|\s*$/;
const RULE = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;

/** The text inside a line: code first (left as it is), then links, bold and italics. */
export function inline(text: string, key = 'i'): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /(`[^`]+`)|\[([^\]]+)\]\(([^)\s]+)\)|(\*\*|__)(.+?)\4|(\*|_)([^*_]+?)\6/g;
  let last = 0;
  let n = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) out.push(text.slice(last, match.index));
    const k = `${key}-${n++}`;
    if (match[1]) out.push(<code key={k}>{match[1].slice(1, -1)}</code>);
    else if (match[2] !== undefined)
      out.push(
        SAFE_LINK.test(match[3]!) ? (
          <a key={k} href={match[3]} target="_blank" rel="noreferrer noopener">
            {inline(match[2], k)}
          </a>
        ) : (
          match[2]
        ),
      );
    else if (match[5] !== undefined) out.push(<strong key={k}>{inline(match[5], k)}</strong>);
    else if (match[7] !== undefined) out.push(<em key={k}>{inline(match[7], k)}</em>);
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

function blocks(lines: string[]): ReactNode[] {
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
      out.push(<Tag key={key}>{inline(heading[2]!.replace(/\s+#+\s*$/, ''), key)}</Tag>);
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
      out.push(<blockquote key={key}>{blocks(quoted)}</blockquote>);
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
                  <th key={j}>{inline(c, `${key}h${j}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => (
                <tr key={r}>
                  {head.map((_, j) => (
                    <td key={j}>{inline(row[j] ?? '', `${key}r${r}c${j}`)}</td>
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
      const items: ReactNode[] = [];
      while (i < lines.length && LIST.test(lines[i]!) && /^\s*\d/.test(lines[i]!) === ordered) {
        const body = LIST.exec(lines[i]!)![3]!;
        const tick = TICK.exec(body);
        items.push(
          <li key={i} className={tick ? 'tick' : undefined}>
            {tick ? (
              <>
                <input type="checkbox" checked={tick[1] !== ' '} readOnly disabled />{' '}
                {inline(tick[2]!, `${key}l${i}`)}
              </>
            ) : (
              inline(body, `${key}l${i}`)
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
          j ? [<br key={`br${j}`} />, ...inline(l, `${key}p${j}`)] : inline(l, `${key}p${j}`),
        )}
      </p>,
    );
  }
  return out;
}

/** Whether a file is read as Markdown: by its name or its type. */
export const isMarkdown = (name: string, mime: string) =>
  /\.(md|markdown)$/i.test(name) || mime === 'text/markdown';
