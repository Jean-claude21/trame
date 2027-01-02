import { z } from 'zod';

/** What the export needs of a field (the structure feature's `Field`, read as data). */
export interface Field {
  key: string;
  label: string;
  kind: string;
  long?: boolean;
}

export type Locale = 'fr' | 'en';

/** The export's own words, in the person's language (like the e-mails). */
export const TEXTS = {
  fr: {
    readme: (date: string, spaces: string[]) =>
      `# Export Trame\n\nFait le ${date}.\n\nUn dossier par espace : ${spaces.join(', ')}.\n\n` +
      '- une fiche Markdown par entrée, dans le dossier de sa collection (dans celui de son app quand elle en a une), ou un tableau CSV par collection, selon ton choix ;\n' +
      '- `Fichiers/` : les originaux que Trame a pu lire ;\n' +
      '- `Historique.md` : qui a changé quoi, et par quel canal ;\n' +
      '- `Compétences/` : chaque compétence en SKILL.md ;\n' +
      '- `trame.json` : tout, sans perte (apps, collections et leurs champs, vues, compétences, ' +
      'routines, chaque valeur telle qu’elle est gardée et d’où elle vient) ;\n' +
      '- `mail.json`, si tu as relié une boîte : ce que Trame garde de tes mails (expéditeur, objet, résumé), jamais leur texte.\n\n' +
      'Chaque fiche commence par ses repères (`trame_id`, type, dates). Pour reprendre ces données, ' +
      'dépose ce dossier dans Trame et demande à ton IA de le lire.\n',
    files: 'Fichiers',
    skills: 'Compétences',
    yes: 'oui',
    no: 'non',
    history: 'Historique',
    routines: 'Routines',
    untitled: 'Sans titre',
    created: 'créé le',
    updated: 'modifié le',
    missing: 'Original introuvable ou trop lourd pour l’export',
    states: { proposed: 'proposé', applied: 'appliqué', refused: 'refusé', undone: 'annulé' },
    deleted: 'Compte supprimé',
    copy: 'Copie',
    copyReadme: (space: string, url: string) =>
      `# ${space}\n\nCe dossier est la copie lisible de l’espace « ${space} » de Trame. Une fiche par entrée, dans le dossier de sa collection.\n\nTrame la réécrit chaque jour : ce que tu changes ici ne revient pas dans Trame, et sera remplacé. Pour modifier : ${url}\n`,
  },
  en: {
    readme: (date: string, spaces: string[]) =>
      `# Trame export\n\nMade on ${date}.\n\nOne folder per space: ${spaces.join(', ')}.\n\n` +
      '- one Markdown sheet per entry, in its collection’s folder (inside its app’s when it has one), or one CSV table per collection, as you chose;\n' +
      '- `Files/`: the originals Trame could read;\n' +
      '- `History.md`: who changed what, and through what;\n' +
      '- `Skills/`: each skill as a SKILL.md;\n' +
      '- `trame.json`: everything, lossless (apps, collections and their fields, views, skills, ' +
      'routines, each value as kept and where it comes from);\n' +
      '- `mail.json`, if you connected a mailbox: what Trame keeps of your e-mails (sender, subject, summary), never their text.\n\n' +
      'Each sheet starts with its markers (`trame_id`, type, dates). To take this data over, drop ' +
      'this folder into Trame and ask your AI to read it.\n',
    files: 'Files',
    skills: 'Skills',
    yes: 'yes',
    no: 'no',
    history: 'History',
    routines: 'Routines',
    untitled: 'Untitled',
    created: 'created',
    updated: 'updated',
    missing: 'Original missing or too large for the export',
    states: { proposed: 'proposed', applied: 'applied', refused: 'refused', undone: 'undone' },
    deleted: 'Deleted account',
    copy: 'Copy',
    copyReadme: (space: string, url: string) =>
      `# ${space}\n\nThis folder is the readable copy of the space “${space}” of Trame. One sheet per entry, in its collection’s folder.\n\nTrame writes it again each day: what you change here does not go back to Trame, and will be replaced. To edit: ${url}\n`,
  },
} as const;

export const ExportFormat = z.enum(['md', 'csv', 'both']);
export type ExportFormat = z.infer<typeof ExportFormat>;

/** What to export (spec 128): all of it, a space, or some of its lists, each in its format. */
export interface ExportChoice {
  space: string | null;
  format: ExportFormat;
  lists: Map<string, ExportFormat> | null;
  /** With the skills, the routines, the history and the copy without loss. */
  rest: boolean;
}
export const WHOLE: ExportChoice = { space: null, format: 'md', lists: null, rest: true };

const List = z
  .string()
  .transform((s) => s.split(':'))
  .pipe(z.tuple([z.uuid(), ExportFormat]));
/** The address's words: `?space=…&as=csv` or `?space=…&lists=<list>:csv,<list>:both&rest=1`. */
export const ExportQuery = z
  .object({
    space: z.uuid().optional(),
    as: ExportFormat.default('md'),
    lists: z
      .string()
      .transform((s) => s.split(','))
      .pipe(z.array(List).min(1).max(300))
      .optional(),
    rest: z.enum(['0', '1']).optional(),
  })
  // A list belongs to a space.
  .refine((q) => !q.lists || q.space)
  .transform((q): ExportChoice => ({
    space: q.space ?? null,
    format: q.as,
    lists: q.lists ? new Map(q.lists) : null,
    rest: q.rest ? q.rest === '1' : !q.lists,
  }));

