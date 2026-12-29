/**
 * Files (D5, ARCHITECTURE §6): the original lives in the Drive of the person who dropped it; Trame
 * keeps the reference, the fingerprint (no duplicate in a space), the read text and the versions.
 * A file carries no business value: numbers, dates and amounts stay in the entries.
 */

/** The largest original Trame accepts in one drop. */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
/** Read text kept for search, at most. */
export const MAX_TEXT = 200_000;

/** Where an original goes in the Drive: My Drive › Trame › <App>. */
export function folderPath(appName: string | null): string[] {
  return appName ? ['Trame', appName] : ['Trame'];
}

/** A file name as the person gave it, without any folder part, kept short. */
export function cleanName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  // Control characters never belong in a file name shown to people.
  // eslint-disable-next-line no-control-regex
  const trimmed = base.replace(/[\u0000-\u001f]/g, '').trim();
  return (trimmed || 'file').slice(0, 200);
}

const TEXTUAL = /^(text\/|application\/(json|xml|csv|x-yaml|yaml|markdown))/;
const TEXT_NAMES = /\.(txt|md|markdown|csv|tsv|json|xml|ya?ml|log)$/i;

/** Whether the bytes are text Trame reads as is. */
export function isTextual(mime: string, name: string): boolean {
  return TEXTUAL.test(mime) || TEXT_NAMES.test(name);
}

export function isPdf(mime: string, name: string): boolean {
  return mime === 'application/pdf' || /\.pdf$/i.test(name);
}

/**
 * How the console may show an original in the page. Anything that could run code (HTML, SVG,
 * scripts) is only ever downloaded, never shown inline.
 */
const INLINE = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif',
  'application/pdf',
  'text/plain',
  // Sound and video play in the page (spec 035).
  'audio/mpeg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/flac',
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/quicktime',
]);
export function showsInline(mime: string): boolean {
  return INLINE.has(mime);
}

/**
 * The part of an original a player asks for (`Range: bytes=…`), to move inside a sound or a video.
 * Null when the whole is asked; undefined when the part does not exist.
 */
export function rangeOf(
  header: string | undefined,
  size: number,
): { from: number; to: number } | null | undefined {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!m || (!m[1] && !m[2])) return null;
  const from = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const to = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return from < size && from <= to ? { from, to } : undefined;
}

export function isImage(mime: string): boolean {
  return INLINE.has(mime) && mime.startsWith('image/');
}

/** Text as kept: whitespace runs collapsed, cut at the limit. */
export function keptText(text: string): string {
  // Postgres text cannot hold NUL, which PDF extraction sometimes yields.
  // eslint-disable-next-line no-control-regex
  const clean = text.replace(/\u0000/g, '');
  return clean
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_TEXT);
}

/** A version left behind when a new one is dropped. */
export interface FileVersion {
  name: string;
  size: number;
  sha256: string;
  at: string;
}
