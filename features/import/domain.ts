/**
 * Reading a Jarvis export (spec 020, D9): a folder of Markdown files, one per entry, its kind and
 * fields in a front matter, its title as the first heading, its text below, its file beside it and
 * its links under « ## Liens ». Pure: the front matter arrives already parsed.
 */

/** One Markdown file of the export, its front matter parsed (null when it has none). */
export interface SourceDoc {
  path: string;
  front: Record<string, unknown> | null;
  body: string;
}

/** Where a value came from in Jarvis, as Trame says it. */
export type How = 'said' | 'read' | 'deduced';

/** One entry read from the export. */
export interface ReadEntry {
  path: string;
  kind: string;
  title: string;
  text: string;
  fields: Record<string, unknown>;
  origin: Record<string, How>;
  /** The file beside the entry: its path in the export and the name it was given. */
  file: { path: string; name: string } | null;
  links: { role: string; target: string }[];
}

export type Locale = 'fr' | 'en';

const WORDS = {
  fr: {
    untitled: 'Sans titre',
    title: 'Titre',
    text: 'Texte',
    file: 'Fichier',
    yes: 'oui',
    no: 'non',
    links: 'Liens',
    app: 'Jarvis',
  },
  en: {
    untitled: 'Untitled',
    title: 'Title',
    text: 'Text',
    file: 'File',
    yes: 'yes',
    no: 'no',
    links: 'Links',
    app: 'Jarvis',
  },
} as const;

/** The limits of the write pipe and of a type, as Trame sets them. */
export const MAX_OPS = 200;
const MAX_FIELDS = 80;
const MAX_OPTIONS = 60;
const SHORT = 500;
const LONG = 20000;
/** An export larger than this is refused before reading. */
export const MAX_IMPORT_BYTES = 200 * 1024 * 1024;

const RESERVED = new Set(['kind', 'id', 'title', 'name', 'origine', 'source']);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const LINKS = /^## Liens[ \t]*\r?\n((?:[-*] .*(?:\r?\n|$))+)/m;
const LINK_LINE = /^[-*] (.+?) : \[([^\]]*)\]\(([^)]+)\)/;
const FILE_LINE = /^\[([^\]]+)\]\(([^)]+)\)[ \t]*$/;

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** « derniere-interaction » → « derniere_interaction »: a Trame field key. */
export function keyOf(text: string): string {
  const key = fold(text)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  if (!key) return 'champ';
  return /^[a-z]/.test(key) ? key : `f_${key}`.slice(0, 40);
}

/** « derniere-interaction » → « Derniere interaction »: a label in the person's own words. */
export function labelOf(text: string): string {
  const words = text.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Champ';
}

/** « personne » → « Personne »: a kind as a type's name (at most 60 characters). */
export const typeNameOf = (kind: string) => labelOf(kind);

/** A kind Jarvis uses for free notes: it becomes a Trame note, not a type. */
export const isNoteKind = (kind: string) => ['note', 'notes'].includes(fold(kind).trim());

const howOf = (origin: unknown): How =>
  origin === 'said' ? 'said' : origin === 'read' ? 'read' : 'deduced';

function decode(text: string): string {
  try {
    return decodeURI(text);
  } catch {
    return text;
  }
}

/** Resolves a relative link of a file against the file's folder; null when it leaves the export. */
export function resolvePath(from: string, target: string): string | null {
  if (/^[a-z]+:/i.test(target) || target.startsWith('/')) return null;
  const parts = from.split('/').slice(0, -1);
  for (const part of decode(target).split('/')) {
    if (part === '..') {
      if (parts.length === 0) return null;
      parts.pop();
    } else if (part !== '.' && part !== '') parts.push(part);
  }
  return parts.join('/');
}

