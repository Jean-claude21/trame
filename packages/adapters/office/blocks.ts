import { lexer, type Token, type Tokens } from 'marked';

/** A stretch of words with one look. */
export interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  code?: boolean;
  link?: string;
}
/** A document as every format writes it: read once from the Markdown, then drawn by each. */
export type Block =
  | { kind: 'heading'; level: number; runs: Run[] }
  | { kind: 'words'; runs: Run[]; quote?: boolean }
  | { kind: 'item'; runs: Run[]; depth: number; mark: string; list: number }
  | { kind: 'code'; text: string }
  | { kind: 'table'; head: Run[][]; rows: Run[][][]; right: boolean[] }
  | { kind: 'rule' };

const unescaped = (text: string) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
const SAFE_LINK = /^(https?:\/\/|mailto:)/i;

function runsOf(tokens: Token[] | undefined, look: Omit<Run, 'text'> = {}): Run[] {
  return (tokens ?? []).flatMap((t): Run[] => {
    switch (t.type) {
      case 'strong':
        return runsOf(t.tokens, { ...look, bold: true });
      case 'em':
        return runsOf(t.tokens, { ...look, italic: true });
      case 'del':
        return runsOf(t.tokens, { ...look, strike: true });
      case 'codespan':
        return [{ ...look, code: true, text: unescaped((t as Tokens.Codespan).text) }];
      case 'br':
        return [{ ...look, text: '\n' }];
      case 'link': {
        const { href, tokens: inside } = t as Tokens.Link;
        return runsOf(inside, SAFE_LINK.test(href) ? { ...look, link: href } : look);
      }
      // A picture's address is never opened: its words stand for it.
      case 'image':
        return [{ ...look, text: (t as Tokens.Image).text }];
      default:
        return t.type === 'text' && 'tokens' in t && t.tokens
          ? runsOf(t.tokens, look)
          : [{ ...look, text: unescaped('text' in t ? String(t.text) : t.raw) }];
    }
  });
}

export function blocksOf(markdown: string): Block[] {
  let lists = 0;
  const read = (tokens: Token[], depth = 0, quote = false): Block[] =>
    tokens.flatMap((t): Block[] => {
      switch (t.type) {
        case 'space':
          return [];
        case 'heading':
          return [{ kind: 'heading', level: (t as Tokens.Heading).depth, runs: runsOf(t.tokens) }];
        case 'hr':
          return [{ kind: 'rule' }];
        case 'code':
          return [{ kind: 'code', text: (t as Tokens.Code).text }];
        case 'blockquote':
          return read((t as Tokens.Blockquote).tokens, depth, true);
        case 'list': {
          const list = t as Tokens.List;
          const n = ++lists;
          return list.items.flatMap((item, i): Block[] => {
            const own = item.tokens.filter((x) => x.type === 'text' || x.type === 'paragraph');
            const mark =
              item.checked !== undefined
                ? item.checked
                  ? '☑'
                  : '☐'
                : list.ordered
                  ? `${Number(list.start || 1) + i}.`
                  : '•';
            return [
              {
                kind: 'item',
                depth,
                mark,
                list: n,
                runs: own.flatMap((x, k) => [
                  ...(k ? [{ text: '\n' }] : []),
                  ...runsOf('tokens' in x && x.tokens ? x.tokens : [x]),
                ]),
              },
              ...read(
                item.tokens.filter((x) => !own.includes(x) && x.type !== 'checkbox'),
                depth + 1,
              ),
            ];
          });
        }
        case 'table': {
          const table = t as Tokens.Table;
          return [
            {
              kind: 'table',
              head: table.header.map((c) => runsOf(c.tokens)),
              rows: table.rows.map((r) => r.map((c) => runsOf(c.tokens))),
              right: table.align.map((a) => a === 'right'),
            },
          ];
        }
        default: {
          const runs = runsOf('tokens' in t && t.tokens ? t.tokens : [t]);
          return runs.some((r) => r.text.trim())
            ? [{ kind: 'words', runs, ...(quote ? { quote } : {}) }]
            : [];
        }
      }
    });
  return read(lexer(markdown));
}
