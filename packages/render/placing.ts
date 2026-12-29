/** Where a drawing stands in an answer: a fence that names it, put there by Trame when it is drawn. */
export const PLACE = 'drawing';
export const placed = (id: string) => `\n\n\`\`\`${PLACE}\n${id}\n\`\`\`\n\n`;

const EACH = new RegExp(`\\n*\`\`\`${PLACE}\\n([^\\n]*)\\n\`\`\`\\n*`, 'g');
/** The drawings an answer places, in order. */
export const placedIn = (text: string) => [...text.matchAll(EACH)].map((m) => m[1]!.trim());

/** Each drawing where it was last made: one redone further down has left its first place. */
export function placedOnce(text: string): string {
  const last = new Map(placedIn(text).map((id, i) => [id, i]));
  let i = 0;
  return text.replace(EACH, (all, id: string) => (last.get(id.trim()) === i++ ? all : '\n\n'));
}
/** The words alone, a drawing replaced by what `say` answers for it. */
export const unplaced = (text: string, say: (id: string) => string = () => '') =>
  text
    .replace(EACH, (_, id: string) => {
      const words = say(id.trim());
      return words ? `\n\n${words}\n\n` : '\n\n';
    })
    .trim();

/** What Trame's draw makes, by name: made, never written in the words. */
export const MADE = [
  'structure',
  'chart',
  'question',
  'document',
  'images',
  'entries',
  'view',
] as const;
const NAMED = new RegExp(`\\n*\`\`\`(?:${MADE.join('|')})[^\\S\\n]*\\n[\\s\\S]*?(?:\`\`\`|$)`, 'g');
/** The words while they come, without the notation of a drawing on its way to be made. */
export const unwritten = (text: string) => text.replace(NAMED, '\n\n').trim();

/** A drawing an answer writes out instead of making it: what it would hold, or only its name. */
export interface WrittenDrawing {
  block: string;
  id?: string;
  visual?: Record<string, unknown>;
}
const FENCED = /```([\w-]*)[^\S\n]*\n([\s\S]*?)\n?```/g;
/**
 * The drawings written in the words themselves. Trame alone puts the marks of what it drew, so any
 * found in what was thought stands for nothing.
 */
export function writtenDrawings(text: string): WrittenDrawing[] {
  return [...text.matchAll(FENCED)].flatMap(([block, lang, inside]): WrittenDrawing[] => {
    if (lang === PLACE) return [{ block, id: inside!.trim() }];
    let read: unknown;
    try {
      read = JSON.parse(inside!);
    } catch {
      return (MADE as readonly string[]).includes(lang!) ? [{ block }] : [];
    }
    if (typeof read !== 'object' || read === null) return [];
    const { visual, id } = read as Record<string, unknown>;
    const held = (typeof visual === 'object' && visual ? visual : read) as Record<string, unknown>;
    const kind = held.kind ?? lang;
    return (MADE as readonly string[]).includes(String(kind))
      ? [{ block, ...(typeof id === 'string' ? { id } : {}), visual: { ...held, kind } }]
      : [];
  });
}
