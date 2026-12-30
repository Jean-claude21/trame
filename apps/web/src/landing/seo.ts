import landingCss from '@trame/design/landing.css?url';
import type { Capabilities } from './caps.ts';
import { GUIDES, GUIDES_DATE, guideIds, type GuideId } from './guides.ts';

import { LANDING, LANGS, type Lang } from './texts.ts';

/** What search engines and assistants read of a public page: its twin, its address, what it is. */
export function publicHead(lang: Lang, caps: Capabilities, id?: GuideId | 'how') {
  const t = LANDING[lang];
  const how = id === 'how';
  const guide = id && !how ? GUIDES[lang][id] : null;
  const title = guide ? `${guide.title} · Trame` : how ? `${t.how_t} · Trame` : t.title;
  const description = guide?.description ?? (how ? `${t.how_p} ${t.mk_p}` : t.description);
  const at = (l: Lang) => `${caps.address}/${l}${id ? `/${id}` : ''}`;
  const image = `${caps.address}/landing/share-${lang}.jpg`;
  const publisher = { '@type': 'Organization', name: 'Kete', url: 'https://kete.digital' };
  const plus = caps.offers.includes('plus_month');
  const facts = guide
    ? [
        {
          '@type': 'Article',
          headline: guide.title,
          description,
          inLanguage: lang,
          dateModified: GUIDES_DATE,
          mainEntityOfPage: at(lang),
          author: publisher,
          publisher,
        },
      ]
    : [
        {
          '@type': 'SoftwareApplication',
          name: 'Trame',
          alternateName: 'Trame Life OS',
          url: at(lang),
          description,
          inLanguage: LANGS,
          applicationCategory: 'LifestyleApplication',
          operatingSystem: 'Web',
          publisher,
          offers: [
            { '@type': 'Offer', name: t.free, price: '0', priceCurrency: 'EUR' },
            ...(plus ? [{ '@type': 'Offer', name: t.plus, price: '7', priceCurrency: 'EUR' }] : []),
          ],
        },
        {
          '@type': 'FAQPage',
          inLanguage: lang,
          mainEntity: (how ? t.faq_all : t.faq).map(([name, text]) => ({
            '@type': 'Question',
            name,
            acceptedAnswer: { '@type': 'Answer', text },
          })),
        },
      ];
  return {
    meta: [
      { title },
      { name: 'description', content: description },
      { property: 'og:type', content: guide ? 'article' : 'website' },
      { property: 'og:site_name', content: 'Trame' },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: at(lang) },
      { property: 'og:locale', content: lang === 'fr' ? 'fr_FR' : 'en_GB' },
      { property: 'og:image', content: image },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { 'script:ld+json': { '@context': 'https://schema.org', '@graph': facts } },
    ],
    links: [
      { rel: 'stylesheet', href: landingCss },
      { rel: 'canonical', href: at(lang) },
      ...LANGS.map((l) => ({ rel: 'alternate', hrefLang: l, href: at(l) })),
      // Without a known language, the home page chooses.
      ...(id ? [] : [{ rel: 'alternate', hrefLang: 'x-default', href: `${caps.address}/` }]),
    ],
  };
}

/** Every public page in both languages, each naming its twin. */
export function sitemap(address: string, offers: string[]): string {
  const pages = ['', '/how', ...guideIds(offers.includes('plus_month')).map((id) => `/${id}`)];
  const twins = (page: string) =>
    LANGS.map(
      (l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${address}/${l}${page}"/>`,
    ).join('');
  const urls = pages.flatMap((page) =>
    LANGS.map(
      (l) =>
        `<url><loc>${address}/${l}${page}</loc>${twins(page)}<lastmod>${GUIDES_DATE}</lastmod></url>`,
    ),
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
}

/** The console and the doors are nobody's search result; a trial installation is none at all. */
export const robots = (address: string, hidden: boolean): string =>
  hidden
    ? 'User-agent: *\nDisallow: /\n'
    : `User-agent: *\n${['/s/', '/companion', '/connect', '/arrive', '/invite', '/reset', '/go', '/v1/', '/auth/', '/oauth/', '/mcp'].map((path) => `Disallow: ${path}\n`).join('')}\nSitemap: ${address}/sitemap.xml\n`;
