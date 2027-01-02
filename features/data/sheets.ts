import { csvOf, entryName } from '@trame/contracts';
import {
  entryMarkdown,
  safeName,
  skillMarkdown,
  TEXTS,
  uniqueNames,
  valueText,
  type Field,
  type Locale,
  type Lookups,
} from './domain.ts';

/** What a space holds, as the sheets need it. */
export interface Held {
  apps: { id: string; name: string }[];
  types: { id: string; appId: string | null; name: string; fields: Field[] }[];
  entries: {
    id: string;
    typeId: string;
    values: Record<string, unknown>;
    createdAt: Date;
    updatedAt: Date;
  }[];
}
/** One readable file, and its folders from the space's own. */
export interface Sheet {
  id: string;
  path: string[];
  name: string;
  text: string;
}

/** A Markdown sheet per entry: the same folders and names in the export and in the Drive. */
export function entrySheets(
  held: Held,
  people: Map<string, string>,
  locale: Locale,
  /** Where a file is, from a sheet `depth` folders deep. */
  filePlace: (id: string, depth: number) => ReturnType<Lookups['filePath']>,
  /** The lists asked for; the others still give their titles to the links. */
  asked: (typeId: string) => boolean = () => true,
): Sheet[] {
  const t = TEXTS[locale];
  const titles = new Map(held.entries.map((e) => [e.id, entryName(e.values)]));
  const appName = new Map(held.apps.map((a) => [a.id, a.name]));
  const typeById = new Map(held.types.map((ty) => [ty.id, ty]));
  const names = new Map<string, (n: string) => string>();
  return held.entries
    .filter((e) => asked(e.typeId))
    .map((entry) => {
      const type = typeById.get(entry.typeId);
      const app = type?.appId ? (appName.get(type.appId) ?? null) : null;
      // A collection on its own is a folder at the top; one in an app, a folder in the app's.
      const collection = safeName(type?.name ?? '', t.untitled);
      const path = app ? [safeName(app, t.untitled), collection] : [collection];
      const dir = path.join('/');
      if (!names.has(dir)) names.set(dir, uniqueNames());
      // Without a title, the date tells sheets apart.
      const label =
        typeof entry.values.title === 'string'
          ? entry.values.title
          : `${entry.createdAt.toISOString().slice(0, 10)} ${titles.get(entry.id) ?? ''}`;
      return {
        id: entry.id,
        path,
        name: names.get(dir)!(`${safeName(label, t.untitled)}.md`),
        text: entryMarkdown(
          {
            ...entry,
            createdAt: entry.createdAt.toISOString(),
            updatedAt: entry.updatedAt.toISOString(),
          },
          type ?? null,
          app,
          {
            bool: (v) => (v ? t.yes : t.no),
            entryTitle: (id) => titles.get(id),
            personName: (id) => people.get(id),
            filePath: (id) => filePlace(id, path.length),
          },
          locale,
        ),
      };
    });
}

/** A table per list, for a spreadsheet: every field in its order, one entry a line (spec 128). */
export function listTables(
  held: Held,
  people: Map<string, string>,
  locale: Locale,
  fileName: (id: string) => string | undefined,
  asked: (typeId: string) => boolean,
): Sheet[] {
  const t = TEXTS[locale];
  const titles = new Map(held.entries.map((e) => [e.id, entryName(e.values)]));
  const appName = new Map(held.apps.map((a) => [a.id, a.name]));
  const names = new Map<string, (n: string) => string>();
  const look: Lookups = {
    entryTitle: (id) => titles.get(id),
    personName: (id) => people.get(id),
    // A cell says the name; the file itself is in its folder.
    filePath: (id) => {
      const name = fileName(id);
      return name ? { name, url: '' } : undefined;
    },
  };
  return held.types
    .filter((type) => asked(type.id))
    .map((type) => {
      const app = type.appId ? appName.get(type.appId) : undefined;
      const path = app ? [safeName(app, t.untitled)] : [];
      const dir = path.join('/');
      if (!names.has(dir)) names.set(dir, uniqueNames());
      return {
        id: type.id,
        path,
        name: names.get(dir)!(`${safeName(type.name, t.untitled)}.csv`),
        text: csvOf(
          type.fields,
          held.entries.filter((e) => e.typeId === type.id),
          {
            french: locale === 'fr',
            yes: t.yes,
            no: t.no,
            text: (field, value) => valueText(field, value, look),
          },
        ),
      };
    });
}

export interface SkillRow {
  id: string;
  name: string;
  description: string;
  body: string;
  category: string;
}

/** Each skill as the SKILL.md any assistant reads (spec 024). */
export function skillSheets(skills: SkillRow[], locale: Locale): Sheet[] {
  const t = TEXTS[locale];
  const named = uniqueNames();
  return skills.map((skill) => ({
    id: skill.id,
    path: [t.skills],
    name: named(`${safeName(skill.name, t.untitled)}.SKILL.md`),
    text: skillMarkdown(skill),
  }));
}
