import { unzipSync, strFromU8 } from 'fflate';
import { parse as parseYaml } from 'yaml';
import { AppError, type Database } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import { normalize, readStructure } from '@trame/structure';
import { submitChange, undoChange, type Change } from '@trame/entries';
import { dropFile, type Originals } from '@trame/files';
import {
  MAX_IMPORT_BYTES,
  batches,
  fieldsInText,
  isNoteKind,
  linksInText,
  planImport,
  readEntry,
  valueFor,
  type Locale,
  type Plan,
  type ReadEntry,
  type SourceDoc,
  type TypePlan,
} from './domain.ts';

/** What the person sees before importing, and what an import did. */
export interface ImportSummary {
  app: string;
  types: { name: string; count: number; fields: { label: string; kind: string }[] }[];
  notes: number;
  links: number;
  textLinks: number;
  files: number;
}

export interface ImportReport extends ImportSummary {
  entries: number;
  filesSkipped: { name: string; reason: string }[];
  changes: string[];
  appId: string;
}

const SAID = {
  fr: (n: number) => `Import depuis Jarvis · lot ${n}`,
  en: (n: number) => `Import from Jarvis · batch ${n}`,
};
const KEPT = {
  fr: 'Importé depuis Jarvis : gardé tel quel, à rapprocher si besoin.',
  en: 'Imported from Jarvis: kept as it was, to bring together if needed.',
};
const DESCRIPTION = {
  fr: 'Les fiches reprises de Jarvis.',
  en: 'The entries brought over from Jarvis.',
};

const MIME: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  json: 'application/json',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};
const mimeOf = (name: string) =>
  MIME[/\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? ''] ?? 'application/octet-stream';

/** A YAML date read as a Date, or any value, as JSON keeps it. */
function plain(value: unknown): unknown {
  if (value instanceof Date) {
    const iso = value.toISOString();
    return iso.endsWith('T00:00:00.000Z') ? iso.slice(0, 10) : iso;
  }
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plain(v)]));
  return value;
}

function sourceOf(path: string, text: string): SourceDoc {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(clean);
  if (!match) return { path, front: null, body: clean };
  try {
    const front = parseYaml(match[1]!) as unknown;
    if (front && typeof front === 'object' && !Array.isArray(front))
      return {
        path,
        front: plain(front) as Record<string, unknown>,
        body: clean.slice(match[0].length),
      };
  } catch {
    // A front matter that is not YAML is not a Jarvis entry.
  }
  return { path, front: null, body: clean };
}

/** Reads a Jarvis export: its entries and the files beside them. Refuses what is not one. */
export function readExport(
  bytes: Uint8Array,
  locale: Locale = 'fr',
): {
  entries: ReadEntry[];
  blobs: Map<string, Uint8Array>;
} {
  if (bytes.byteLength === 0) throw new AppError('import_empty', 400);
  if (bytes.byteLength > MAX_IMPORT_BYTES)
    throw new AppError('import_too_large', 413, { max: MAX_IMPORT_BYTES });
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new AppError('import_unreadable', 400);
  }
  const blobs = new Map<string, Uint8Array>();
  const docs: SourceDoc[] = [];
  for (const [path, content] of Object.entries(files)) {
    if (path.endsWith('/') || path.split('/').some((p) => p.startsWith('.') || p === '__MACOSX'))
      continue;
    if (/\.md$/i.test(path)) docs.push(sourceOf(path, strFromU8(content)));
    else blobs.set(path, content);
  }
  // A Jarvis entry always says its kind in its front matter.
  const jarvis = docs.filter((d) => typeof d.front?.kind === 'string' && d.front.kind.trim());
  if (jarvis.length === 0) throw new AppError('import_not_jarvis', 400);
  const entries = jarvis
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    .map((doc) => readEntry(doc, (path) => blobs.has(path), locale));
  return { entries, blobs };
}

async function planFor(
  db: Database,
  account: Account,
  spaceId: string,
  entries: ReadEntry[],
): Promise<Plan> {
  await requireRole(db, account.id, spaceId, 'apply');
  const structure = await readStructure(db, account, spaceId);
  const typeNames = new Set(structure.names.map((n) => normalize(n.name)));
  const appNames = new Set(structure.apps.map((a) => normalize(a.name)));
  return planImport(entries, {
    locale: account.locale,
    typeTaken: (name) => typeNames.has(normalize(name)),
    appTaken: (name) => appNames.has(normalize(name)),
  });
}