/** A name safe as a file or folder name on every system: no separators, no control characters. */
export function safeName(name: string, fallback: string): string {
  const clean = name
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 80);
  return clean || fallback;
}

/** Gives every name its own place: « Facture », « Facture (2) »…; the extension is kept. */
export function uniqueNames(): (name: string) => string {
  const seen = new Set<string>();
  return (name) => {
    const dot = name.lastIndexOf('.');
    const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
    let candidate = name;
    for (let n = 2; seen.has(candidate.toLowerCase()); n++) candidate = `${stem} (${n})${ext}`;
    seen.add(candidate.toLowerCase());
    return candidate;
  };
}

export interface Lookups {
  /** Title of an entry by id, for links. */
  entryTitle: (id: string) => string | undefined;
  /** A member's name (spec 037). */
  personName: (id: string) => string | undefined;
  /** Where a file is, for file fields: its path in the export, or its name and its address. */
  filePath: (id: string) => string | { name: string; url: string } | undefined;
  /** A checkbox in the reader's words. */
  bool?: (value: boolean) => string;
}

/** One value as Markdown text. */
export function valueText(field: Field | undefined, value: unknown, look: Lookups): string {
  if (value === null || value === undefined || value === '') return '';
  if (Array.isArray(value))
    return value
      .map((v) => valueText(field, v, look))
      .filter(Boolean)
      .join(', ');
  if (typeof value === 'object') {
    const o = value as Record<string, unknown>;
    if (typeof o.amount === 'string') return `${o.amount} ${String(o.currency ?? '')}`.trim();
    if (typeof o.file === 'string') {
      const at = look.filePath(o.file);
      const role = typeof o.role === 'string' && o.role ? ` (${o.role})` : '';
      if (!at) return '';
      const [name, address] =
        typeof at === 'string' ? [at.split('/').pop(), encodeURI(at)] : [at.name, at.url];
      return `${address ? `[${name}](${address})` : name}${role}`;
    }
    if (typeof o.entry === 'string') return look.entryTitle(o.entry) ?? '';
    return JSON.stringify(value);
  }
  if (typeof value === 'boolean') return look.bool ? look.bool(value) : String(value);
  if (field?.kind === 'person' && typeof value === 'string') return look.personName(value) ?? value;
  if (field?.kind === 'link' && typeof value === 'string') return look.entryTitle(value) ?? '';
  return String(value);
}

const yaml = (s: string) => JSON.stringify(s);

/** One entry as a Markdown sheet: markers first, then each filled field, then the long texts. */
export function entryMarkdown(
  entry: {
    id: string;
    values: Record<string, unknown>;
    createdAt: string;
    updatedAt: string;
  },
  type: { name: string; fields: Field[] } | null,
  app: string | null,
  look: Lookups,
  locale: Locale,
): string {
  const t = TEXTS[locale];
  const title = typeof entry.values.title === 'string' ? entry.values.title : '';
  const head = [
    '---',
    `trame_id: ${entry.id}`,
    ...(type ? [`type: ${yaml(type.name)}`] : []),
    ...(app ? [`app: ${yaml(app)}`] : []),
    `created: ${entry.createdAt}`,
    `updated: ${entry.updatedAt}`,
    '---',
    '',
  ];
  if (!type) {
    const text = typeof entry.values.text === 'string' ? entry.values.text : '';
    return [...head, text, ''].join('\n');
  }
  const lines = [`# ${title || t.untitled}`, ''];
  const long: string[] = [];
  for (const field of type.fields) {
    if (field.key === 'title') continue;
    const text = valueText(field, entry.values[field.key], look);
    if (!text) continue;
    if (field.kind === 'text' && field.long) long.push(`## ${field.label}`, '', text, '');
    else lines.push(`- **${field.label}** : ${text}`);
  }
  // Values kept from a field since removed: never lost in the export.
  const known = new Set(type.fields.map((f) => f.key));
  for (const [key, value] of Object.entries(entry.values)) {
    if (known.has(key) || key === 'title') continue;
    const text = valueText(undefined, value, look);
    if (text) lines.push(`- **${key}** : ${text}`);
  }
  return [...head, ...lines, '', ...long].join('\n').replace(/\n{3,}/g, '\n\n');
}

/** A skill as a SKILL.md: its name and when to use it in a front matter, then its Markdown. */
export function skillMarkdown(skill: {
  name: string;
  description: string;
  body: string;
  category: string;
}): string {
  return [
    '---',
    `name: ${yaml(skill.name)}`,
    `description: ${yaml(skill.description.replace(/\s*\n\s*/g, ' '))}`,
    ...(skill.category ? [`category: ${yaml(skill.category)}`] : []),
    '---',
    '',
    skill.body.trim(),
    '',
  ].join('\n');
}
