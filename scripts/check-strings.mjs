// Fails when a screen shows text that does not come from packages/i18n/messages (constitution VI).
// It looks at JSX text between tags and at the attributes a person reads or hears. Punctuation,
// symbols and numbers pass; words do not, except the brand name. Ported from Trame v2 (D-013).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ALLOWED = new Set(['Trame']);
const MACHINE_ROUTES = new Set(['apps/web/src/routes/health.tsx']);
const VISIBLE_ATTRIBUTES = ['title', 'alt', 'placeholder', 'aria-label', 'aria-description'];
const LETTERS = /\p{L}{2,}/u;

function files(directory) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory())
      return name === 'paraglide' || name === 'node_modules' ? [] : files(path);
    return path.endsWith('.tsx') && !path.endsWith('.test.tsx') ? [path] : [];
  });
}

function hasWords(text) {
  const rest = text
    .split(/\s+/)
    .filter((word) => !ALLOWED.has(word))
    .join(' ');
  return LETTERS.test(rest);
}

const lineOf = (source, index) => source.slice(0, index).split('\n').length;

export function checkStrings(root) {
  const featureUis = existsSync(join(root, 'features'))
    ? readdirSync(join(root, 'features')).map((name) => join(root, 'features', name, 'ui'))
    : [];
  const problems = [];
  for (const file of [join(root, 'apps/web/src'), ...featureUis].flatMap(files)) {
    const path = relative(root, file).split(sep).join('/');
    if (MACHINE_ROUTES.has(path)) continue;
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(/(?<!=)>([^<>{}]+)(?=[<{])/g)) {
      const text = match[1].trim();
      if (!text || !hasWords(text)) continue;
      if (/[;=()]|=>|\b(const|return|type|import)\b/.test(text)) continue;
      problems.push(`${path}:${lineOf(source, match.index)} text "${text}"`);
    }
    for (const attribute of VISIBLE_ATTRIBUTES) {
      for (const match of source.matchAll(new RegExp(`\\b${attribute}="([^"]*)"`, 'g'))) {
        if (hasWords(match[1]))
          problems.push(`${path}:${lineOf(source, match.index)} ${attribute}="${match[1]}"`);
      }
    }
  }
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = checkStrings(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
  if (problems.length > 0) {
    console.error(`Visible text must come from packages/i18n/messages:\n${problems.join('\n')}`);
    process.exit(1);
  }
  console.log('No hard-coded visible text.');
}
