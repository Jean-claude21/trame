import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ICON_NAMES, themeFromCookie } from './index.ts';

const css = readFileSync(new URL('./styles/trame/base.css', import.meta.url), 'utf8');

describe('design', () => {
  it('reads the theme cookie and falls back to auto', () => {
    expect(themeFromCookie('a=1; trame_theme=light')).toBe('light');
    expect(themeFromCookie('trame_theme=dark')).toBe('dark');
    expect(themeFromCookie('trame_theme=sepia')).toBe('auto');
    expect(themeFromCookie(undefined)).toBe('auto');
  });

  it('keeps the corners and letters of the validated mockup', () => {
    expect(css).toContain('--r1:8px;--r2:14px;--r3:24px;--r4:32px;--pill:99px');
    expect(css).toContain('--head:"Gabarito"');
  });

  it.each([
    ['dark', css.slice(css.indexOf(':root{'), css.indexOf('[data-theme=light]{'))],
    ['light', css.slice(css.indexOf('[data-theme=light]{'), css.indexOf('*{box-sizing'))],
  ])('reads at AA in %s', (_, block) => {
    const token = (name: string) => {
      const hex = new RegExp(`--${name}:#([0-9a-f]{6}|[0-9a-f]{3});`).exec(block)?.[1];
      // What the light theme does not say, it takes from the first one.
      const found = hex ?? new RegExp(`--${name}:#([0-9a-f]{6}|[0-9a-f]{3});`).exec(css)![1]!;
      const full = found.length === 3 ? [...found].map((c) => c + c).join('') : found;
      const [r, g, b] = [0, 2, 4].map((at) => {
        const v = parseInt(full.slice(at, at + 2), 16) / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const ratio = (a: string, b: string) => {
      const [low, high] = [token(a), token(b)].sort((x, y) => x - y);
      return (high! + 0.05) / (low! + 0.05);
    };
    const pairs = [
      ...['bg', 'panel', 'card', 'popover'].flatMap((under) =>
        ['text', 'text-2', 'text-3', 'acc-ink', 'green', 'red', 'blue', 'orange', 'violet'].map(
          (over) => [over, under] as const,
        ),
      ),
      ...['butter', 'peach', 'mint', 'pink', 'sky', 'lav'].map((under) => ['text', under] as const),
      ['on-acc', 'acc-fill'] as const,
      ['on-sun', 'sun'] as const,
    ];
    const faint = pairs.filter(([over, under]) => ratio(over, under) < 4.5);
    expect(faint.map(([o, u]) => `${o} on ${u}: ${ratio(o, u).toFixed(2)}`)).toEqual([]);
  });

  it('carries the Trame mark', () => {
    expect(ICON_NAMES).toContain('m-trame');
  });

  it('carries no Nettio-only garment icon', () => {
    expect(ICON_NAMES.some((name) => name.startsWith('g-'))).toBe(false);
  });
});
