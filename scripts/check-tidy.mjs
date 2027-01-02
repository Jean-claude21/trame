// Keeps the code tidy (spec 132, docs/ARCHITECTURE.md section 4). Fails the CI when:
//  1. a file of the console stands outside its folders (features/<need>/, shared/, and the few others);
//  2. a need of the console is entered by anything but its index.ts;
//  3. shared/ uses a need, or two needs use each other, directly or through others;
//  4. a file goes over 500 lines. Those already over are in long-files.json: they may only shrink.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = 'apps/web/src/';
const FOLDERS = new Set(
  'account features landing legal paraglide render routes shared routeTree.gen.ts router.tsx server.ts'.split(
    ' ',
  ),
);
export const LIMIT = 500;
const SIZED = /\.(ts|tsx|mjs|css)$/;
const SKIP = new Set(['node_modules', 'dist', 'paraglide', '.output', '.tanstack', 'target']);
const GENERATED = /\.gen\.ts$/;
const IMPORT =
  /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]/g;

const walk = (dir) =>
  !existsSync(dir)
    ? []
    : readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return SKIP.has(name) ? [] : walk(path);
        return SIZED.test(name) && !GENERATED.test(name) ? [path] : [];
      });

const needOf = (path) => new RegExp(`^${WEB}features/([^/]+)/`).exec(path)?.[1];

/** The needs that come back to themselves by following who uses whom. */
function loops(uses) {
  const reached = (from) => {
    const seen = new Set();
    const next = [...(uses.get(from) ?? [])];
    while (next.length) {
      const need = next.pop();
      if (seen.has(need)) continue;
      seen.add(need);
      next.push(...(uses.get(need) ?? []));
    }
    return seen;
  };
  return [...uses.keys()].filter((need) => reached(need).has(need)).sort();
}

export function checkTidy(root, longFiles = {}) {
  const problems = [];
  const rel = (path) => relative(root, path).split(sep).join('/');
  const uses = new Map();

  const web = join(root, WEB);
  for (const name of existsSync(web) ? readdirSync(web) : []) {
    if (!FOLDERS.has(name))
      problems.push(`${WEB}${name}: has no place here; see features/ and shared/`);
  }
  for (const file of walk(join(root, WEB))) {
    const path = rel(file);
    if (!/\.tsx?$/.test(path)) continue;
    const own = needOf(path);
    for (const [, from, lazy, bare] of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      const said = from ?? lazy ?? bare;
      const target = said.startsWith('@/')
        ? WEB + said.slice(2)
        : said.startsWith('.')
          ? rel(resolve(dirname(file), said))
          : '';
      const need = needOf(target);
      if (!need || need === own) continue;
      if (target !== `${WEB}features/${need}/index.ts`)
        problems.push(`${path}: enters ${need} by ${said}; use its index.ts`);
      if (path.startsWith(`${WEB}shared/`)) problems.push(`${path}: shared/ uses the need ${need}`);
      if (own) uses.set(own, (uses.get(own) ?? new Set()).add(need));
    }
  }
  const turning = loops(uses);
  if (turning.length) problems.push(`the needs ${turning.join(', ')} use each other in a loop`);

  const long = new Map();
  for (const dir of ['apps', 'features', 'packages', 'scripts'])
    for (const file of walk(join(root, dir))) {
      const lines = readFileSync(file, 'utf8').trimEnd().split('\n').length;
      if (lines > LIMIT) long.set(rel(file), lines);
    }
  for (const [path, lines] of long) {
    const allowed = longFiles[path];
    if (!allowed) problems.push(`${path}: ${lines} lines, over ${LIMIT}; split it by role`);
    else if (lines > allowed) problems.push(`${path}: ${lines} lines, it had ${allowed}; split it`);
  }
  for (const path of Object.keys(longFiles))
    if (!long.has(path)) problems.push(`scripts/long-files.json: ${path} is short now, remove it`);
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const here = dirname(fileURLToPath(import.meta.url));
  const longFiles = JSON.parse(readFileSync(join(here, 'long-files.json'), 'utf8'));
  const problems = checkTidy(resolve(here, '..'), longFiles);
  if (problems.length > 0) {
    console.error(`The code is not tidy (docs/ARCHITECTURE.md):\n${problems.join('\n')}`);
    process.exit(1);
  }
  console.log('The code is tidy.');
}
