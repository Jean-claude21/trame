import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ICON_NAMES, themeFromCookie } from './index.ts';

const css = readFileSync(new URL('./styles/trame.css', import.meta.url), 'utf8');

describe('design', () => {
  it('reads the theme cookie and falls back to auto', () => {
    expect(themeFromCookie('a=1; trame_theme=light')).toBe('light');
    expect(themeFromCookie('trame_theme=dark')).toBe('dark');
    expect(themeFromCookie('trame_theme=sepia')).toBe('auto');
    expect(themeFromCookie(undefined)).toBe('auto');
  });

  it("keeps the mockup's indigo accent, not Nettio's yellow", () => {
    expect(css).not.toMatch(/#E8B04B|#F0C46E|#8a5a00/i);
    expect(css).toContain('--acc-fill:#4a50d6');
  });

  it('keeps the light radius scale: 2 px marks, 3 px controls, 4 px containers', () => {
    expect(css).toContain('--r1:2px');
    expect(css).toContain('--r2:3px');
    expect(css).toContain('--r3:4px');
  });

  it('carries the Trame mark', () => {
    expect(ICON_NAMES).toContain('m-trame');
  });

  it('carries no Nettio-only garment icon', () => {
    expect(ICON_NAMES.some((name) => name.startsWith('g-'))).toBe(false);
  });
});
