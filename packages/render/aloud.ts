import { mathWords } from './math.ts';
import { unplaced } from './placing.ts';
import { blocksOf, type Run } from './read.ts';

const NOTATION = /(?:[\w.]+\s*\(\s*)?\{\s*["'“”«]?\s*[\w-]+\s*["'“”»]?\s*:/;

/**
 * Spoken words without any notation meant for a machine: a voice may say aloud the call it should have
 * made. What it opened and never closed goes to the end: the rest of it is still coming.
 */
export function unsaid(text: string): string {
  let kept = text;
  for (let found = NOTATION.exec(kept); found; found = NOTATION.exec(kept)) {
    let at = kept.indexOf('{', found.index);
    for (let depth = 0; at < kept.length; at++) {
      if (kept[at] === '{') depth++;
      if (kept[at] === '}' && --depth === 0) break;
    }
    kept = `${kept.slice(0, found.index).trimEnd()} ${kept
      .slice(at + 1)
      .replace(/^\s*\)?;?/, '')
      .trimStart()}`.trim();
  }
  return kept;
}

const said = (runs: Run[]) =>
  runs
    .map((r) => (r.math ? mathWords(r.text) : r.text))
    .join('')
    // An address is for the eyes.
    .replace(/\bhttps?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** The words of a text on one line, without its marks: what a table cell has room for. */
export function plain(markdown: string): string {
  const words = blocksOf(markdown)
    .flatMap((b) => ('runs' in b ? [b.runs.map((r) => r.text).join('')] : []))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  return words || markdown.replace(/\s+/g, ' ').trim();
}

/** An answer as it is heard: its words, without tables, code, drawings, addresses nor marks. */
export function aloud(markdown: string): string {
  return blocksOf(unplaced(unsaid(markdown)))
    .flatMap((b) => ('runs' in b ? [said(b.runs)] : []))
    .filter((line) => /[\p{L}\p{N}]/u.test(line))
    .map((line) => (/[.!?…:;]$/.test(line) ? line : `${line}.`))
    .join('\n');
}

/** Heard words in pieces, cut between sentences, so that the first one is heard at once. */
export function aloudParts(markdown: string, most = 700): string[] {
  const parts: string[] = [];
  for (const sentence of aloud(markdown).match(/[^.!?…\n]+[.!?…]*[\n ]*/g) ?? [])
    for (const piece of sentence.match(new RegExp(`[\\s\\S]{1,${most}}`, 'g')) ?? []) {
      const last = parts.at(-1);
      if (last !== undefined && last.length + piece.length <= most)
        parts[parts.length - 1] = last + piece;
      else parts.push(piece);
    }
  return parts.map((p) => p.trim()).filter(Boolean);
}
