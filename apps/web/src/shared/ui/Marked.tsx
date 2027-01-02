import type { ReactNode } from 'react';
import { unaccented, words } from '@/shared/words/fold.ts';

/** The text with the first place of each word marked (mockup `.po em`), accents ignored. */
export function Marked({ text, query }: Readonly<{ text: string; query: string }>) {
  const marks: [number, number][] = [];
  if (query.trim()) {
    // Folded text, with the index in the original text of each folded character.
    let folded = '';
    const at: number[] = [];
    for (let i = 0; i < text.length; i++) {
      const f = unaccented(text[i]!);
      folded += f;
      for (let k = 0; k < f.length; k++) at.push(i);
    }
    for (const word of words(query)) {
      const found = folded.indexOf(word);
      if (found < 0) continue;
      const start = at[found]!;
      const end = at[found + word.length - 1]! + 1;
      if (!marks.some(([s, e]) => start < e && end > s)) marks.push([start, end]);
    }
    marks.sort((a, b) => a[0] - b[0]);
  }
  const parts: ReactNode[] = [];
  let from = 0;
  for (const [start, end] of marks) {
    parts.push(text.slice(from, start), <em key={start}>{text.slice(start, end)}</em>);
    from = end;
  }
  parts.push(text.slice(from));
  return <>{parts}</>;
}
