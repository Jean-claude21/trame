import { describe, expect, it } from 'vitest';
import { fullAddress, pageCard } from './domain.ts';

describe('what a page says of itself (spec 087)', () => {
  it('takes its shared title and picture first, whatever the order and the quotes', () => {
    expect(
      pageCard(
        `<title>Own title</title><meta content='Une page' name=twitter:title>
         <META PROPERTY="og:title" CONTENT="C&#x27;est &quot;ici&quot; &unknown;">
         <meta name="description" content="Deux
            lignes"><meta property="og:image" content="//img.example/a.png?x=1&amp;y=2">`,
        'https://www.site.example/page',
      ),
    ).toEqual({
      title: 'C\'est "ici" &unknown;',
      description: 'Deux lignes',
      site: 'site.example',
      picture: 'https://img.example/a.png?x=1&y=2',
    });
  });
  it('falls back to its own title, then to nothing', () => {
    expect(pageCard('<title> Une page </title>', 'https://a.example').title).toBe('Une page');
    expect(pageCard('', 'https://a.example')).toEqual({
      title: '',
      description: '',
      site: 'a.example',
      picture: null,
    });
    const bad =
      '<meta property="og:image" content="javascript:alert(1)"><title>&#9999999999;</title>';
    expect(pageCard(bad, 'https://a.example')).toMatchObject({ picture: null });
  });
  it('reads only full web addresses, over https', () => {
    expect(fullAddress('www.site.example/a#part')).toBe('https://www.site.example/a');
    expect(fullAddress('http://site.example')).toBe('https://site.example/');
    for (const bad of [
      'localhost',
      'javascript:alert(1)',
      'https://u:p@site.example',
      'un mot',
      '',
    ])
      expect(fullAddress(bad)).toBeNull();
  });
});
