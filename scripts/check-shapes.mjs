// Fails when the console handles a shape or a written format outside the one place that lists it
// (spec 057): shapes in features/drawings/VisualBlock.tsx, formats in packages/render and render/fences.tsx.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RULES = [
  {
    where: ['apps/web/src'],
    but: ['apps/web/src/features/drawings/VisualBlock.tsx'],
    // A shape known by its name: what it can do is asked of `shapeOf`.
    found: /\bvisual\.kind\s*[!=]==?\s*['"]|\bcase\s+['"](?:structure|question|images|entries)['"]/,
    say: 'ask shapeOf(visual) instead of naming the shape',
  },
  {
    where: ['apps/web/src', 'apps/server/src', 'features', 'packages'],
    but: [
      'packages/render/',
      'apps/web/src/render/fences.tsx',
      'packages/contracts/visual.before.ts',
    ],
    found: /['"`](?:mermaid|math|latex|katex)['"`]/,
    say: 'a written format is a piece of packages/render',
  },
];

const SKIP = new Set(['node_modules', 'paraglide', 'dist']);
const files = (dir) =>
  !existsSync(dir)
    ? []
    : readdirSync(dir, { withFileTypes: true }).flatMap((f) => {
        if (f.isDirectory()) return SKIP.has(f.name) ? [] : files(join(dir, f.name));
        return /\.tsx?$/.test(f.name) && !/\.test\./.test(f.name) ? [join(dir, f.name)] : [];
      });

export function checkShapes(root) {
  return RULES.flatMap(({ where, but, found, say }) =>
    where.flatMap((dir) =>
      files(resolve(root, dir)).flatMap((path) => {
        const name = relative(root, path).split(sep).join('/');
        if (but.some((b) => name.startsWith(b))) return [];
        return readFileSync(path, 'utf8')
          .split('\n')
          .flatMap((line, i) => (found.test(line) ? [`${name}:${i + 1} ${say}`] : []));
      }),
    ),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = checkShapes(resolve(import.meta.dirname, '..'));
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log('Every shape and format in its one place.');
}
