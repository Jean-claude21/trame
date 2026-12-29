import { math } from './math.ts';
import { mermaid } from './mermaid.ts';
import { page } from './page.ts';
import { blocksOf } from './read.ts';
import { hash, type Look, type Svg } from './svg.ts';

/**
 * One format an answer may hold beyond words. To add one: write its piece, list it here, and give it a
 * view in `apps/web/src/render/fences.tsx`. Everything else follows: what the AI is told, the check
 * before it is shown, files, and its words wherever it cannot be drawn.
 */
export interface Piece {
  /** The language its fence names. */
  lang: string;
  /** How the AI writes it, in one sentence. */
  tell: string;
  /** Drawn as a picture: throws, saying what is wrong, when it cannot be. */
  svg?(source: string, look: Look, room?: number): Promise<Svg>;
  /** Drawn as letters set on the page: throws the same way. */
  html?(source: string, wide: boolean): Promise<string>;
  /** Shown in a frame of its own, closed to everything. */
  frame?: boolean;
  /** Read without drawing it: throws the same way. */
  check?(source: string): Promise<void>;
  /** What stands for it where it cannot be drawn. */
  words(source: string): string;
}

export const PIECES: Record<string, Piece> = Object.fromEntries(
  [mermaid, math, page].map((p) => [p.lang, p]),
);
export const pieceOf = (lang: string): Piece | undefined =>
  Object.hasOwn(PIECES, lang) ? PIECES[lang] : undefined;

/** What the AI knows of the formats, whatever the model. */
export const TOLD = Object.values(PIECES)
  .map((p) => p.tell)
  .join(' Also ');

/** What is wrong in a piece, as its own reader says it; null when it can be drawn. */
export async function problemOf(lang: string, source: string): Promise<string | null> {
  const piece = pieceOf(lang);
  try {
    await piece?.svg?.(source, 'light');
    await piece?.html?.(source, true);
    await piece?.check?.(source);
    return null;
  } catch (error) {
    return (error instanceof Error ? error.message : String(error)).slice(0, 600) || 'unreadable';
  }
}
/** The pieces of a text that cannot be drawn, each with what is wrong. */
export async function problemsIn(
  text: string,
): Promise<{ lang: string; source: string; problem: string }[]> {
  const found = blocksOf(text).flatMap((b) =>
    b.kind === 'code' && !b.open && pieceOf(b.lang) ? [{ lang: b.lang, source: b.text }] : [],
  );
  const all = await Promise.all(
    found.map(async (f) => ({ ...f, problem: await problemOf(f.lang, f.source) })),
  );
  return all.flatMap((f) => (f.problem === null ? [] : [{ ...f, problem: f.problem }]));
}

export interface Written {
  /** The same words are the same picture: its name comes from them. */
  id: string;
  lang: string;
  text: string;
  /** As Markdown, alone. */
  body: string;
}
export const pictureId = (text: string) => `d-${hash(text)}`;
/** Whether a format is a drawing: one opens it large and takes it away, rather than reads it in a line. */
export const isDrawing = (lang: string): boolean => {
  const piece = pieceOf(lang);
  return Boolean(piece?.svg ?? piece?.frame);
};
/** The drawings an answer holds in its own words, once whole. */
export const picturesIn = (markdown: string): Written[] =>
  markdown.includes('```')
    ? blocksOf(markdown).flatMap((b) =>
        b.kind === 'code' && !b.open && isDrawing(b.lang)
          ? [
              {
                id: pictureId(b.text),
                lang: b.lang,
                text: b.text,
                body: `\`\`\`${b.lang}\n${b.text}\n\`\`\``,
              },
            ]
          : [],
      )
    : [];
