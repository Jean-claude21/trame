import { z } from 'zod';

export const MAX_ADDRESSES = 12;
/** Pages a space may have read in a day: far above what people paste, below what a machine would. */
export const DAY_LIMIT = 400;

export const PreviewsInput = z.object({
  addresses: z.array(z.string().min(1).max(500)).min(1).max(MAX_ADDRESSES),
  /** Reads the pages again. */
  again: z.boolean().default(false),
});

export interface Preview {
  /** The address as the entry holds it. */
  address: string;
  title: string;
  description: string;
  site: string;
  /** What names its picture (`/previews/<this>/picture`), or null. */
  picture: string | null;
}

/** A web address in its full form, or null: http and https only, a real host name. */
export function fullAddress(said: string): string | null {
  try {
    const url = new URL(/^https?:\/\//i.test(said) ? said : `https://${said.trim()}`);
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) return null;
    if (url.username || url.password) return null;
    // Nothing is read in clear: the page is asked for over https.
    url.protocol = 'https:';
    url.hash = '';
    return url.href;
  } catch {
    return null;
  }
}

const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  hellip: '…',
  ndash: '–',
  mdash: '—',
  rsquo: '’',
  lsquo: '‘',
  laquo: '«',
  raquo: '»',
  eacute: 'é',
  egrave: 'è',
  agrave: 'à',
};
const point = (n: number, whole: string) =>
  n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : whole;
const words = (text: string, most: number) =>
  text
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, name: string) =>
      name[0] !== '#'
        ? (NAMED[name.toLowerCase()] ?? whole)
        : point(/^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1)), whole),
    )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, most);

/** What a page says of itself, for a card: its shared title and picture first, else its own title. */
export function pageCard(html: string, address: string): Omit<Preview, 'address'> {
  const said = new Map<string, string>();
  for (const [tag] of html.matchAll(/<meta\s[^>]{1,4000}>/gi)) {
    const parts = new Map(
      [...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)].map((p) => [
        p[1]!.toLowerCase(),
        p[2] ?? p[3] ?? p[4] ?? '',
      ]),
    );
    const name = (parts.get('property') ?? parts.get('name') ?? '').toLowerCase();
    const content = parts.get('content');
    if (name && content && !said.has(name)) said.set(name, content);
  }
  const first = (...names: string[]) => names.map((n) => said.get(n)).find(Boolean) ?? '';
  const own = /<title[^>]*>([^<]{1,2000})/i.exec(html)?.[1] ?? '';
  let picture: string | null = null;
  try {
    const at = first('og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src');
    const url = at ? new URL(words(at, 2000), address) : null;
    if (url && /^https?:$/.test(url.protocol)) {
      url.protocol = 'https:';
      picture = url.href;
    }
  } catch {
    // An address that cannot be read is no picture.
  }
  return {
    title: words(first('og:title', 'twitter:title') || own, 200),
    description: words(first('og:description', 'twitter:description', 'description'), 300),
    site: words(first('og:site_name'), 80) || new URL(address).hostname.replace(/^www\./, ''),
    picture,
  };
}
