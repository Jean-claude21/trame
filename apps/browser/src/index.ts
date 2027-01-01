import type { startBox as start } from './box.ts';
export { writePass, type Pass } from './guard.ts';

/** The program itself, read only by who starts one here: it brings a browser with it. */
export const startBox: typeof start = async (options) =>
  (await import('./box.ts')).startBox(options);