function summaryOf(plan: Plan): ImportSummary {
  return {
    app: plan.app,
    types: plan.types.map((t) => ({
      name: t.name,
      count: t.count,
      fields: [
        ...t.fields.map((f) => ({ label: f.label, kind: f.kind })),
        ...t.links.map((l) => ({ label: l.label, kind: 'link' })),
      ],
    })),
    notes: plan.notes,
    links: plan.links,
    textLinks: plan.textLinks,
    files: plan.files,
  };
}

/** What an import would create, without writing anything. */
export async function previewImport(
  db: Database,
  account: Account,
  spaceId: string,
  bytes: Uint8Array,
): Promise<ImportSummary> {
  const { entries } = readExport(bytes, account.locale);
  return summaryOf(await planFor(db, account, spaceId, entries));
}

type Op = Record<string, unknown>;

/**
 * Imports a Jarvis export into a space, through the single pipe: the app and its types, then the
 * link fields, then the entries (with their files), then the links between them. Each batch is a
 * Change of its own, in the history and undoable.
 */
export async function runImport(
  db: Database,
  originals: Originals,
  account: Account,
  spaceId: string,
  bytes: Uint8Array,
): Promise<ImportReport> {
  const { entries, blobs } = readExport(bytes, account.locale);
  const plan = await planFor(db, account, spaceId, entries);
  const changes: Change[] = [];
  try {
    return await write(db, originals, account, spaceId, plan, blobs, changes);
  } catch (error) {
    // All or nothing: what this import wrote is undone, newest first, then the error is said.
    for (const change of [...changes].reverse())
      await undoChange(db, account, spaceId, change.id).catch(() => undefined);
    throw error;
  }
}

