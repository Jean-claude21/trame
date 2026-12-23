import { z } from 'zod';

/**
 * What Trame shows while it talks (spec 049, 051): a small set of shapes the console draws itself, in
 * its own style. The model fills one; it never writes a page. Live data (`view`, `entries`) is named,
 * not copied, so what is shown is what Trame holds.
 */
const word = z.string().trim().min(1).max(80);
const line = z.string().trim().max(240);
const id = z.string().trim().min(1).max(40);
const title = z.string().trim().max(120).optional();
export const VISUAL_TONES = ['blue', 'green', 'orange', 'red', 'violet', 'gray'] as const;
const tone = z.enum(VISUAL_TONES).optional().catch(undefined);

export const Visual = z.discriminatedUnion('kind', [
  /** Boxes and named arrows: how things are linked, or what follows what. */
  z.object({
    kind: z.literal('diagram'),
    title,
    direction: z.enum(['down', 'right']).default('down').catch('down'),
    nodes: z
      .array(z.object({ id, label: word, detail: line.optional(), tone }))
      .min(1)
      .max(24),
    links: z
      .array(z.object({ from: id, to: id, label: z.string().trim().max(40).optional() }))
      .max(40)
      .default([]),
  }),
  /** An order to follow, or how far something is. */
  z.object({
    kind: z.literal('steps'),
    title,
    steps: z
      .array(
        z.object({
          label: word,
          detail: line.optional(),
          state: z.enum(['done', 'now', 'next']).optional().catch(undefined),
        }),
      )
      .min(1)
      .max(16),
  }),
  z.object({
    kind: z.literal('chart'),
    title,
    form: z.enum(['bars', 'line']).default('bars').catch('bars'),
    unit: z.string().trim().max(12).optional(),
    points: z
      .array(z.object({ label: z.string().trim().max(40), value: z.number() }))
      .min(1)
      .max(40),
  }),
  z.object({
    kind: z.literal('table'),
    title,
    columns: z.array(z.string().trim().max(60)).min(1).max(8),
    rows: z.array(z.array(z.string().max(240)).max(8)).max(40),
  }),
  /** Choices side by side, for a decision. */
  z.object({
    kind: z.literal('options'),
    title,
    options: z
      .array(
        z.object({
          label: word,
          good: z.array(line).max(6).default([]),
          bad: z.array(line).max(6).default([]),
          chosen: z.boolean().optional(),
        }),
      )
      .min(2)
      .max(4),
  }),
  z.object({
    kind: z.literal('figures'),
    title,
    figures: z
      .array(z.object({ label: word, value: z.string().trim().max(40), detail: line.optional() }))
      .min(1)
      .max(6),
  }),
  /** Words worth reading rather than hearing, in Markdown. */
  z.object({ kind: z.literal('text'), title, body: z.string().trim().min(1).max(6000) }),
  /** Entries of Trame, by id: they open, and are read as they are now. */
  z.object({ kind: z.literal('entries'), title, entries: z.array(z.uuid()).min(1).max(30) }),
  /** A view the person already has, by id. */
  z.object({ kind: z.literal('view'), title, view: z.uuid() }),
]);
export type Visual = z.infer<typeof Visual>;

/** A diagram without links to boxes that do not exist, and with each box once. */
export function tidyDiagram<T extends Extract<Visual, { kind: 'diagram' }>>(d: T): T {
  const nodes = [...new Map(d.nodes.map((n) => [n.id, n])).values()];
  const known = new Set(nodes.map((n) => n.id));
  return { ...d, nodes, links: d.links.filter((l) => known.has(l.from) && known.has(l.to)) };
}

export interface PlacedNode {
  id: string;
  /** Its rank along the direction, and its place in that rank. */
  rank: number;
  place: number;
}

/**
 * Where the boxes go: each after everything that leads to it, a way back never pushing one further,
 * then each rank ordered under what it comes from so that arrows cross less.
 */
export function placeDiagram(
  nodes: { id: string }[],
  links: { from: string; to: string }[],
): PlacedNode[] {
  const next = new Map(nodes.map((n) => [n.id, links.filter((l) => l.from === n.id)]));
  const back = new Set<{ from: string; to: string }>();
  const state = new Map<string, 'open' | 'done'>();
  const order: string[] = [];
  const visit = (id: string) => {
    state.set(id, 'open');
    for (const l of next.get(id) ?? []) {
      if (state.get(l.to) === 'open') back.add(l);
      else if (!state.has(l.to)) visit(l.to);
    }
    state.set(id, 'done');
    order.unshift(id);
  };
  const entered = new Set(links.filter((l) => l.from !== l.to).map((l) => l.to));
  for (const n of [...nodes].sort((a, b) => +entered.has(a.id) - +entered.has(b.id)))
    if (!state.has(n.id)) visit(n.id);
  const rank = new Map(nodes.map((n) => [n.id, 0]));
  const forward = links.filter((l) => !back.has(l) && l.from !== l.to);
  for (const id of order)
    for (const l of forward.filter((x) => x.from === id))
      rank.set(l.to, Math.max(rank.get(l.to)!, rank.get(id)! + 1));
  const ranks: string[][] = [];
  for (const n of nodes) (ranks[rank.get(n.id)!] ??= []).push(n.id);
  const place = new Map<string, number>();
  for (const row of ranks) {
    const pull = (id: string) => {
      const from = forward.filter((l) => l.to === id).map((l) => place.get(l.from) ?? 0);
      return from.length ? from.reduce((a, b) => a + b, 0) / from.length : Number.NaN;
    };
    const pulls = new Map(row.map((id, i) => [id, Number.isNaN(pull(id)) ? i : pull(id)]));
    row.sort((a, b) => pulls.get(a)! - pulls.get(b)!);
    row.forEach((id, i) => place.set(id, i - (row.length - 1) / 2));
  }
  return nodes.map((n) => ({ id: n.id, rank: rank.get(n.id)!, place: place.get(n.id)! }));
}
