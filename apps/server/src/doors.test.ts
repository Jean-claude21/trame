import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ACTIONS,
  BY_GESTURE,
  PAGES,
  pageAddress,
  RESERVED,
  RESERVED_OPS,
  shapeOf,
  STRUCTURE_OPS,
  TOOLS,
  WITH_STRUCTURE,
  WRITE_OPS,
} from '@trame/connector';

const FEATURES = join(import.meta.dirname, '../../../features');
/** Every route a feature answers, as its code declares it. */
function routes(): string[] {
  const found = readdirSync(FEATURES, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((d) =>
      readdirSync(join(FEATURES, d.name))
        .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
        .flatMap((f) => [
          ...readFileSync(join(FEATURES, d.name, f), 'utf8').matchAll(
            /\bapp\.(get|post|put|patch|delete)\(\s*['"`](\/v1\/[^'"`]+)/g,
          ),
        ]),
    )
    .map((m) => `${m[1]!.toUpperCase()} ${shapeOf(m[2]!)}`);
  return [...new Set(found)].sort();
}

/**
 * E15: nothing Trame does may be forgotten for the AIs. A new route or operation is given to them
 * (an action, a gesture) or reserved with its reason; this test names what is neither.
 */
describe('every door does everything (spec 081)', () => {
  const given = new Set([
    ...Object.values(ACTIONS).map((a) => shapeOf(a.route)),
    ...Object.keys(BY_GESTURE),
  ]);

  it('gives every route to the AIs, or says why not', () => {
    const all = routes();
    expect(all.length).toBeGreaterThan(90);
    expect(all.filter((r) => !given.has(r) && !(r in RESERVED))).toEqual([]);
    // Nothing named here that no longer exists, nothing both given and reserved.
    expect([...given, ...Object.keys(RESERVED)].filter((r) => !all.includes(r))).toEqual([]);
    expect(Object.keys(RESERVED).filter((r) => given.has(r))).toEqual([]);
  });

  it('gives every operation of a Change, or says why not', () => {
    const source = readFileSync(join(FEATURES, 'entries/operations.ts'), 'utf8');
    const all = [...source.matchAll(/z\.literal\('([a-z]+\.[a-z_]+)'\)/g)].map((m) => m[1]!);
    const known = new Set([...WRITE_OPS, ...STRUCTURE_OPS, ...WITH_STRUCTURE]);
    expect(all.length).toBeGreaterThan(20);
    expect(all.filter((op) => !known.has(op) && !(op in RESERVED_OPS))).toEqual([]);
  });

  it('names gestures that exist, and pages that open', () => {
    const names = new Set<string>([...TOOLS.map((t) => t.name), 'use_tool']);
    expect(Object.values(BY_GESTURE).filter((g) => !names.has(g))).toEqual([]);
    for (const page of Object.keys(PAGES) as (keyof typeof PAGES)[])
      expect(pageAddress('https://t.test', 's1', page)).toMatch(/^https:\/\/t\.test\/\S+$/);
    for (const { page } of Object.values(RESERVED)) if (page) expect(page in PAGES).toBe(true);
  });

  it('asks for a yes before what is final or reaches someone', () => {
    const free = Object.entries(ACTIONS)
      .filter(([, a]) => a.route.startsWith('DELETE') && !a.yes)
      .map(([name]) => name);
    // Each can be done again at once, and deletes nothing the person wrote.
    expect(free).toEqual(['calendar_unfollow', 'look_forget', 'invitation_cancel']);
  });
});