/** Reads one file of a Jarvis export; `exists` says whether a path is in the export. */
export function readEntry(
  doc: SourceDoc,
  exists: (path: string) => boolean,
  locale: Locale = 'fr',
): ReadEntry {
  const front = doc.front ?? {};
  const parts = doc.path.split('/');
  const file = parts.at(-1)!.replace(/\.md$/i, '');
  const kind =
    typeof front.kind === 'string' && front.kind.trim()
      ? front.kind.trim()
      : parts.length > 1
        ? parts.at(-2)!
        : 'note';
  let body = doc.body.replace(/\r\n/g, '\n');
  const heading = /^#[ \t]+(.+?)[ \t#]*$/m.exec(body);
  const named = [front.title, front.name].find(
    (one): one is string => typeof one === 'string' && one.trim() !== '',
  );
  const title =
    (named ?? heading?.[1] ?? file.replace(/[-_]+/g, ' ')).trim().slice(0, 300) ||
    WORDS[locale].untitled;
  if (heading && !named) body = body.replace(heading[0], '');

  const links: ReadEntry['links'] = [];
  const written = LINKS.exec(body);
  if (written) {
    for (const line of written[1]!.split('\n')) {
      const one = LINK_LINE.exec(line);
      const target = one ? resolvePath(doc.path, one[3]!) : null;
      if (one && target) links.push({ role: one[1]!.trim(), target });
    }
    body = body.replace(written[0], '');
  }

  // The file an export writes beside the entry: a lone link line to a path that is not Markdown.
  let attached: ReadEntry['file'] = null;
  const lines = body.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const one = FILE_LINE.exec(lines[i]!.trim());
    if (!one) continue;
    const path = resolvePath(doc.path, one[2]!);
    if (path && !/\.md$/i.test(path) && exists(path)) {
      attached = { path, name: one[1]!.trim() || path.split('/').pop()! };
      lines.splice(i, 1);
      break;
    }
  }
  const text = lines.join('\n').trim();

  const fields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(front)) {
    if (RESERVED.has(key) || value === null || value === undefined || value === '') continue;
    fields[key] = value;
  }
  const origin: Record<string, How> = {};
  const origins = front.origine;
  if (origins && typeof origins === 'object' && !Array.isArray(origins)) {
    for (const [key, value] of Object.entries(origins)) {
      if (key in fields) origin[key] = howOf(value);
    }
  }
  return { path: doc.path, kind, title, text, fields, origin, file: attached, links };
}

/** The field a set of values asks for. */
export type FieldPlan =
  | { key: string; label: string; kind: 'text'; long: boolean; unique: false }
  | { key: string; label: string; kind: 'date'; deadline: false }
  | { key: string; label: string; kind: 'number' }
  | { key: string; label: string; kind: 'choice'; options: string[]; multiple: boolean }
  | { key: string; label: string; kind: 'file'; multiple: false };

export interface LinkFieldPlan {
  key: string;
  label: string;
  /** The kind the link points to (its type's id is known once the types exist). */
  targetKind: string;
  role: string;
}

export interface TypePlan {
  kind: string;
  name: string;
  fields: FieldPlan[];
  /** The long text field that holds the entry's text (and what no other field can hold). */
  textKey: string;
  fileKey: string | null;
  links: LinkFieldPlan[];
  /** From the Jarvis key to the Trame field. */
  keys: Record<string, FieldPlan>;
  count: number;
}

const isBool = (v: unknown) => typeof v === 'boolean';
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
/** A real calendar day: `2026-02-30` is text, not a date. */
const isDate = (v: unknown) => {
  if (typeof v !== 'string' || !DATE.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number) as [number, number, number];
  const day = new Date(Date.UTC(y, m - 1, d));
  return day.getUTCFullYear() === y && day.getUTCMonth() === m - 1 && day.getUTCDate() === d;
};
const isWord = (v: unknown) =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= 60 && !v.includes('\n');

