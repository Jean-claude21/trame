import { Marked, type Token, type Tokens } from 'marked';

/** A stretch of words with one look. */
export interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  code?: boolean;
  /** A formula, in LaTeX. */
  math?: boolean;
  link?: string;
  /** An entry of Trame these words open. */
  entry?: string;
}
interface Placed {
  /** Said by someone else. */
  quote?: boolean;
  /** How many lists it is inside of. */
  depth?: number;
}
/** What Markdown says, as every surface draws it: the screen, a PDF, a Word file. */
export type Block = Placed &
  (
    | { kind: 'heading'; level: number; runs: Run[] }
    | { kind: 'words'; runs: Run[] }
    | {
        kind: 'item';
        runs: Run[];
        depth: number;
        /** What stands before it: a bullet, its number, its box. */
        mark: string;
        list: number;
        ordered?: number;
        /** A box, and the line it is written on. */
        checked?: boolean;
        line: number;
      }
    /** Fenced words, kept exactly; `open` while its end has not come. */
    | { kind: 'code'; text: string; lang: string; open: boolean }
    | { kind: 'table'; head: Run[][]; rows: Run[][][]; right: boolean[] }
    | { kind: 'rule' }
  );

const reader = new Marked({
  tokenizer: {
    // A line set back is a line set back, and one above dashes is no title: people write that way.
    code: () => undefined,
    lheading: () => undefined,
  },
  extensions: [
    {
      name: 'formula',
      level: 'block',
      start: (src) => /(?:^|\n) {0,3}(?:\$\$|\\\[)/.exec(src)?.index,
      tokenizer(src) {
        const m = /^ {0,3}(?:\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\])[ \t]*(?:\n+|$)/.exec(src);
        return m ? { type: 'formula', raw: m[0], text: (m[1] ?? m[2])!.trim() } : undefined;
      },
    },
    {
      name: 'sign',
      level: 'inline',
      start: (src) => /\$|\\\(/.exec(src)?.index,
      tokenizer(src) {
        // An amount is not a formula: « 5 $ et 10 $ », « $5 and $10 » stay as they are.
        const m =
          /^\$\$([^$\n]+)\$\$/.exec(src) ??
          /^\$(?![\s\d.,]+(?:\s|$))(?!\s)((?:\\.|[^$\\\n])+?)(?<!\s)\$(?!\d)/.exec(src) ??
          /^\\\(([^\n]+?)\\\)/.exec(src);
        return m ? { type: 'sign', raw: m[0], text: m[1]!.trim() } : undefined;
      },
    },
  ],
});

const unescaped = (text: string) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
const SAFE_LINK = /^(https?:\/\/|mailto:)/i;
const ENTRY_LINK = /^trame:([0-9a-f-]{36})$/i;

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
      case 'sign':
        return [{ ...look, math: true, text: String(t.text) }];
      case 'br':
        return [{ ...look, text: '\n' }];
      case 'link': {
        const { href, tokens: inside } = t as Tokens.Link;
        const entry = ENTRY_LINK.exec(href)?.[1];
        return runsOf(
          inside,
          entry ? { ...look, entry } : SAFE_LINK.test(href) ? { ...look, link: href } : look,
        );
      }
      // A picture's address is never opened: its words stand for it.
      case 'image':
        return [{ ...look, text: (t as Tokens.Image).text }];
      default: {
        if (t.type === 'text' && 'tokens' in t && t.tokens) return runsOf(t.tokens, look);
        // Written as a web page would break a line; any other tag is only words.
        if (/^<br\s*\/?>$/i.test(t.raw.trim())) return [{ ...look, text: '\n' }];
        return [{ ...look, text: unescaped('text' in t ? String(t.text) : t.raw) }];
      }
    }
  });
}

const wordsIn = (runs: Run[]) => runs.map((r) => r.text).join('');
const NUMBER = /^[-+−]?[\d\s.,]+\s?(%|\p{Sc}|\p{L}{1,3})?$/u;
const lines = (raw: string) => raw.split('\n').length - 1;

/** Reads Markdown, once for everyone. Nothing in it can run: tags are words. */
export function blocksOf(markdown: string): Block[] {
  let lists = 0;
  const read = (tokens: Token[], first: number, at: Placed): Block[] => {
    let line = first;
    return tokens.flatMap((t): Block[] => {
      const here = line;
      line += lines(t.raw);
      switch (t.type) {
        case 'space':
        case 'def':
          return [];
        case 'heading':
          return [
            { kind: 'heading', level: (t as Tokens.Heading).depth, runs: runsOf(t.tokens), ...at },
          ];
        case 'hr':
          return [{ kind: 'rule', ...at }];
        case 'code': {
          const { text, lang } = t as Tokens.Code;
          return [
            {
              kind: 'code',
              text,
              lang: (/^[\w+#-]+/.exec(lang ?? '')?.[0] ?? '').toLowerCase(),
              open: !/\n\s*(`{3,}|~{3,})\s*$/.test(t.raw),
              ...at,
            },
          ];
        }
        case 'formula':
          return [{ kind: 'code', lang: 'math', text: String(t.text), open: false, ...at }];
        case 'blockquote':
          return read((t as Tokens.Blockquote).tokens, here, { ...at, quote: true });
        case 'list': {
          const list = t as Tokens.List;
          const n = ++lists;
          const depth = at.depth ?? 0;
          let next = here;
          return list.items.flatMap((item, i): Block[] => {
            const row = next;
            next += lines(item.raw);
            const own = item.tokens.filter((x) => x.type === 'text' || x.type === 'paragraph');
            const ordered = list.ordered ? Number(list.start || 1) + i : undefined;
            const box = item.checked;
            let inside = row;
            // A bullet with nothing after it says nothing.
            if (box === undefined && !item.text.trim()) return [];
            return [
              {
                kind: 'item',
                ...at,
                depth,
                list: n,
                line: row,
                mark: box !== undefined ? (box ? '☑' : '☐') : ordered ? `${ordered}.` : '•',
                ...(ordered ? { ordered } : {}),
                ...(box === undefined ? {} : { checked: box }),
                runs: own.flatMap((x, k) => [
                  ...(k ? [{ text: '\n' }] : []),
                  ...runsOf('tokens' in x && x.tokens ? x.tokens : [x]),
                ]),
              },
              ...item.tokens.flatMap((x) => {
                const from = inside;
                inside += lines(x.raw);
                return own.includes(x) || x.type === 'checkbox'
                  ? []
                  : read([x], from, { ...at, depth: depth + 1 });
              }),
            ];
          });
        }
        case 'table': {
          const table = t as Tokens.Table;
          const rows = table.rows.map((r) => r.map((c) => runsOf(c.tokens)));
          return [
            {
              kind: 'table',
              head: table.header.map((c) => runsOf(c.tokens)),
              rows,
              // Numbers line up on the right, said or not.
              right: table.align.map(
                (a, i) =>
                  a === 'right' ||
                  (a === null &&
                    rows.some((r) => /\d/.test(wordsIn(r[i] ?? []))) &&
                    rows.every((r) => {
                      const words = wordsIn(r[i] ?? []).trim();
                      return !words || NUMBER.test(words);
                    })),
              ),
              ...at,
            },
          ];
        }
        default: {
          const runs = runsOf('tokens' in t && t.tokens ? t.tokens : [t]);
          return wordsIn(runs).trim() ? [{ kind: 'words', runs, ...at }] : [];
        }
      }
    });
  };
  return read(reader.lexer(markdown), 0, {});
}
