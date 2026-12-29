export type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** Rows taken from one answer, and entries written in one go. */
export const MAX_ROWS = 100;

/** Text that holds JSON, as some services answer inside their answer. */
function opened(value: unknown): unknown {
  if (typeof value !== 'string' || !/^\s*[[{]/.test(value)) return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

/** The data in an answer: JSON alone, or with a few words before or after it; null when there is none. */
export function dataIn(answer: string): unknown {
  const whole = opened(answer);
  if (whole && typeof whole === 'object') return whole;
  const starts = [answer.indexOf('{'), answer.indexOf('[')];
  const pairs = (['{}', '[]'] as const).map((pair, i) => ({ from: starts[i]!, close: pair[1]! }));
  for (const { from, close } of pairs.filter((p) => p.from >= 0).sort((x, y) => x.from - y.from)) {
    const to = answer.lastIndexOf(close);
    const part = to > from ? opened(answer.slice(from, to + 1)) : null;
    if (part && typeof part === 'object') return part;
  }
  return null;
}

/** What is at `path` (`body.data.0.name`); the thing itself for an empty path. */
export function at(value: unknown, path: string): unknown {
  let here = opened(value);
  for (const step of path ? path.split('.') : []) {
    if (Array.isArray(here)) here = here[Number(step)];
    else if (isRow(here)) here = here[step];
    else return undefined;
    here = opened(here);
  }
  return here;
}

/** Every list of rows an answer holds, the longest first. */
export function listsIn(data: unknown): { path: string; count: number }[] {
  const found: { path: string; count: number }[] = [];
  const look = (value: unknown, path: string, depth: number) => {
    const here = opened(value);
    if (Array.isArray(here)) {
      if (here.length && here.every(isRow)) found.push({ path, count: here.length });
    } else if (isRow(here) && depth < 6)
      for (const [key, v] of Object.entries(here))
        look(v, path ? `${path}.${key}` : key, depth + 1);
  };
  look(data, '', 0);
  return found.sort((a, b) => b.count - a.count);
}

/** The rows of an answer: at the place said, else the longest list, else the answer as one row. */
export function rowsOf(data: unknown, list?: string): Row[] {
  const place = list ?? listsIn(data)[0]?.path;
  const here = at(data, place ?? '');
  if (Array.isArray(here)) return here.filter(isRow);
  return isRow(here) ? [here] : [];
}

/** A part of a row in plain words: a list joined, a thing by its name. */
export function plain(value: unknown): string {
  if (value == null) return '';
  if (Array.isArray(value)) return value.map(plain).filter(Boolean).join(', ');
  if (isRow(value))
    return plain(
      value.name ??
        value.title ??
        value.text ??
        value.label ??
        value.url ??
        value.amount ??
        value.value,
    );
  return String(value).trim();
}

export interface Part {
  path: string;
  sample: string;
}
/** The parts of these rows a field may take, with an example of each. */
export function partsOf(rows: Row[]): Part[] {
  const parts = new Map<string, string>();
  const look = (row: Row, before: string, depth: number) => {
    for (const [key, value] of Object.entries(row)) {
      // A dot in a name could not be told from a step.
      if (key.includes('.')) continue;
      const path = before + key;
      if (isRow(value) && depth < 3) look(value, `${path}.`, depth + 1);
      else if (!parts.get(path)) parts.set(path, plain(value).slice(0, 160));
    }
  };
  for (const row of rows.slice(0, 20)) look(row, '', 0);
  return [...parts].map(([path, sample]) => ({ path, sample })).slice(0, 80);
}

const ADDRESS = /^https?:\/\/\S+$/i;
const last = (path: string) => path.split('.').at(-1)!.toLowerCase();

/** What names a row for good: its id, else its address; undefined when nothing does. */
export function uniqueIn(rows: Row[]): string | undefined {
  const parts = partsOf(rows).map((p) => p.path);
  const single = (path: string) => {
    const all = rows.map((r) => plain(at(r, path)));
    return all.every(Boolean) && new Set(all).size === all.length;
  };
  const ids = parts.filter((p) => /^(id|guid|uuid|key|uid)$/.test(last(p)));
  const near = parts.filter((p) => /(_id|id)$/.test(last(p)));
  const links = parts.filter((p) => ADDRESS.test(plain(at(rows[0] ?? {}, p))));
  const shallow = (a: string, b: string) => a.split('.').length - b.split('.').length;
  return [...ids.sort(shallow), ...near.sort(shallow), ...links.sort(shallow)].find(single);
}

const TRACKING = /^(utm_.*|ref|refid|trk|trackingid|fbclid|gclid|mc_.*|igshid|si)$/i;
/** An address without what only follows the visitor, to know it again; null when it is none. */
export function sameAddress(value: string): string | null {
  if (!ADDRESS.test(value)) return null;
  try {
    const url = new URL(value);
    const query = [...url.searchParams].filter(([k]) => !TRACKING.test(k)).sort();
    const path = url.pathname.replace(/\/+$/, '');
    return `${url.hostname.replace(/^www\./, '')}${path}${query.length ? `?${new URLSearchParams(query).toString()}` : ''}`;
  } catch {
    return null;
  }
}

/** What a row is known by from one time to the next: what it says, or what it holds. */
export function keyOf(
  row: Row,
  unique: string | undefined,
  digest: (text: string) => string,
): string {
  const said = unique ? plain(at(row, unique)) : '';
  if (said && said.length <= 400) return sameAddress(said) ?? said;
  return digest(said || JSON.stringify(row));
}

// ---------------------------------------------------------------- one part, as its field takes it

const COINS: Record<string, string> = { '€': 'EUR', $: 'USD', '£': 'GBP', '¥': 'JPY', '₹': 'INR' };
/** A number as people and services write it: `1 234,50 €`, `1,234.50`, `89`. */
export function numberIn(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const text = /-?\d[\d\s.,\u00a0\u202f']*/
    .exec(plain(value))?.[0]
    .replace(/[\s\u00a0\u202f']/g, '');
  if (!text) return null;
  const comma = text.lastIndexOf(',');
  const dot = text.lastIndexOf('.');
  // The last mark is the decimal one, unless it only groups thousands.
  const mark = comma > dot ? ',' : '.';
  const groups = mark === ',' && dot < 0 && /^-?\d{1,3}(,\d{3})+$/.test(text);
  const manyDots = mark === '.' && comma < 0 && (text.match(/\./g)?.length ?? 0) > 1;
  const clean =
    groups || manyDots
      ? text.replace(/[.,]/g, '')
      : text.replace(new RegExp(`\\${mark === ',' ? '.' : ','}`, 'g'), '').replace(',', '.');
  const n = Number(clean.replace(/\.$/, ''));
  return Number.isFinite(n) ? n : null;
}
const coinIn = (value: unknown): string | undefined => {
  const text = isRow(value) ? plain(value.currency) : plain(value);
  const sign = /[€$£¥₹]/.exec(text)?.[0];
  return sign ? COINS[sign] : /\b[A-Z]{3}\b/.exec(text)?.[0];
};

const two = (n: number) => String(n).padStart(2, '0');
/** A day, and its hour in the person's zone when the field keeps one. */
function dateIn(value: unknown, time: boolean, clock: (at: Date) => string): string | undefined {
  const text = plain(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  // An hour said without its zone is already the one to show.
  const bare = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(:\d{2}(\.\d+)?)?$/.exec(text);
  if (bare) return time ? `${bare[1]}T${bare[2]}` : bare[1];
  const european = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(text);
  if (european) {
    const [, a, b, year] = european.map(Number) as [number, number, number, number];
    // Only when one of them cannot be the month is the order known.
    if (a <= 12 && b <= 12 && a !== b) return undefined;
    const [day, month] = b > 12 ? [b, a] : [a, b];
    return `${year}-${two(month)}-${two(day)}`;
  }
  const stamp = /^\d{10}(\d{3})?$/.exec(text)
    ? Number(text) * (text.length === 10 ? 1000 : 1)
    : NaN;
  const when = new Date(Number.isNaN(stamp) ? text : stamp);
  if (Number.isNaN(when.getTime()) || !/\d{4}|^\d{10}/.test(text)) return undefined;
  const local = clock(when);
  return time ? local : local.slice(0, 10);
}

const folded = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
const tagless = (s: string) =>
  /<[a-z][^>]*>/i.test(s)
    ? s
        .replace(/<(br|\/p|\/li|\/h\d|\/div)[^>]*>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#0?39;|&apos;/g, "'")
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    : s;

export interface Into {
  kind: string;
  long?: boolean;
  time?: boolean;
  multiple?: boolean;
  options?: string[];
  currency?: string;
}
/** A part as its field takes it; undefined when it cannot: the field then stays empty. */
export function fitted(field: Into, value: unknown, clock: (at: Date) => string): unknown {
  const text = plain(value);
  if (!text && typeof value !== 'boolean') return undefined;
  switch (field.kind) {
    case 'text':
      return field.long
        ? tagless(text).slice(0, 20_000)
        : tagless(text).replace(/\s+/g, ' ').slice(0, 500) || undefined;
    case 'number':
      return numberIn(value) ?? undefined;
    case 'money': {
      const amount = numberIn(isRow(value) ? (value.amount ?? value.value ?? value.price) : value);
      return amount === null
        ? undefined
        : { amount: amount.toFixed(2), currency: coinIn(value) ?? field.currency };
    }
    case 'date':
      return dateIn(value, field.time ?? false, clock);
    case 'checkbox':
      return typeof value === 'boolean' ? value : /^(true|yes|1)$/i.test(text);
    case 'choice': {
      const said = (Array.isArray(value) ? value.map(plain) : [text]).map(folded);
      const picked = (field.options ?? []).filter((o) => said.includes(folded(o)));
      return field.multiple ? (picked.length ? picked : undefined) : picked[0];
    }
    default:
      return undefined;
  }
}

// ---------------------------------------------------------------- what to do with each row

export interface Held {
  id: string;
  values: Record<string, unknown>;
}
export interface Settled {
  create: { key: string; values: Record<string, unknown> }[];
  update: { entry: string; values: Record<string, unknown> }[];
  /** They look like an entry that is there: the person decides. */
  ask: { key: string; values: Record<string, unknown> }[];
  /** Recognised without having come from here: only remembered. */
  link: { key: string; entry: string }[];
  known: number;
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Each row's fate (spec 092): already brought, already there by its address, close to one that is there, or
 * new. An entry the person holds only changes in the fields that follow the service.
 */
export function settle(
  rows: { key: string; values: Record<string, unknown> }[],
  brought: Map<string, string | null>,
  held: Held[],
  { follow, same: alike }: { follow: string[]; same: string[] },
): Settled {
  const out: Settled = { create: [], update: [], ask: [], link: [], known: 0 };
  const byId = new Map(held.map((h) => [h.id, h]));
  const byAddress = new Map<string, string>();
  const looks = new Set<string>();
  const addresses = (values: Record<string, unknown>) =>
    Object.values(values).flatMap((v) => (typeof v === 'string' ? (sameAddress(v) ?? []) : []));
  const look = (values: Record<string, unknown>) => {
    const parts = alike.map((k) => folded(plain(values[k])));
    return parts.length && parts.every(Boolean) ? parts.join('\u0000') : null;
  };
  const remember = (id: string, values: Record<string, unknown>) => {
    for (const a of addresses(values)) if (!byAddress.has(a)) byAddress.set(a, id);
    const l = look(values);
    if (l) looks.add(l);
  };
  for (const h of held) remember(h.id, h.values);
  const seen = new Set<string>();
  for (const { key, values } of rows) {
    if (seen.has(key)) continue;
    seen.add(key);
    const there = brought.has(key) ? brought.get(key)! : undefined;
    const entry =
      there === undefined
        ? addresses(values)
            .map((a) => byAddress.get(a))
            .find((id) => id !== undefined)
        : there;
    if (there !== undefined || entry) {
      out.known += 1;
      if (there === undefined && entry) out.link.push({ key, entry });
      const mine = entry ? byId.get(entry) : undefined;
      const changed = Object.fromEntries(
        follow.flatMap((k) =>
          mine && values[k] !== undefined && !same(values[k], mine.values[k])
            ? [[k, values[k]]]
            : [],
        ),
      );
      if (mine && Object.keys(changed).length) out.update.push({ entry: mine.id, values: changed });
      continue;
    }
    const l = look(values);
    if (l && looks.has(l)) out.ask.push({ key, values });
    else out.create.push({ key, values });
    // Two rows of one answer may be the same thing too.
    if (l) looks.add(l);
  }
  return out;
}

// ---------------------------------------------------------------- what is sent

const plus = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
/** What is sent, its moving words put in: `{today}`, `{today-7}`, `{last}`. */
export function filled<T>(input: T, days: { today: string; last: string }): T {
  if (typeof input === 'string')
    return input.replace(
      /\{(today|last)([+-]\d{1,3})?\}/g,
      (_, word: 'today' | 'last', n?: string) => plus(days[word], Number(n ?? 0)),
    ) as T;
  if (Array.isArray(input)) return input.map((v) => filled(v, days)) as T;
  if (isRow(input))
    return Object.fromEntries(Object.entries(input).map(([k, v]) => [k, filled(v, days)])) as T;
  return input;
}

const FILE = /^\{file:([0-9a-f-]{36}):(content|name|type)\}$/;
/** The files named in what is sent: `{file:<id>:content}` (base 64), `:name`, `:type`. */
export function filesIn(input: unknown): string[] {
  if (typeof input === 'string') return FILE.exec(input)?.slice(1, 2) ?? [];
  if (!input || typeof input !== 'object') return [];
  return [...new Set(Object.values(input).flatMap(filesIn))];
}
export function withFiles<T>(
  input: T,
  files: Map<string, Record<'content' | 'name' | 'type', string>>,
): T {
  if (typeof input === 'string') {
    const m = FILE.exec(input);
    return (m ? (files.get(m[1]!)?.[m[2] as 'name'] ?? '') : input) as T;
  }
  if (Array.isArray(input)) return input.map((v) => withFiles(v, files)) as T;
  if (isRow(input))
    return Object.fromEntries(Object.entries(input).map(([k, v]) => [k, withFiles(v, files)])) as T;
  return input;
}

/** The part each field most likely takes, from the names alone: a start the person corrects. */
export function guessed(
  fields: { key: string; label: string; kind: string }[],
  parts: Part[],
): Record<string, string> {
  const words = (s: string) =>
    folded(s.replace(/([a-z])([A-Z])/g, '$1 $2'))
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
  const MEANS: Record<string, string[]> = {
    title: ['title', 'name', 'titre', 'nom', 'subject', 'headline'],
    link: ['url', 'link', 'lien', 'href', 'address', 'adresse', 'web', 'site'],
    company: ['company', 'entreprise', 'organization', 'societe', 'employer'],
    place: ['location', 'lieu', 'city', 'ville', 'place'],
    price: ['price', 'prix', 'amount', 'montant', 'value', 'valeur', 'cost'],
    text: ['description', 'summary', 'resume', 'text', 'texte', 'notes', 'details'],
    date: ['date', 'posted', 'published', 'created', 'publie', 'publication', 'at'],
    author: ['author', 'auteur', 'channel', 'chaine', 'seller', 'vendeur'],
    views: ['views', 'vues', 'view'],
  };
  const groups = (list: string[]) =>
    Object.entries(MEANS).flatMap(([g, all]) => (list.some((w) => all.includes(w)) ? [g] : []));
  const used = new Set<string>();
  const out: Record<string, string> = {};
  const takes = (kind: string, sample: string) =>
    kind === 'date'
      ? /\d{4}|\d{10}/.test(sample)
      : kind === 'number' || kind === 'money'
        ? numberIn(sample) !== null && !ADDRESS.test(sample)
        : ['text', 'choice', 'checkbox'].includes(kind);
  for (const f of fields) {
    const mine = [...words(f.key), ...words(f.label)];
    const scored = parts
      .filter((p) => !used.has(p.path) && p.sample && takes(f.kind, p.sample))
      .map((p) => {
        // « company.name » is about the company: what holds a part tells what it is.
        const theirs = words(p.path.split('.').slice(-2).join(' '));
        const exact = theirs.some((w) => mine.includes(w)) ? 4 : 0;
        const meant = groups(mine).filter((g) => groups(theirs).includes(g)).length * 3;
        const link = groups(mine).includes('link') && ADDRESS.test(p.sample) ? 2 : 0;
        // A field for a day takes the one part that is a day, whatever its name.
        const day = f.kind === 'date' && /^\d{4}-\d{2}-\d{2}/.test(p.sample) ? 3 : 0;
        return { path: p.path, score: exact + meant + link + day - p.path.split('.').length * 0.5 };
      })
      .filter((s) => s.score >= 2)
      .sort((a, b) => b.score - a.score);
    if (scored[0]) {
      out[f.key] = scored[0].path;
      used.add(scored[0].path);
    }
  }
  return out;
}
