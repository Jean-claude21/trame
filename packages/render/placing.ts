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