async function write(
  db: Database,
  originals: Originals,
  account: Account,
  spaceId: string,
  plan: Plan,
  blobs: Map<string, Uint8Array>,
  changes: Change[],
): Promise<ImportReport> {
  const entries = plan.entries;
  const locale: Locale = account.locale;
  const byPath = new Map(entries.map((e) => [e.path, e]));
  const typeOf = new Map(plan.types.map((t) => [t.kind, t]));

  // Every group of operations is written in turn; the count is known only once all are built.
  const written: { ops: Op[] }[] = [];
  const submitAll = async (groups: Op[][]): Promise<Change[]> => {
    const done: Change[] = [];
    for (const ops of batches(groups)) {
      written.push({ ops });
      const change = await submitChange(db, account, spaceId, {
        ops: withFileRefs(ops),
        said: SAID[locale](written.length),
        via: 'console',
      });
      if (change.state !== 'applied') throw new AppError('import_not_applied', 409);
      done.push(change);
      changes.push(change);
    }
    return done;
  };

  // 1. The app, then its types (their link fields wait for every type to exist).
  const first = await submitAll([
    [{ op: 'app.create', app: { name: plan.app, description: DESCRIPTION[locale] } }],
  ]);
  const appId = first[0]!.effects[0]!.id;
  const typeIds = new Map<string, string>();
  const made = await submitAll(
    plan.types.map((t) => [
      {
        op: 'type.create',
        type: { name: t.name, appId, fields: t.fields },
        decision: { keepBoth: KEPT[locale] },
      },
    ]),
  );
  const created = made.flatMap((c) => c.effects);
  plan.types.forEach((t, i) => typeIds.set(t.kind, created[i]!.id));

  // 2. The link fields, now that their targets exist.
  const linked = plan.types.filter((t) => t.links.length > 0);
  if (linked.length)
    await submitAll(
      linked.map((t) => [
        {
          op: 'type.update',
          type: typeIds.get(t.kind)!,
          values: {
            name: t.name,
            fields: [
              ...t.fields,
              ...t.links.map((l) => ({
                key: l.key,
                label: l.label,
                kind: 'link',
                target: typeIds.get(l.targetKind)!,
                multiple: true,
              })),
            ],
          },
        },
      ]),
    );

  // 3. The entries, each with its file deposited first.
  const filesSkipped: ImportReport['filesSkipped'] = [];
  const groups: Op[][] = [];
  const order: ReadEntry[] = [];
  for (const entry of entries) {
    const type = isNoteKind(entry.kind) ? null : typeOf.get(entry.kind)!;
    const group: Op[] = [];
    let fileValue: unknown = null;
    if (entry.file && type) {
      const blob = blobs.get(entry.file.path)!;
      try {
        const dropped = await dropFile(db, originals, account, spaceId, {
          name: entry.file.name,
          mime: mimeOf(entry.file.name),
          bytes: blob,
          appId,
        });
        if ('upload' in dropped) {
          group.push({ op: 'file.add', upload: dropped.upload });
          fileValue = [{ fileOp: 'previous', role: '' }];
        } else fileValue = [{ file: dropped.duplicate, role: '' }];
      } catch (error) {
        filesSkipped.push({
          name: entry.file.name,
          reason: error instanceof AppError ? error.code : 'file_failed',
        });
      }
    } else if (entry.file) {
      filesSkipped.push({ name: entry.file.name, reason: 'note_has_no_file_field' });
    }
    group.push(entryOp(entry, type, typeIds, byPath, fileValue, locale));
    groups.push(group);
    order.push(entry);
  }
  const entryChanges = await submitAll(groups);
  const ids = new Map<string, string>();
  const createdEntries = entryChanges
    .flatMap((c) => c.effects)
    .filter((e) => e.kind === 'entry.created');
  order.forEach((entry, i) => ids.set(entry.path, createdEntries[i]!.id));

  // 4. The links, once every entry has its id.
  const linkGroups: Op[][] = [];
  for (const entry of entries) {
    const type = typeOf.get(entry.kind);
    if (!type || isNoteKind(entry.kind)) continue;
    const values: Record<string, string[]> = {};
    for (const link of entry.links) {
      const target = byPath.get(link.target);
      const field =
        target && type.links.find((l) => l.role === link.role && l.targetKind === target.kind);
      const id = target && ids.get(target.path);
      if (!field || !id) continue;
      values[field.key] = [...new Set([...(values[field.key] ?? []), id])];
    }
    if (Object.keys(values).length)
      linkGroups.push([{ op: 'entry.update', entry: ids.get(entry.path)!, values }]);
  }
  if (linkGroups.length) await submitAll(linkGroups);

  return {
    ...summaryOf(plan),
    entries: entries.length,
    filesSkipped,
    changes: changes.map((c) => c.id),
    appId,
  };
}

/** `{ fileOp: 'previous' }` names the file added just before, in the same batch. */
function withFileRefs(ops: Op[]): Op[] {
  return ops.map((op, index) => {
    if (op.op !== 'entry.create') return op;
    const values = op.values as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(values))
      out[key] =
        Array.isArray(value) && value[0]?.fileOp === 'previous'
          ? [{ fileOp: index - 1, role: '' }]
          : value;
    return { ...op, values: out };
  });
}

function entryOp(
  entry: ReadEntry,
  type: TypePlan | null,
  typeIds: Map<string, string>,
  byPath: Map<string, ReadEntry>,
  fileValue: unknown,
  locale: Locale,
): Op {
  const text = [entry.text, fieldsInText(entry, type), linksInText(entry, type, byPath, locale)]
    .filter(Boolean)
    .join('\n\n');
  if (!type)
    return {
      op: 'entry.create',
      type: null,
      values: { title: entry.title, text: (text || entry.title).slice(0, 20000) },
    };
  const values: Record<string, unknown> = { title: entry.title };
  const provenance: Record<string, { how: string; from: string }> = {};
  if (text) values[type.textKey] = text.slice(0, 20000);
  for (const [source, raw] of Object.entries(entry.fields)) {
    const field = type.keys[source];
    if (!field) continue;
    const value = valueFor(field, raw, locale);
    if (value === null || value === undefined) continue;
    values[field.key] = value;
    const how = entry.origin[source];
    if (how) provenance[field.key] = { how, from: 'Jarvis' };
  }
  if (fileValue && type.fileKey) values[type.fileKey] = fileValue;
  return { op: 'entry.create', type: typeIds.get(entry.kind)!, values, provenance };
}
