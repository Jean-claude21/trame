import { DomUtils, parseDocument } from 'htmlparser2';

// A type and not an interface: a row is a record of plain values.
export type Item = {
  id: string;
  title: string;
  url: string | null;
  published_at: string | null;
  author: string | null;
  summary: string | null;
};

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();
/** Words of a text that may hold HTML. */
const words = (text: string, max: number) =>
  tidy(DomUtils.textContent(parseDocument(text).children)).slice(0, max);
const dated = (text: string | undefined): string | null => {
  const at = text ? new Date(text) : null;
  return at && !Number.isNaN(at.getTime()) ? at.toISOString() : null;
};
const absolute = (href: string | undefined, base: string): string | null => {
  try {
    const url = new URL(href ?? '', base);
    return href && /^https?:$/.test(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
};

function fromJson(text: string, base: string): Item[] | null {
  let data: { version?: unknown; items?: unknown };
  try {
    data = JSON.parse(text) as typeof data;
  } catch {
    return null;
  }
  if (!String(data?.version).includes('jsonfeed') || !Array.isArray(data.items)) return null;
  return (data.items as Record<string, unknown>[]).flatMap((i) => {
    const said = (key: string) => (typeof i[key] === 'string' ? (i[key] as string) : undefined);
    const url = absolute(said('url'), base);
    const body = said('summary') ?? said('content_text') ?? said('content_html') ?? '';
    const id = i.id === undefined ? url : String(i.id);
    const author = (i.authors as { name?: string }[] | undefined)?.[0]?.name;
    return id
      ? [
          {
            id,
            title: words(said('title') ?? body, 300),
            url,
            published_at: dated(said('date_published')),
            author: author ?? null,
            summary: words(body, 500) || null,
          },
        ]
      : [];
  });
}

/** The items of a feed (RSS, Atom, JSON); null when this is no feed. */
export function itemsOf(text: string, base: string): Item[] | null {
  if (/^\s*\{/.test(text)) return fromJson(text, base);
  const doc = parseDocument(text, { xmlMode: true });
  const root = doc.children.find((n) => 'name' in n && /^(rss|feed|rdf:rdf)$/i.test(n.name));
  if (!root) return null;
  return DomUtils.getElementsByTagName((n) => /^(item|entry)$/i.test(n), root, true).flatMap(
    (item) => {
      const kids = item.children.filter((n) => DomUtils.isTag(n));
      const one = (...names: string[]) =>
        names.map((n) => kids.find((k) => k.name.toLowerCase() === n)).find(Boolean);
      const said = (...names: string[]) => {
        const at = one(...names);
        return at ? tidy(DomUtils.textContent(at)) : undefined;
      };
      const links = kids.filter((k) => k.name.toLowerCase() === 'link');
      const link =
        links.find((l) => l.attribs.href && (l.attribs.rel ?? 'alternate') === 'alternate') ??
        links[0];
      const url = absolute(link?.attribs.href ?? (link && tidy(DomUtils.textContent(link))), base);
      const id = said('guid', 'id') || url;
      const body = said('description', 'summary', 'content:encoded', 'content') ?? '';
      const author = one('author', 'dc:creator');
      const name = author && author.children.find((n) => 'name' in n && n.name === 'name');
      return id
        ? [
            {
              id: id.slice(0, 500),
              title: words(said('title') || body, 300),
              url,
              published_at: dated(said('pubdate', 'published', 'updated', 'dc:date')),
              author: author ? tidy(DomUtils.textContent(name ?? author)) || null : null,
              summary: words(body, 500) || null,
            },
          ]
        : [];
    },
  );
}

/** The feed a page says it has. */
export function feedOf(html: string, base: string): string | null {
  const link = DomUtils.findOne(
    (e) =>
      e.name === 'link' &&
      /\balternate\b/i.test(e.attribs.rel ?? '') &&
      /(rss|atom)\+xml|feed\+json/i.test(e.attribs.type ?? ''),
    parseDocument(html).children,
  );
  return absolute(link?.attribs.href, base);
}
