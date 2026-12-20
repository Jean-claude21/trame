/** The person chooses one theme for every screen (Nettio D12): light, dark, or the device's. */
export const THEMES = ['light', 'dark', 'auto'] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_COOKIE = 'trame_theme';
export const DEFAULT_THEME: Theme = 'auto';

/** Reads the theme from a cookie header; anything unknown falls back to the default. */
export function themeFromCookie(cookieHeader: string | null | undefined): Theme {
  const match = /(?:^|;\s*)trame_theme=([^;]+)/.exec(cookieHeader ?? '');
  const value = match?.[1];
  return (THEMES as readonly string[]).includes(value ?? '') ? (value as Theme) : DEFAULT_THEME;
}

/**
 * Runs before paint: resolves "auto" against the device so the page never flashes the wrong theme.
 * The stylesheet is dark by default and light under [data-theme=light].
 */
export const THEME_BOOT_SCRIPT = `(function(){var m=document.cookie.match(/(?:^|; )trame_theme=([^;]+)/);var t=m?m[1]:'auto';if(t==='auto'){t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}document.documentElement.dataset.theme=t})()`;
