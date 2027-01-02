import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkArchitecture } from './check-architecture.mjs';
import { checkShapes } from './check-shapes.mjs';
import { checkStrings } from './check-strings.mjs';
import { checkTidy } from './check-tidy.mjs';

let roots = [];

/** A throwaway repository: { 'path/file': 'content' }. */
function repo(files) {
  const root = mkdtempSync(join(tmpdir(), 'trame-guard-'));
  roots.push(root);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

/** A complete, well-formed feature. */
function feature(name, extra = {}) {
  return {
    [`features/${name}/README.md`]: `# ${name}\n`,
    [`features/${name}/package.json`]: JSON.stringify({
      name: `@trame/${name}`,
      exports: { '.': './index.ts' },
    }),
    [`features/${name}/index.ts`]: `export * from './domain.ts';\n`,
    [`features/${name}/domain.ts`]: `export const ${name}Ready = true;\n`,
    ...extra,
  };
}

afterEach(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
  roots = [];
});

describe('checkArchitecture', () => {
  it('accepts well-formed features that use each other by their door', () => {
    const root = repo({
      ...feature('specs'),
      ...feature('releases', {
        'features/releases/application.ts': `import { specsReady } from '@trame/specs';\nexport const x = specsReady;\n`,
      }),
    });
    expect(checkArchitecture(root)).toEqual([]);
  });

  it('refuses a deep import into another feature (C4)', () => {
    const root = repo({
      ...feature('specs'),
      ...feature('releases', {
        'features/releases/application.ts': `import { specsReady } from '@trame/specs/domain.ts';\n`,
      }),
    });
    expect(checkArchitecture(root).join('\n')).toMatch(/imports @trame\/specs\/domain\.ts/);
  });

  it('refuses a relative path into another feature (C4)', () => {
    const root = repo({
      ...feature('specs'),
      ...feature('releases', {
        'features/releases/application.ts': `import { specsReady } from '../specs/domain.ts';\n`,
      }),
    });
    expect(checkArchitecture(root).join('\n')).toMatch(/reaches into features\/specs/);
  });

  it('refuses a provider name in a feature (C5) but not in a comment or an adapter', () => {
    const root = repo({
      ...feature('git', {
        'features/git/application.ts': `// Works with any host, GitHub included.\nexport const host = 'github';\n`,
      }),
      'packages/adapters/github/index.ts': `export const name = 'github';\n`,
      'apps/server/src/main.ts': `const host = 'github';\n`,
    });
    const problems = checkArchitecture(root);
    expect(problems).toEqual([
      'features/git/application.ts: names provider "github" outside packages/adapters/',
    ]);
  });

  it('refuses an impure domain (C6)', () => {
    const root = repo(
      feature('specs', {
        'features/specs/domain.ts': `import pg from 'pg';\nimport { z } from 'zod';\nimport { rule } from './domain-rules.ts';\nexport const x = [pg, z, rule];\n`,
        'features/specs/domain-rules.ts': `export const rule = 1;\n`,
      }),
    );
    expect(checkArchitecture(root)).toEqual([
      'features/specs/domain.ts: domain.ts must stay pure, imports pg',
    ]);
  });

  it('refuses an incomplete feature or a wide door (C7)', () => {
    const root = repo({
      'features/loops/README.md': `# loops\n`,
      'features/loops/package.json': JSON.stringify({
        name: '@trame/loops',
        exports: { '.': './index.ts', './*': './*' },
      }),
      'features/loops/index.ts': `export const x = 1;\n`,
    });
    const problems = checkArchitecture(root).join('\n');
    expect(problems).toMatch(/features\/loops: missing domain\.ts/);
    expect(problems).toMatch(/must export only/);
  });

  it('refuses an adapter that imports a feature', () => {
    const root = repo({
      ...feature('specs'),
      'packages/adapters/github/index.ts': `import { specsReady } from '@trame/specs';\nexport const y = specsReady;\n`,
    });
    expect(checkArchitecture(root).join('\n')).toMatch(/an adapter imports feature @trame\/specs/);
  });
  it('refuses a table without forced row level security', () => {
    const root = repo({
      'features/specs/migrations/0001_specs.sql':
        'create table specs (id uuid);\nalter table specs enable row level security;\n',
      'packages/platform/migrations/0001_platform.sql':
        'create table if not exists journal (id int);\nalter table journal enable row level security;\nalter table journal force row level security;\n',
    });
    const problems = checkArchitecture(root).join('\n');
    expect(problems).toMatch(/table specs must force row level security/);
    expect(problems).not.toMatch(/journal/);
  });
});

