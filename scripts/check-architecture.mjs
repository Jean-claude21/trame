// Enforces the shape of the code (docs/ARCHITECTURE.md, D-006). Fails the CI when:
//  1. a file imports another feature's internals (deep package path or relative path out of its feature);
//  2. a feature's domain.ts imports anything but neighbouring domain files, zod or @trame/contracts;
//  3. a provider's name appears outside packages/adapters/, apps/server/src/main.ts and syncing.ts, the proof scripts of apps/server/scripts/ the logos of packages/design/icons/ and the legal pages;
//  4. an adapter imports a feature;
//  5. a feature lacks README.md (under 40 lines), index.ts, domain.ts or a package.json exposing only index.ts;
//  6. a migration creates a table without enabling and forcing row level security in the same file.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PROVIDERS = [
  'agent37',
  'e2b',
  'daytona',
  'github',
  'neon',
  'coolify',
  'netlify',
  'vercel',
  'cloudflare',
  'resend',
  'stripe',
  'chariow',
  'sentry',
  'posthog',
  'umami',
  'anthropic',
  'openai',
  'testmail',
  'google',
  'telegram',
];

const CODE = /\.(ts|tsx|mts|js|mjs)$/;
const SKIP_DIRS = new Set(['node_modules', 'dist', '.output', '.tanstack', 'paraglide']);
const IMPORT =
  /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]/g;

function walk(directory) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return SKIP_DIRS.has(name) ? [] : walk(path);
    return CODE.test(name) ? [path] : [];
  });
}

/** Every .sql file under a migrations/ directory. */
function migrations(directory) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return SKIP_DIRS.has(name) ? [] : migrations(path);
    return name.endsWith('.sql') && basename(dirname(path)) === 'migrations' ? [path] : [];
  });
}

const CREATE_TABLE = /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:\w+\.)?"?(\w+)"?/gi;

function imports(source) {
  return [...source.matchAll(IMPORT)].map((m) => m[1] ?? m[2] ?? m[3]);
}

/** Code without comments, so a provider named in an explanation does not count. */
function withoutComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

export function checkArchitecture(root) {
  const problems = [];
  const rel = (path) => relative(root, path).split(sep).join('/');
  const featuresDir = join(root, 'features');
  const features = existsSync(featuresDir)
    ? readdirSync(featuresDir).filter((name) => statSync(join(featuresDir, name)).isDirectory())
    : [];
  const featureOf = (path) => {
    const parts = rel(path).split('/');
    return parts[0] === 'features' && parts.length > 2 ? parts[1] : undefined;
  };

  // 5. Each feature is complete and exposes only its door.
  for (const name of features) {
    const dir = join(featuresDir, name);
    for (const required of ['README.md', 'index.ts', 'domain.ts', 'package.json']) {
      if (!existsSync(join(dir, required))) problems.push(`features/${name}: missing ${required}`);
    }
    const readme = join(dir, 'README.md');
    if (existsSync(readme) && readFileSync(readme, 'utf8').split('\n').length > 40) {
      problems.push(`features/${name}/README.md: over 40 lines`);
    }
    const manifest = join(dir, 'package.json');
    if (existsSync(manifest)) {
      const pkg = JSON.parse(readFileSync(manifest, 'utf8'));
      if (pkg.name !== `@trame/${name}`)
        problems.push(`features/${name}: package name must be @trame/${name}`);
      const exportsField = JSON.stringify(pkg.exports ?? null);
      if (exportsField !== JSON.stringify({ '.': './index.ts' })) {
        problems.push(`features/${name}: package.json must export only {".": "./index.ts"}`);
      }
    }
  }

  const scanned = [
    ...walk(join(root, 'features')),
    ...walk(join(root, 'apps')),
    ...walk(join(root, 'packages')),
  ];

  for (const file of scanned) {
    const path = rel(file);
    const source = readFileSync(file, 'utf8');
    const code = withoutComments(source);
    const ownFeature = featureOf(file);
    const isAdapter = path.startsWith('packages/adapters/');
    const isCompositionRoot =
      path === 'apps/server/src/main.ts' ||
      // The tools a list can go with, plugged in beside main.ts to keep it readable (spec 110).
      path === 'apps/server/src/syncing.ts' ||
      // What main.ts sets up, one file per role (spec 133).
      path.startsWith('apps/server/src/setup/') ||
      path.startsWith('apps/server/scripts/');
    // Tools are shown by their real logo; drawing a logo calls no provider.
    const isLogo = path.startsWith('packages/design/icons/');
    // The law requires the legal pages to name the real hosts and providers; the public pages'
    // words (never their components) say as plainly who handles what (spec 065).
    const isLegal =
      path.startsWith('apps/web/src/legal/') ||
      /^apps\/web\/src\/landing\/(texts|guides)\.(fr|en)\.ts$/.test(path);

    for (const specifier of imports(code)) {
      // 1a. Deep import into another Trame package.
      const deep = /^@trame\/([^/]+)\/(.+)$/.exec(specifier);
      if (deep && features.includes(deep[1])) {
        problems.push(`${path}: imports ${specifier}; use @trame/${deep[1]} (its index.ts)`);
      }
      // 1b. Relative path leaving its own feature, or reaching into features/ from elsewhere.
      if (specifier.startsWith('.')) {
        const target = resolve(dirname(file), specifier);
        const targetFeature = featureOf(target + (CODE.test(target) ? '' : '/x'));
        if (targetFeature && targetFeature !== ownFeature) {
          problems.push(`${path}: reaches into features/${targetFeature} by a relative path`);
        }
      }
      // 4. Adapters stay ignorant of features.
      if (isAdapter) {
        const pkg = /^@trame\/([^/]+)/.exec(specifier)?.[1];
        if (pkg && features.includes(pkg))
          problems.push(`${path}: an adapter imports feature @trame/${pkg}`);
      }
      // 2. A domain is pure.
      if (ownFeature && basename(file) === 'domain.ts') {
        const neighbour =
          specifier.startsWith('./') && /^\.\/domain[\w.-]*$/.test(specifier.replace(/\.ts$/, ''));
        if (!neighbour && specifier !== 'zod' && specifier !== '@trame/contracts') {
          problems.push(`${path}: domain.ts must stay pure, imports ${specifier}`);
        }
      }
    }

    // 3. Provider names live only in adapters and the composition root.
    if (!isAdapter && !isCompositionRoot && !isLogo && !isLegal) {
      for (const provider of PROVIDERS) {
        if (new RegExp(`\\b${provider}\\b`, 'i').test(code)) {
          problems.push(`${path}: names provider "${provider}" outside packages/adapters/`);
        }
      }
    }
  }
  // 6. Row level security on every table, forced so the table owner obeys it too (D-004).
  for (const file of ['features', 'packages'].flatMap((dir) => migrations(join(root, dir)))) {
    const sql = readFileSync(file, 'utf8').replace(/--.*$/gm, '');
    for (const [, table] of sql.matchAll(CREATE_TABLE)) {
      for (const clause of ['enable', 'force']) {
        const rule = new RegExp(
          `alter\\s+table\\s+(?:\\w+\\.)?"?${table}"?\\s+${clause}\\s+row\\s+level\\s+security`,
          'i',
        );
        if (!rule.test(sql))
          problems.push(`${rel(file)}: table ${table} must ${clause} row level security`);
      }
    }
  }
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const problems = checkArchitecture(root);
  if (problems.length > 0) {
    console.error(`Architecture rules broken (docs/ARCHITECTURE.md):\n${problems.join('\n')}`);
    process.exit(1);
  }
  console.log('Architecture rules hold.');
}
