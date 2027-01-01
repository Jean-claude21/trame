import { createHash } from 'node:crypto';

/** The same original always makes the same entry, even when a run was cut in the middle. */
export function entryIdFor(follow: string, item: string): string {
  const h = createHash('sha256').update(`${follow} ${item}`).digest('hex');
  const variant = ((parseInt(h[16]!, 16) & 3) | 8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
