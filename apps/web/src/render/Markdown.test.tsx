import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { placed } from '@trame/render';
import { Placing } from './fences.tsx';
import { isMarkdown, Markdown } from './Markdown.tsx';

const html = (text: string) => renderToStaticMarkup(<Markdown text={text} />);

describe('Markdown read as a page (spec 022)', () => {
  it('nests lists, strikes, and leaves underscores inside words (spec 036)', () => {
    const out = html('- a\n  - b\n    - [ ] c\n\n~~old~~ snake_case_name _slant_');
    expect(out).toMatch(/<ul><li>a<ul><li>b<ul><li class="tick">/);
    expect(out).toContain('<del>old</del> snake_case_name <em>slant</em>');
  });

  it('opens entries only when it can, and ticks the right line (spec 036)', () => {
    const text = 'x\n[Lot](trame:00000000-0000-4000-8000-000000000000) [no](trame:zz)\n- [ ] a';
    expect(html(text)).not.toContain('button');
    const out = renderToStaticMarkup(<Markdown text={text} onEntry={() => {}} onTick={() => {}} />);
    expect(out).toContain('class="mdown-e">Lot</button> no');
    expect(out).not.toContain('disabled');
  });

  it('renders headings, lists, check boxes, tables, code and quotes', () => {
    const out = html(
      [
        '# Titre',
        'Un **gras**, une *pente* et `code`.',
        '',
        '- un',
        '- [x] fait',
        '1. premier',
        '',
        '| A | B |',
        '|---|---|',
        '| 1 | 2 |',
        '',
        '> cité',
        '```',
        '<b>brut</b>',
        '```',
      ].join('\n'),
    );
    expect(out).toContain('<h3>Titre</h3>');
    expect(out).toContain('<strong>gras</strong>');
    expect(out).toContain('<em>pente</em>');
    expect(out).toContain('<code>code</code>');
    expect(out).toMatch(/<ul><li>un<\/li><li class="tick"><input type="checkbox"[^>]*checked=""/);
    expect(out).toContain('<ol><li>premier</li></ol>');
    expect(out).toContain('<th class="r">A</th>');
    expect(out).toContain('<td class="r num">2</td>');
    expect(out).toContain('<blockquote><p>cité</p></blockquote>');
    expect(out).toContain('<code>&lt;b&gt;brut&lt;/b&gt;</code></pre>');
  });
  it('never runs what the text holds: no HTML, no script link', () => {
    const out = html('<img src=x onerror=alert(1)> [clic](javascript:alert(1)) [ok](https://a.b)');
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
    expect(out).not.toContain('javascript:');
    expect(out).toContain('href="https://a.b"');
  });
  it('stands a drawing where the answer places it, and nothing where nobody draws (spec 056)', () => {
    const text = `Avant.${placed('plan')}Après.`;
    const out = renderToStaticMarkup(
      <Placing.Provider value={(id) => <b>{id}</b>}>
        <Markdown text={text} />
      </Placing.Provider>,
    );
    expect(out).toContain('<p>Avant.</p><b>plan</b><p>Après.</p>');
    expect(html(text)).toBe('<div class="mdown"><p>Avant.</p><p>Après.</p></div>');
  });
  it('knows a Markdown file by its name or its type', () => {
    expect(isMarkdown('Lisez-moi.MD', 'application/octet-stream')).toBe(true);
    expect(isMarkdown('notes', 'text/markdown')).toBe(true);
    expect(isMarkdown('photo.jpg', 'image/jpeg')).toBe(false);
  });
});
