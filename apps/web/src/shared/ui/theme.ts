export function setTheme() {
  const now = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.cookie = `trame_theme=${now}; path=/; max-age=34560000; samesite=lax`;
  document.documentElement.dataset.theme = now;
}
