import { pieceOf, placed } from '@trame/render';
import type { Shown, Item, TalkEvent } from './domain.ts';
import { latest } from './turn.ts';

/** A block of Markdown asked as a drawing of its own is a document that holds it. */
export function blockMeant(d: Record<string, unknown>): Record<string, unknown> {
  const lang = String(d.kind);
  if (!pieceOf(lang)) return d;
  const source = Object.entries(d).find(
    ([key, v]) => key !== 'kind' && key !== 'title' && typeof v === 'string' && v.trim(),
  )?.[1] as string | undefined;
  const body = source?.includes('```') ? source : `\`\`\`${lang}\n${source ?? ''}\n\`\`\``;
  return source ? { kind: 'document', title: d.title, body } : d;
}

/** Drawings of what was shown, the last first, once each. */
export const drawnIn = (shown: Shown[], now = false) =>
  latest(shown)
    .flatMap((s) => (s.kind === 'visual' ? [{ id: s.id, visual: s.visual, now }] : []))
    .reverse();

/**
 * What the voice passes on, in the shape of the chat: their own words last, not what the voice said while
 * it was already on it, which reads as work done.
 */
export function passedOn(
  heard: { who: 'person' | 'trame'; text: string }[],
  work: unknown,
  seen: string,
) {
  const at = heard.findLastIndex((m) => m.who === 'person');
  const note = `[Said on a call; your voice understood: ${String(work ?? '').slice(0, 8000)}\nAnswer as in the chat, whole: they see only what you write and draw here, nothing was shown yet.]${seen}`;
  return [
    ...heard.slice(0, Math.max(at, 0)),
    { who: 'person' as const, text: at < 0 ? note : `${heard[at]!.text}\n${note}` },
  ].map((m): Item => ({ kind: 'said', ...m }));
}

/** An answer as it is written: its words, with each drawing standing where it was made. */
export function written(tell: (event: TalkEvent) => void = () => undefined) {
  const shown: Shown[] = [];
  const said: string[] = [''];
  const listen = (event: TalkEvent) => {
    if (event.type === 'shown') shown.push(event.shown);
    if (event.type === 'text') said[said.length - 1] += event.delta;
    if (event.type === 'step') said.push('');
    if (event.type === 'mended')
      said.forEach((s, i) => (said[i] = s.replace(event.from, () => event.to)));
    tell(event);
    if (event.type === 'shown' && event.shown.kind === 'visual')
      listen({ type: 'text', delta: placed(event.shown.id) });
  };
  const text = () =>
    said
      .map((s) => s.trim())
      .filter(Boolean)
      .join('\n\n')
      .replace(/\n{3,}/g, '\n\n');
  return { listen, shown, text };
}
