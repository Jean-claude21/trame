// Fails when code names a use case (constitution II bis, D-021): Trame knows no use case, every one
// is data (collections, fields, views, routines, skills). Comments, tests and messages may use
// examples; code, routes, tables and fixed screens may not. A word still in use waits in
// scripts/generic-debts.json with the spec that removes it, and nowhere else.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Use cases, folded (no accents, lower case): each one is data, never code. */
export const USE_CASES = [
  'bilan',
  'review',
  'tache',
  'task',
  'todo',
  'brief',
  'depense',
  'expense',
  'facture',
  'invoice',
  'passeport',
  'passport',
  'candidature',
  'ordonnance',
  'prescription',
  'assurance',
  'insurance',
  'objectif',
  'goal',
];

const SOURCES = ['apps/server/src', 'apps/web/src', 'features', 'packages'];
const SKIP_DIRS = new Set(['node_modules', 'paraglide', 'messages', 'dist']);
/** Public copy (landing, legal pages) tells a day with examples: it is text, not product code. */
const COPY = ['apps/web/src/landing/', 'apps/web/src/legal/'];
/** Where the services one can connect are listed: their proper names are not Trame's words. */
const NAMES = ['packages/adapters/tool-presets/index.ts', 'packages/design/icons/brands.ts'];
/** These speak a service's own words (its addresses, its calls) and give back Trame's. */
const TRANSLATIONS = 'packages/adapters/follow-';
const CODE = /\.(ts|tsx|mjs|sql)$/;

function files(directory) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return SKIP_DIRS.has(name) ? [] : files(path);
    if (!CODE.test(name) || /\.test\.|routeTree\.gen/.test(name)) return [];
    return [path];
  });
}

const fold = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** The code without its comments (line, block and SQL), lines kept in place. */
function withoutComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
    .replace(/^\s*--.*$/gm, '');
}

export function checkGeneric(root, debts = {}) {
  const problems = [];
  const words = new RegExp(`(?<![a-z])(${USE_CASES.join('|')})s?(?![a-z])`, 'g');
  for (const file of SOURCES.flatMap((s) => files(join(root, s)))) {
    const path = relative(root, file).split(sep).join('/');
    if (COPY.some((c) => path.startsWith(c)) || NAMES.includes(path)) continue;
    if (path.startsWith(TRANSLATIONS)) continue;
    // A logo is named after its service.
    const code = fold(
      withoutComments(readFileSync(file, 'utf8')).replace(/\/logos\/[\w-]+/g, '/logos/'),
    );
    for (const match of code.matchAll(words)) {
      const word = match[1];
      if (debts[word]?.files?.includes(path)) continue;
      const line = code.slice(0, match.index).split('\n').length;
      problems.push(`${path}:${line} names the use case « ${word} »`);
    }
  }
  return problems;
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const debtsFile = join(root, 'scripts/generic-debts.json');
  const debts = existsSync(debtsFile) ? JSON.parse(readFileSync(debtsFile, 'utf8')) : {};
  const problems = checkGeneric(root, debts);
  if (problems.length) {
    console.error(
      `Generic everywhere (constitution II bis): ${problems.length} use case(s) in code.\n` +
        problems.map((p) => `  ${p}`).join('\n'),
    );
    process.exit(1);
  }
  console.log('No use case in code.');
}
