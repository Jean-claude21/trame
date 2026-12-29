/**
 * The map of a space (spec 031): which collections point to which, and the points worth a look,
 * read from the structure alone. Shared so the console draws and the connector tells the same thing.
 * It knows no use: every finding is a rule over kinds of fields, links, counts and routines.
 */

interface MapField {
  key: string;
  label: string;
  kind: string;
  target?: string | undefined;
  from?: { link: string; type?: string | undefined } | undefined;
  deadline?: boolean | undefined;
}

export interface MapInput {
  apps: { id: string; name: string }[];
  types: { id: string; name: string; appId: string | null; fields: MapField[] }[];
  /** Live entries per collection id. */
  counts: Record<string, number>;
  routines: {
    paused: boolean;
    when: { kind: string; type?: string | undefined; field?: string | undefined };
  }[];
  skills: number;
  /** What the entries themselves show (spec 070): totals that are false or silent. */
  gaps?: {
    loose: { type: string; links: string[]; count: number }[];
    mixed: { type: string; field: string }[];
  };
}

/** One link field: `from` points to `to` through the field `key`. */
export interface MapLink {
  from: string;
  to: string;
  key: string;
  label: string;
}

export type Finding =
  /** Entries that fill none of the links a total reads: it leaves them out. */
  | { code: 'loose'; types: [string]; links: string[]; count: number }
  /** A total of several currencies without a rate: it has no result. */
  | { code: 'mixed'; types: [string]; field: string }
  /** Collections without any entry yet. */
  | { code: 'empty'; types: string[] }
  /** A collection on its own whose links all reach one app: it may belong there. */
  | { code: 'belongs'; types: [string]; app: string }
  /** Entries point here from a collection with amounts or numbers, and nothing adds them up. */
  | { code: 'rollup'; types: [string, string]; link: string; of: string }
  /** A collection three or more collections point to: the crossroads of the space. */
  | { code: 'hub'; types: string[] }
  /** A deadline date no routine watches. */
  | { code: 'deadline'; types: [string]; field: string }
  /** No routine on and no skill: nothing happens unless someone acts. */
  | { code: 'idle'; types: [] };

/** Every link field of the space, in the order of the collections and their fields. */
export function mapLinks(input: Pick<MapInput, 'types'>): MapLink[] {
  const ids = new Set(input.types.map((t) => t.id));
  return input.types.flatMap((t) =>
    t.fields
      .filter((f) => f.kind === 'link' && f.target && ids.has(f.target))
      .map((f) => ({ from: t.id, to: f.target!, key: f.key, label: f.label })),
  );
}

const NUMERIC = new Set(['money', 'number']);

/** The points worth a look, most useful first. */
export function mapFindings(input: MapInput): Finding[] {
  const links = mapLinks(input);
  const byId = new Map(input.types.map((t) => [t.id, t]));
  const found: Finding[] = [
    ...(input.gaps?.loose ?? []).map((g): Finding => ({
      code: 'loose',
      types: [g.type],
      links: g.links,
      count: g.count,
    })),
    ...(input.gaps?.mixed ?? []).map((g): Finding => ({
      code: 'mixed',
      types: [g.type],
      field: g.field,
    })),
  ];

  // A collection on its own whose links, both ways, all reach the same app.
  for (const t of input.types.filter((x) => !x.appId)) {
    const others = links
      .filter((l) => l.from === t.id || l.to === t.id)
      .map((l) => byId.get(l.from === t.id ? l.to : l.from)!);
    const apps = new Set(others.map((o) => o.appId));
    if (others.length && apps.size === 1 && [...apps][0])
      found.push({ code: 'belongs', types: [t.id], app: [...apps][0]! });
  }

  // Amounts or numbers that point here, and no rollup reads them through that link.
  for (const l of links) {
    const source = byId.get(l.from)!;
    if (l.from === l.to) continue;
    const of = source.fields.find((f) => NUMERIC.has(f.kind));
    // One that computes with its own amounts is where they add up, not something to add up.
    if (!of || source.fields.some((f) => f.kind === 'rollup' || f.kind === 'formula')) continue;
    const read = input.types.some((t) =>
      t.fields.some((f) => f.kind === 'rollup' && f.from?.type === l.from && f.from.link === l.key),
    );
    if (!read) found.push({ code: 'rollup', types: [l.to, l.from], link: l.key, of: of.key });
  }

  // Deadline dates no active routine watches.
  for (const t of input.types)
    for (const f of t.fields.filter((x) => x.kind === 'date' && x.deadline)) {
      const watched = input.routines.some(
        (r) => !r.paused && r.when.type === t.id && r.when.field === f.key,
      );
      if (!watched) found.push({ code: 'deadline', types: [t.id], field: f.key });
    }

  // The crossroads: three collections or more point here.
  const incoming = new Map<string, Set<string>>();
  for (const l of links.filter((x) => x.from !== x.to))
    incoming.set(l.to, (incoming.get(l.to) ?? new Set()).add(l.from));
  const hubs = [...incoming].filter(([, from]) => from.size >= 3).map(([id]) => id);
  if (hubs.length) found.push({ code: 'hub', types: hubs });

  const empty = input.types.filter((t) => !(input.counts[t.id] ?? 0)).map((t) => t.id);
  if (empty.length) found.push({ code: 'empty', types: empty });

  if (!input.skills && !input.routines.some((r) => !r.paused))
    found.push({ code: 'idle', types: [] });
  return found;
}
