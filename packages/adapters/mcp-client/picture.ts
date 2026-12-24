import { guardedFetch } from './address.ts';

/** What the bytes are, read in them: what a site says of them is not trusted. */
export function pictureKind(b: Uint8Array): string | null {
  const at = (from: number, text: string) =>
    [...text].every((c, i) => b[from + i] === c.charCodeAt(0));
  if (b[0] === 0x89 && at(1, 'PNG')) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (at(0, 'GIF8')) return 'image/gif';
  if (at(0, 'RIFF') && at(8, 'WEBP')) return 'image/webp';
  if (at(4, 'ftypavif')) return 'image/avif';
  return null;
}

/** Opens a picture at a public https address; anything else gives null. */
export function pictureOpener(options: { local?: boolean } = {}) {
  const fetchFn = guardedFetch(options);
  return async (address: string) => {
    const response = await fetchFn(address, {
      signal: AbortSignal.timeout(12_000),
      headers: { accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif' },
    });
    if (!response.ok) {
      await response.body?.cancel();
      return null;
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    const mime = pictureKind(bytes);
    return mime ? { bytes, mime } : null;
  };
}
