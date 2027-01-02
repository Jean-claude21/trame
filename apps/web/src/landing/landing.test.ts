import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LEGAL, LEGAL_ORDER } from '../legal/index.ts';
import { GUIDES, GUIDE_IDS, guideIds } from './guides.ts';
import { publicHead, robots, sitemap } from './seo.ts';
import { LANDING, LANGS } from './texts.ts';

const SITE = 'https://trame.example';
const sold = { offers: ['plus_month'], address: SITE };

/** The places of a text, without its words: both languages must fill the same ones. */
const shape = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(shape)
    : value && typeof value === 'object'
      ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]))
      : typeof value;

describe('the public pages (spec 065)', () => {
  it('say the same things in French and in English', () => {
    expect(shape(LANDING.en)).toEqual(shape(LANDING.fr));
    expect(shape(GUIDES.en)).toEqual(shape(GUIDES.fr));
    for (const page of LEGAL_ORDER)
      expect(LEGAL.en[page].sections.map((s) => s.id)).toEqual(
        LEGAL.fr[page].sections.map((s) => s.id),
      );
  });

  it('give at least twenty sentences to copy, each one different', () => {
    for (const lang of LANGS) {
      const all = GUIDES[lang].sentences.parts.flatMap((part) => part.say ?? []);
      expect(all.length).toBeGreaterThanOrEqual(20);
      expect(new Set(all).size).toBe(all.length);
    }
  });

  it('share no class with the console, whose stylesheet is on the same page', () => {
    const styles = 'packages/design/styles/trame/';
    const console = readdirSync(styles)
      .map((file) => readFileSync(styles + file, 'utf8'))
      .join('');
    expect(console.length).toBeGreaterThan(100_000);
    expect(console.match(/\.lp(?![a-z0-9])[^{]*/g)).toBeNull();
  });

  it('never lead to themselves', () => {
    for (const id of GUIDE_IDS) expect(GUIDES.fr[id].next).not.toContain(id);
  });

  it('tell search engines each page, its address and its twin', () => {
    const { meta, links } = publicHead('en', sold, 'help');
    expect(links).toContainEqual({ rel: 'canonical', href: `${SITE}/en/help` });
    expect(links).toContainEqual({ rel: 'alternate', hrefLang: 'fr', href: `${SITE}/fr/help` });
    expect(meta).toContainEqual({ title: 'Help · Trame' });
    expect(publicHead('fr', sold, 'how').links).toContainEqual({
      rel: 'canonical',
      href: `${SITE}/fr/how`,
    });
    const map = sitemap(SITE, sold.offers);
    expect(map.match(/<loc>/g)).toHaveLength((GUIDE_IDS.length + 2) * 2);
    expect(robots(SITE, false)).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  });

  it('do not sell where there is no store, and hide a trial installation', () => {
    expect(guideIds(false)).not.toContain('plans');
    expect(sitemap(SITE, [])).not.toContain('/plans');
    expect(JSON.stringify(publicHead('fr', { ...sold, offers: [] }))).not.toContain('"price":"7"');
    expect(robots(SITE, true)).toBe('User-agent: *\nDisallow: /\n');
  });
});