/** The kind of field that holds every value seen for a key, without losing any. */
export function inferField(
  source: string,
  key: string,
  values: unknown[],
  total: number,
  locale: Locale,
): FieldPlan {
  const label = labelOf(source);
  const seen = values.filter((v) => v !== null && v !== undefined && v !== '');
  if (seen.length > 0 && seen.every(isDate)) return { key, label, kind: 'date', deadline: false };
  if (seen.length > 0 && seen.every(isNum)) return { key, label, kind: 'number' };
  if (seen.length > 0 && seen.every(isBool))
    return {
      key,
      label,
      kind: 'choice',
      options: [WORDS[locale].yes, WORDS[locale].no],
      multiple: false,
    };
  if (seen.length > 0 && seen.every((v) => Array.isArray(v) && v.every(isWord))) {
    const options = [...new Set(seen.flatMap((v) => (v as string[]).map((s) => s.trim())))];
    if (options.length > 0 && options.length <= MAX_OPTIONS)
      return { key, label, kind: 'choice', options, multiple: true };
  }
  // A few words that come back: a choice; anything else stays text.
  if (seen.length >= 3 && seen.every(isWord)) {
    const options = [...new Set(seen.map((v) => (v as string).trim()))];
    if (options.length <= 12 && options.length < seen.length && options.length < total)
      return { key, label, kind: 'choice', options, multiple: false };
  }
  const long = seen.some((v) => {
    const text = textOf(v);
    return text.includes('\n') || text.length > SHORT;
  });
  return { key, label, kind: 'text', long, unique: false };
}

function textOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && value.every((v) => typeof v !== 'object')) return value.join(', ');
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/** One value in the form its field stores; null when there is nothing to keep. */
export function valueFor(field: FieldPlan, raw: unknown, locale: Locale): unknown {
  switch (field.kind) {
    case 'date':
    case 'number':
      return raw;
    case 'choice':
      if (typeof raw === 'boolean') return raw ? WORDS[locale].yes : WORDS[locale].no;
      return Array.isArray(raw)
        ? [...new Set(raw.map((v) => String(v).trim()))]
        : String(raw).trim();
    case 'text': {
      const text = textOf(raw).trim();
      if (!text) return null;
      return text.slice(0, field.long ? LONG : SHORT);
    }
    case 'file':
      return null;
  }
}

export interface Plan {
  app: string;
  types: TypePlan[];
  notes: number;
  links: number;
  files: number;
  entries: ReadEntry[];
  /** Links no field can carry (from or to a note, or to a missing file): written in the text. */
  textLinks: number;
}

/**
 * Plans the import: one type per kind (notes stay notes), its fields from the values seen, one link
 * field per role and target kind. `taken` says whether a name is already used in the space.
 */
