import { z } from 'zod';
import { VIEW_KINDS } from './layout.ts';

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

/** The kinds of field a question may hold: those one can answer on the spot. */
export const ASK_KINDS = ['text', 'date', 'number', 'money', 'choice', 'checkbox'] as const;
const DRAWN_KINDS = [...ASK_KINDS, 'file', 'link', 'person', 'rollup', 'formula'] as const;
/** In a change that waits: what it would add, change or take away. */
const mark = z.enum(['new', 'changed', 'gone']).optional().catch(undefined);

/** The most series one can still tell apart. */
const MAX_SERIES = 6;
const cell = z.union([z.string().max(2000), z.number(), z.boolean(), z.null()]);
/** Rows of a file: written by the AI, or read from a collection when the file is made. */
const sheet = z.object({
  name: z.string().trim().min(1).max(31),
  columns: z.array(z.string().trim().max(80)).max(40).default([]),
  rows: z.array(z.array(cell).max(40)).max(500).default([]),
  /** What it reads in Trame, in the words of `find`: the rows are then only its first ones. */
  from: z.record(z.string(), z.unknown()).optional(),
  /** How many rows the file holds, when more than those shown. */
  total: z.number().int().min(0).optional(),
  /** The collection holds more than one reading gives. */
  partial: z.boolean().optional(),
});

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
  /** Numbers to see: one series (`value`), several (`series` and `values`), or parts of a whole. */
  z.object({
    kind: z.literal('chart'),
    title,
    form: z.enum(['bars', 'line', 'share']).default('bars').catch('bars'),
    unit: z.string().trim().max(12).optional(),
    series: z.array(z.string().trim().min(1).max(40)).max(MAX_SERIES).optional(),
    /** Two series that are the same thing before and now: the change is said. */
    compare: z.boolean().optional(),
    points: z
      .array(
        z.object({
          label: z.string().trim().max(40),
          value: z.number().optional(),
          values: z.array(z.number().nullable()).max(MAX_SERIES).optional(),
        }),
      )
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
  /**
   * How something is filed (spec 054): collections, every field with its kind, what each points to.
   * Drawn from what Trame holds, from a change that waits, or from what the AI has in mind.
   */
  z.object({
    kind: z.literal('structure'),
    title,
    /** Read from Trame as it is, not something to make. */
    held: z.boolean().optional(),
    collections: z
      .array(
        z.object({
          name: word,
          note: line.optional(),
          mark,
          fields: z
            .array(
              z.object({
                label: word,
                kind: z.enum(DRAWN_KINDS).catch('text'),
                /** The options of a choice. */
                options: z.array(z.string().trim().max(60)).max(60).optional(),
                /** The collection a link points to, or a rollup reads, by its name. */
                to: z.string().trim().max(80).optional(),
                multiple: z.boolean().optional(),
                required: z.boolean().optional(),
                /** A unit, a currency, a formula, or the field a rollup reads. */
                detail: line.optional(),
                /** How a rollup reads the entries of `to`. */
                op: z.string().max(10).optional(),
                mark,
              }),
            )
            .max(80),
        }),
      )
      .min(1)
      .max(24),
    views: z
      .array(z.object({ name: word, kind: z.enum(VIEW_KINDS), mark }))
      .max(40)
      .optional(),
  }),
  /** Something Trame needs from the person: buttons for one choice, else fields to fill. */
  z.object({
    kind: z.literal('question'),
    title,
    fields: z
      .array(
        z.object({
          key: z.string().trim().min(1).max(60),
          label: word,
          kind: z.enum(ASK_KINDS).catch('text'),
          options: z.array(z.string().trim().min(1).max(80)).min(1).max(30).optional(),
          multiple: z.boolean().optional(),
          long: z.boolean().optional(),
          required: z.boolean().optional(),
        }),
      )
      .min(1)
      .max(8)
      // A choice without its options is a line to write.
      .transform((all) =>
        all.map((f) => (f.kind === 'choice' && !f.options ? { ...f, kind: 'text' as const } : f)),
      ),
  }),
  /** Words worth reading rather than hearing, in Markdown. */
  z.object({ kind: z.literal('text'), title, body: z.string().trim().min(1).max(6000) }),
  /** A file to be: words in Markdown, sheets of rows, or both. It is made when the person takes it. */
  z.object({
    kind: z.literal('document'),
    title: z.string().trim().min(1).max(120),
    body: z.string().trim().max(40_000).optional(),
    sheets: z.array(sheet).max(6).optional(),
  }),
  /** Pictures, each with where it comes from. */
  z.object({
    kind: z.literal('images'),
    title,
    images: z
      .array(
        z.object({
          /** A file of the space. */
          file: z.uuid().optional(),
          /** An address outside, sealed by Trame when it was drawn. */
          sealed: z.string().max(4000).optional(),
          source: z.string().trim().max(80).optional(),
          page: z
            .url({ protocol: /^https?$/ })
            .max(2000)
            .optional()
            .catch(undefined),
          caption: line.optional(),
        }),
      )
      .min(1)
      .max(12),
  }),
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

type Drawn = Extract<Visual, { kind: 'structure' }>;
/** The links between the collections drawn, each by the name of its field. */
export function structureLinks(d: Drawn): { from: string; to: string; label: string }[] {
  const byName = new Map(d.collections.map((c) => [c.name.toLowerCase(), c.name]));
  return d.collections.flatMap((c) =>
    c.fields.flatMap((f) => {
      const to = f.kind === 'link' && f.to ? byName.get(f.to.toLowerCase()) : undefined;
      return to ? [{ from: c.name, to, label: f.label }] : [];
    }),
  );
}

/** Two names of the same thing, but for an accent, a capital or a plural. */
const bare = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .replace(/[sx]$/, '');

/**
 * A structure one can judge: a link without its collection finds it by its own name, and what is
 * still missing is said, so that it is drawn again whole.
 */
export function wholeStructure(d: Drawn): { drawn: Drawn; missing: string[] } {
  const missing: string[] = [];
  const named = (name: string | undefined) =>
    name ? d.collections.find((c) => bare(c.name) === bare(name))?.name : undefined;
  const collections = d.collections.map((c) => ({
    ...c,
    fields: c.fields.map((f) => {
      if (f.kind === 'choice' && !f.options?.length)
        missing.push(`${c.name} › ${f.label}: its options`);
      if (f.kind !== 'link') return f;
      const to = named(f.to) ?? (f.to || named(f.label));
      if (!to) missing.push(`${c.name} › ${f.label}: to, the collection it points to`);
      return to ? { ...f, to } : f;
    }),
  }));
  return { drawn: { ...d, collections }, missing };
}

type Charted = Extract<Visual, { kind: 'chart' }>;
/** A drawn chart as rows of values, one per series, whatever the way it was written. */
export function chartRows(d: Charted): {
  series: string[];
  rows: { label: string; values: (number | null)[] }[];
} {
  const series = d.series ?? [];
  return {
    series,
    rows: d.points.map((p) => ({
      label: p.label,
      values: series.length
        ? series.map((_, i) => p.values?.[i] ?? null)
        : [p.value ?? p.values?.[0] ?? null],
    })),
  };
}
/** What a chart lacks to be read, or null: a number per point, a name per series. */
export function chartGap(d: Charted): string | null {
  const wide = Math.max(0, ...d.points.map((p) => p.values?.length ?? 0));
  if (!d.series?.length && wide > 1) return 'series: the name of each value';
  if (d.series?.length && d.points.some((p) => p.values?.length !== d.series!.length))
    return `values: ${d.series.length} per point, in the order of series (null when unknown)`;
  if (!d.series?.length && d.points.some((p) => p.value === undefined && !p.values?.length))
    return 'value: a number for every point';
  if (d.form !== 'share') return null;
  if (d.series?.length) return 'share shows one series: the parts of one whole';
  const values = chartRows(d).rows.map((r) => r.values[0]!);
  return values.some((v) => v < 0) || !values.some((v) => v > 0)
    ? 'share: positive parts of one whole'
    : null;
}

export type FileDocument = Extract<Visual, { kind: 'document' }>;
export const FILE_FORMATS = ['pdf', 'docx', 'xlsx', 'csv', 'md'] as const;
export type FileFormat = (typeof FILE_FORMATS)[number];

/** A drawing one may take as a file: what it holds, as a document. Null for the others. */
export function asDocument(d: Visual, name: string): FileDocument | null {
  const title = (d.title || name).slice(0, 120);
  const one = (columns: string[], rows: FileSheet['rows']): FileDocument => ({
    kind: 'document',
    title,
    sheets: [{ name: sheetName(title), columns, rows }],
  });
  switch (d.kind) {
    case 'document':
      return d;
    case 'text':
      return { kind: 'document', title, body: d.body };
    case 'table':
      return one(d.columns, d.rows);
    case 'chart': {
      const { series, rows } = chartRows(d);
      return one(
        ['', ...(series.length ? series : [d.unit ?? title])],
        rows.map((r) => [r.label, ...r.values]),
      );
    }
    default:
      return null;
  }
}
export type FileSheet = NonNullable<FileDocument['sheets']>[number];
/** A sheet's name as a spreadsheet takes it. */
export const sheetName = (name: string) =>
  name
    .replace(/[\\/?*[\]:']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31)
    .trim() || '1';

/** The formats that make sense for a document, the best first. */
export function fileFormats(d: FileDocument): FileFormat[] {
  const sheets = d.sheets?.length ?? 0;
  if (!d.body) return sheets === 1 ? ['xlsx', 'csv', 'pdf'] : ['xlsx', 'pdf'];
  return sheets ? ['pdf', 'docx', 'xlsx'] : ['pdf', 'docx', 'md'];
}
/** The decimals a column of numbers shows, so that they line up: none, else two at least. */
export function columnDecimals(rows: FileSheet['rows'], i: number): number {
  const most = Math.max(
    0,
    ...rows.map((r) => {
      const v = r[i];
      return typeof v === 'number' ? (/\.(\d+)$/.exec(String(v))?.[1]?.length ?? 0) : 0;
    }),
  );
  return most ? Math.min(6, Math.max(2, most)) : 0;
}