describe('checkStrings', () => {
  it('refuses visible text written in a screen (C8)', () => {
    const root = repo({
      'apps/web/src/routes/index.tsx': `export const A = () => <p>Bonjour tout le monde</p>;\n`,
      'features/specs/ui/List.tsx': `export const B = () => <img alt="Liste des specs" />;\n`,
    });
    const problems = checkStrings(root).join('\n');
    expect(problems).toMatch(/apps\/web\/src\/routes\/index\.tsx:1 text "Bonjour tout le monde"/);
    expect(problems).toMatch(/features\/specs\/ui\/List\.tsx:1 alt="Liste des specs"/);
  });

  it('accepts messages, symbols, numbers and the brand', () => {
    const root = repo({
      'apps/web/src/routes/index.tsx': `export const A = () => <p>{m.hello()} · 3 <b>Trame</b></p>;\n`,
    });
    expect(checkStrings(root)).toEqual([]);
  });
});

describe('checkShapes', () => {
  it('refuses a shape or a format handled outside its one place (spec 057)', () => {
    const root = repo({
      'apps/web/src/features/drawings/VisualBlock.tsx': `if (visual.kind === 'chart') draw();\n`,
      'apps/web/src/console/Else.tsx': `if (visual.kind === 'chart') draw();\n`,
      'features/assistant/say.ts': `const lang = 'mermaid';\n`,
      'packages/render/mermaid.ts': `const lang = 'mermaid';\n`,
    });
    const problems = checkShapes(root);
    expect(problems).toHaveLength(2);
    expect(problems.join('\n')).toMatch(/Else\.tsx:1[\s\S]*say\.ts:1/);
  });
});

describe('checkTidy', () => {
  const need = (name, uses = '') => ({
    [`apps/web/src/features/${name}/index.ts`]: `export { ${name} } from './${name}.ts';\n`,
    [`apps/web/src/features/${name}/${name}.ts`]: `${uses}export const ${name} = 1;\n`,
  });

  it('accepts needs that use each other by their door, and what is shared', () => {
    const root = repo({
      ...need('mail', `import { files } from '@/features/files/index.ts';\n`),
      ...need('files', `import { day } from '@/shared/words/time.ts';\n`),
      'apps/web/src/shared/words/time.ts': `export const day = 1;\n`,
    });
    expect(checkTidy(root)).toEqual([]);
  });

  it('refuses a side door, a loop, a need used by shared and a file without a place (spec 132)', () => {
    const root = repo({
      ...need('mail', `import { files } from '../files/files.ts';\n`),
      ...need('files', `import { talk } from '@/features/talk/index.ts';\n`),
      ...need('talk', `import { mail } from '@/features/mail/index.ts';\n`),
      'apps/web/src/shared/ui/Sure.tsx': `const late = import('@/features/talk/index.ts');\n`,
      'apps/web/src/console/Else.tsx': `export const x = 1;\n`,
    });
    const said = checkTidy(root).join('\n');
    expect(said).toMatch(/src\/console: has no place/);
    expect(said).toMatch(/mail\.ts: enters files by/);
    expect(said).toMatch(/shared\/ uses the need talk/);
    expect(said).toMatch(/needs files, mail, talk use each other/);
  });

  it('refuses files that wait for each other to load, not those that share types (spec 133)', () => {
    const root = repo({
      'features/specs/a.ts': `import { type B, b } from './b.ts';\nexport const a = b;\n`,
      'features/specs/b.ts': `import { a } from './a.ts';\nexport const b = a;\nexport type B = 1;\n`,
      'features/specs/c.ts': `import { d } from './d.ts';\nexport type C = typeof d;\n`,
      'features/specs/d.ts': `import { type C } from './c.ts';\nimport type { C as E } from './c.ts';\nexport const d = 1;\n`,
    });
    expect(checkTidy(root)).toEqual([
      'features/specs/a.ts, features/specs/b.ts: these files import each other in a circle',
    ]);
  });

  it('refuses a file over 500 lines, lets the known ones only shrink (spec 132)', () => {
    const lines = (n) => `export const a = 1;\n`.repeat(n);
    const root = repo({
      'features/specs/new.ts': lines(501),
      'features/specs/known.ts': lines(600),
      'features/specs/grown.ts': lines(700),
      'features/specs/cut.ts': lines(500),
    });
    const said = checkTidy(root, {
      'features/specs/known.ts': 600,
      'features/specs/grown.ts': 650,
      'features/specs/cut.ts': 800,
    });
    expect(said).toHaveLength(3);
    expect(said.join('\n')).toMatch(
      /new\.ts: 501[\s\S]*grown\.ts: 700|grown\.ts: 700[\s\S]*new\.ts: 501/,
    );
    expect(said.join('\n')).toMatch(/cut\.ts is short now/);
  });
});
