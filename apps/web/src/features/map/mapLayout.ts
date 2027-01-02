import type { MapLink } from '@trame/contracts';

/** A collection's box on the map. */
export const NODE_W = 196;
export const NODE_H = 88;
const GAP_X = 92;
const GAP_Y = 40;
const PAD_X = 24;
const PAD_TOP = 36;
const PAD_BOTTOM = 24;
const REGION_GAP = 44;
const ALONE_COLUMNS = 4;

export interface LayoutType {
  id: string;
  appId: string | null;
}

export interface Region {
  /** The app, or null for the collections on their own. */
  app: string | null;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Edge {
  from: string;
  to: string;
  /** The link fields it stands for (two fields between the same collections make one edge). */
  links: MapLink[];
  d: string;
  /** Where its label sits. */
  lx: number;
  ly: number;
}

export interface Layout {
  regions: Region[];
  nodes: Map<string, { x: number; y: number }>;
  edges: Edge[];
  width: number;
  height: number;
}

/**
 * Columns inside one app: a collection sits one column right of the furthest collection pointing
 * to it, so what points sits left of what is pointed to. Loops stop after one turn per collection.
 */
function columns(ids: string[], links: MapLink[]): Map<string, number> {
  const col = new Map(ids.map((id) => [id, 0]));
  const inside = links.filter((l) => l.from !== l.to && col.has(l.from) && col.has(l.to));
  for (let turn = 0; turn < ids.length; turn++) {
    let moved = false;
    for (const l of inside) {
      const next = col.get(l.from)! + 1;
      if (next > col.get(l.to)! && next < ids.length) {
        col.set(l.to, next);
        moved = true;
      }
    }
    if (!moved) break;
  }
  return col;
}

interface Block {
  app: string | null;
  w: number;
  h: number;
  /** Boxes inside the block, from its top-left corner. */
  at: [string, number, number][];
}

/** One app's block: columns follow the links, rows follow what points there. */
function appBlock(app: string, ids: string[], links: MapLink[]): Block {
  const col = columns(ids, links);
  const count = Math.max(...col.values()) + 1;
  const rows: string[][] = Array.from({ length: count }, () => []);
  for (const id of ids) rows[col.get(id)!]!.push(id);
  // In each column, follow the rows of what points here (one pass of barycentres).
  const rowOf = new Map<string, number>();
  const centre = (id: string) => {
    const from = links
      .filter((l) => l.to === id && rowOf.has(l.from))
      .map((l) => rowOf.get(l.from)!);
    return from.length ? from.reduce((s, v) => s + v, 0) / from.length : Infinity;
  };
  rows.forEach((list, c) => {
    if (c > 0) list.sort((a, b) => centre(a) - centre(b) || ids.indexOf(a) - ids.indexOf(b));
    list.forEach((id, r) => rowOf.set(id, r));
  });
  const tallest = Math.max(...rows.map((r) => r.length));
  const at: Block['at'] = [];
  rows.forEach((list, c) => {
    // A short column sits in the middle of the block's height.
    const offset = ((tallest - list.length) * (NODE_H + GAP_Y)) / 2;
    list.forEach((id, r) =>
      at.push([id, PAD_X + c * (NODE_W + GAP_X), PAD_TOP + offset + r * (NODE_H + GAP_Y)]),
    );
  });
  return {
    app,
    w: PAD_X * 2 + count * NODE_W + (count - 1) * GAP_X,
    h: PAD_TOP + tallest * NODE_H + (tallest - 1) * GAP_Y + PAD_BOTTOM,
    at,
  };
}

/**
 * The map's geometry: one block per app in their order, then the collections on their own, laid
 * in rows as wide as the screen's shape asks (`aspect` = width / height of the room it has).
 */
export function layoutMap(
  apps: { id: string }[],
  types: LayoutType[],
  links: MapLink[],
  aspect = 1.6,
): Layout {
  const blocks: Block[] = [];
  for (const app of apps) {
    const ids = types.filter((t) => t.appId === app.id).map((t) => t.id);
    if (ids.length) blocks.push(appBlock(app.id, ids, links));
  }
  const alone = types.filter((t) => !t.appId || !apps.some((a) => a.id === t.appId));
  if (alone.length) {
    const perRow = Math.min(ALONE_COLUMNS, alone.length);
    const lines = Math.ceil(alone.length / perRow);
    blocks.push({
      app: null,
      w: PAD_X * 2 + perRow * NODE_W + (perRow - 1) * GAP_X,
      h: PAD_TOP + lines * NODE_H + (lines - 1) * GAP_Y + PAD_BOTTOM,
      at: alone.map((t, i) => [
        t.id,
        PAD_X + (i % perRow) * (NODE_W + GAP_X),
        PAD_TOP + Math.floor(i / perRow) * (NODE_H + GAP_Y),
      ]),
    });
  }

  // Shelves: a row takes blocks until the next would pass the width the shape asks for.
  const area = blocks.reduce((s, b) => s + (b.w + REGION_GAP) * (b.h + REGION_GAP), 0);
  const room = Math.max(...blocks.map((b) => b.w), Math.sqrt(area * Math.max(aspect, 0.3)), 0);
  const nodes = new Map<string, { x: number; y: number }>();
  const regions: Region[] = [];
  let x = 0;
  let y = 0;
  let shelf = 0;
  let width = 0;
  for (const b of blocks) {
    if (x > 0 && x + b.w > room) {
      x = 0;
      y += shelf + REGION_GAP;
      shelf = 0;
    }
    regions.push({ app: b.app, x, y, w: b.w, h: b.h });
    for (const [id, nx, ny] of b.at) nodes.set(id, { x: x + nx, y: y + ny });
    width = Math.max(width, x + b.w);
    shelf = Math.max(shelf, b.h);
    x += b.w + REGION_GAP;
  }
  return { regions, nodes, edges: edgesOf(nodes, links), width, height: y + shelf };
}

/** One edge per pair of collections; ports spread along each side so lines do not pile up. */
function edgesOf(nodes: Layout['nodes'], links: MapLink[]): Edge[] {
  const pairs = new Map<string, MapLink[]>();
  for (const l of links) {
    if (l.from === l.to || !nodes.has(l.from) || !nodes.has(l.to)) continue;
    const k = `${l.from}>${l.to}`;
    pairs.set(k, [...(pairs.get(k) ?? []), l]);
  }
  const list = [...pairs.values()].map((ls) => ({ from: ls[0]!.from, to: ls[0]!.to, links: ls }));
  // The side each end uses: towards the other box; a same-column loop leaves and enters right.
  const outSide = (a: string, b: string) => (nodes.get(b)!.x < nodes.get(a)!.x ? 'l' : 'r');
  const inSide = (a: string, b: string) => (nodes.get(b)!.x > nodes.get(a)!.x ? 'l' : 'r');
  const ports = new Map<string, { id: string; other: string }[]>();
  list.forEach((e, i) => {
    const out = `${e.from}:${outSide(e.from, e.to)}`;
    const inn = `${e.to}:${inSide(e.from, e.to)}`;
    ports.set(out, [...(ports.get(out) ?? []), { id: `o${i}`, other: e.to }]);
    ports.set(inn, [...(ports.get(inn) ?? []), { id: `i${i}`, other: e.from }]);
  });
  const offset = new Map<string, number>();
  for (const [, at] of ports) {
    at.sort((a, b) => nodes.get(a.other)!.y - nodes.get(b.other)!.y);
    at.forEach((p, n) => offset.set(p.id, ((n + 1) * NODE_H) / (at.length + 1)));
  }
  return list.map((e, i) => {
    const a = nodes.get(e.from)!;
    const b = nodes.get(e.to)!;
    const y1 = a.y + offset.get(`o${i}`)!;
    const y2 = b.y + offset.get(`i${i}`)!;
    let x1: number;
    let x2: number;
    let c1: number;
    let c2: number;
    if (b.x > a.x) {
      x1 = a.x + NODE_W;
      x2 = b.x - 2;
      const dx = Math.max(40, (x2 - x1) * 0.45);
      c1 = x1 + dx;
      c2 = x2 - dx;
    } else if (b.x < a.x) {
      x1 = a.x;
      x2 = b.x + NODE_W + 2;
      const dx = Math.max(40, (x1 - x2) * 0.45);
      c1 = x1 - dx;
      c2 = x2 + dx;
    } else {
      // Same column: a loop out to the right and back in.
      x1 = a.x + NODE_W;
      x2 = b.x + NODE_W + 2;
      c1 = x1 + 56;
      c2 = x2 + 56;
    }
    const d = `M${x1} ${y1} C${c1} ${y1} ${c2} ${y2} ${x2} ${y2}`;
    // The middle of a cubic Bézier: (P0 + 3 P1 + 3 P2 + P3) / 8.
    const lx = (x1 + 3 * c1 + 3 * c2 + x2) / 8;
    const ly = (y1 + 3 * y1 + 3 * y2 + y2) / 8;
    return { ...e, d, lx, ly };
  });
}
