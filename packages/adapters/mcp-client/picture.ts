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

const MAX_PAGE = 600_000;
/** Opens a public https page, and reads its first part: what a page says of itself is at its top. */
export function pageOpener(options: { local?: boolean } = {}) {
  const fetchFn = guardedFetch(options);
  return async (address: string) => {
    const response = await fetchFn(address, {
      signal: AbortSignal.timeout(8_000),
      headers: {
        accept: 'text/html,application/xhtml+xml',
        'accept-language': 'fr,en;q=0.8',
        'user-agent': 'Mozilla/5.0 (compatible; TrameLinkPreview/1.0)',
      },
    });
    const type = response.headers.get('content-type') ?? '';
    if (!response.ok || !/html/i.test(type) || !response.body) {
      await response.body?.cancel();
      return null;
    }
    const parts: Uint8Array[] = [];
    let size = 0;
    const reader = response.body.getReader();
    while (size < MAX_PAGE) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      size += value.byteLength;
    }
    await reader.cancel().catch(() => undefined);
    const bytes = Buffer.concat(parts);
    const said =
      /charset=["']?([\w-]+)/i.exec(type)?.[1] ??
      /<meta[^>]+charset=["']?([\w-]+)/i.exec(bytes.subarray(0, 2048).toString('latin1'))?.[1];
    let html: string;
    try {
      html = new TextDecoder(said ?? 'utf-8').decode(bytes);
    } catch {
      html = new TextDecoder().decode(bytes);
    }
    return { html, address: response.url || address };
  };
}