export function planImport(
  entries: ReadEntry[],
  options: {
    locale: Locale;
    typeTaken: (name: string) => boolean;
    appTaken: (name: string) => boolean;
  },
): Plan {
  const { locale } = options;
  const words = WORDS[locale];
  const byPath = new Map(entries.map((e) => [e.path, e]));
  const kinds = new Map<string, ReadEntry[]>();
  let notes = 0;
  for (const entry of entries) {
    if (isNoteKind(entry.kind)) {
      notes++;
      continue;
    }
    const list = kinds.get(entry.kind) ?? [];
    list.push(entry);
    kinds.set(entry.kind, list);
  }

  const names = new Set<string>();
  const nameFor = (kind: string) => {
    const base = typeNameOf(kind);
    let name =
      options.typeTaken(base) || names.has(fold(base)) ? `${base} (Jarvis)`.slice(0, 60) : base;
    for (let n = 2; options.typeTaken(name) || names.has(fold(name)); n++)
      name = `${base.slice(0, 50)} (Jarvis ${n})`;
    names.add(fold(name));
    return name;
  };

  let links = 0;
  let textLinks = 0;
  const types: TypePlan[] = [];
  for (const [kind, list] of kinds) {
    const keys: Record<string, FieldPlan> = {};
    const used = new Set(['title']);
    const field = (wanted: string) => {
      let key = keyOf(wanted);
      for (let n = 2; used.has(key); n++) key = `${keyOf(wanted).slice(0, 36)}_${n}`;
      used.add(key);
      return key;
    };
    const textKey = field('text');
    const fields: FieldPlan[] = [
      { key: 'title', label: words.title, kind: 'text', long: false, unique: false },
      { key: textKey, label: words.text, kind: 'text', long: true, unique: false },
    ];
    const sources = [...new Set(list.flatMap((e) => Object.keys(e.fields)))];
    for (const source of sources) {
      if (fields.length >= MAX_FIELDS - 1) break; // the rest is written in the text
      const plan = inferField(
        source,
        field(source),
        list.map((e) => e.fields[source]),
        list.length,
        locale,
      );
      keys[source] = plan;
      fields.push(plan);
    }
    const fileKey = list.some((e) => e.file) ? field('file') : null;
    if (fileKey) fields.push({ key: fileKey, label: words.file, kind: 'file', multiple: false });

    // One link field per role and target kind; a link to a note stays in the text.
    const pairs = new Map<string, LinkFieldPlan>();
    const roles = new Map<string, Set<string>>();
    for (const entry of list)
      for (const link of entry.links) {
        const target = byPath.get(link.target);
        if (!target || isNoteKind(target.kind)) continue;
        roles.set(link.role, (roles.get(link.role) ?? new Set()).add(target.kind));
      }
    for (const [role, targets] of roles)
      for (const targetKind of targets) {
        if (fields.length + pairs.size >= MAX_FIELDS) break;
        const split = targets.size > 1;
        pairs.set(`${role}\u0000${targetKind}`, {
          key: field(split ? `${role}_${targetKind}` : role),
          label: (split ? `${labelOf(role)} · ${typeNameOf(targetKind)}` : labelOf(role)).slice(
            0,
            60,
          ),
          targetKind,
          role,
        });
      }
    for (const entry of list)
      for (const link of entry.links) {
        const target = byPath.get(link.target);
        if (target && pairs.has(`${link.role}\u0000${target.kind}`)) links++;
        else textLinks++;
      }
    types.push({
      kind,
      name: nameFor(kind),
      fields,
      textKey,
      fileKey,
      links: [...pairs.values()],
      keys,
      count: list.length,
    });
  }
  for (const entry of entries) if (isNoteKind(entry.kind)) textLinks += entry.links.length;

  let app: string = words.app;
  for (let n = 2; options.appTaken(app); n++) app = `${words.app} ${n}`;
  return {
    app,
    types,
    notes,
    links,
    files: entries.filter((e) => e.file).length,
    entries,
    textLinks,
  };
}

/** The values no field holds (a note's, or beyond a type's limit), as « label : value » lines. */
export function fieldsInText(entry: ReadEntry, type: TypePlan | null): string {
  return Object.entries(entry.fields)
    .filter(([source]) => !type?.keys[source])
    .map(([source, value]) => `- ${labelOf(source)} : ${textOf(value)}`)
    .join('\n');
}

/** The links an entry keeps in its text: those no field carries, as « role : title » lines. */
export function linksInText(
  entry: ReadEntry,
  type: TypePlan | null,
  byPath: Map<string, ReadEntry>,
  locale: Locale,
): string {
  const lines = entry.links.flatMap((link) => {
    const target = byPath.get(link.target);
    if (target && type?.links.some((l) => l.role === link.role && l.targetKind === target.kind))
      return [];
    return [`- ${link.role} : ${target?.title ?? link.target}`];
  });
  return lines.length ? `${WORDS[locale].links} :\n${lines.join('\n')}` : '';
}

/** Cuts a list of operation groups into batches of at most `MAX_OPS` operations, groups whole. */
export function batches<T>(groups: T[][], max = MAX_OPS): T[][] {
  const out: T[][] = [];
  let current: T[] = [];
  for (const group of groups) {
    if (current.length + group.length > max && current.length > 0) {
      out.push(current);
      current = [];
    }
    current.push(...group);
  }
  if (current.length) out.push(current);
  return out;
}
