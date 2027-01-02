import { describe, expect, it } from 'vitest';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { decorate } from './livePreview.ts';
import { around, block, entryLink, link, paste, start, tickLine, type Gesture } from './writing.ts';

/** `|` marks the caret, or both ends of what is selected. */
function state(marked: string) {
  const anchor = marked.indexOf('|');
  const rest = marked.slice(0, anchor) + marked.slice(anchor + 1);
  const head = rest.indexOf('|');
  return EditorState.create({
    doc: head < 0 ? rest : rest.slice(0, head) + rest.slice(head + 1),
    selection: { anchor, head: head < 0 ? anchor : head },
    extensions: [markdown({ base: markdownLanguage })],
  });
}
function after(marked: string, ...gestures: Gesture[]) {
  let s = state(marked);
  for (const g of gestures) s = s.update(g(s)).state;
  const { from, to } = s.selection.main;
  const text = s.doc.toString();
  return from === to
    ? `${text.slice(0, from)}|${text.slice(from)}`
    : `${text.slice(0, from)}|${text.slice(from, to)}|${text.slice(to)}`;
}

describe('the gestures of the text editor (spec 036)', () => {
  it('wraps and unwraps what is selected (C3)', () => {
    expect(after('a |b| c', around('**'))).toBe('a **|b|** c');
    expect(after('a |b| c', around('**'), around('**'))).toBe('a |b| c');
    expect(after('a |', around('*'))).toBe('a *|*');
  });
  it('starts lines with a sign, changes it, takes it off (C3)', () => {
    expect(after('on|e', start('- '))).toBe('- on|e');
    expect(after('- on|e', start('- [ ] '))).toBe('- [ ] on|e');
    expect(after('- [x] on|e', start('# '))).toBe('# on|e');
    expect(after('# on|e', start('# '))).toBe('on|e');
    expect(after('|a\nb|', start('1. ')).replaceAll('|', '')).toBe('1. a\n2. b');
    expect(after('|a\nb|', start('1. '), start('1. ')).replaceAll('|', '')).toBe('a\nb');
    expect(after('|', start('- '))).toBe('- |');
  });
  it('puts a block apart from the line, and the caret inside', () => {
    expect(after('x|', block('```\n\n```', 4))).toBe('x\n\n```\n|\n```\n');
    expect(after('|', block('| A |', 2, 3))).toBe('| |A| |\n');
  });
  it('keeps a pasted block apart from the text around it (C6)', () => {
    expect(after('a|b', paste('# T\n\nx'))).toBe('a\n\n# T\n\nx|\n\nb');
    expect(after('a |b| c', paste('one *word*'))).toBe('a one *word*| c');
    expect(after('|\nnext', block('| A |', 2, 3))).toBe('| |A| |\n\nnext');
  });
  it('makes a link of words, or of an address', () => {
    expect(after('|word|', link)).toBe('[word](https://|)');
    expect(after('|https://a.test|', link)).toBe('[|](https://a.test)');
    expect(entryLink('id', 'A [b]\nc')).toBe('[A  b  c](trame:id)');
  });
  it('ticks one line and nothing else (C4)', () => {
    const text = '- [ ] a\n  - [x] b\n1. [ ] c\nplain [ ] d\n';
    expect(tickLine(text, 0)).toBe('- [x] a\n  - [x] b\n1. [ ] c\nplain [ ] d\n');
    expect(tickLine(text, 1)).toContain('  - [ ] b');
    expect(tickLine(text, 2)).toContain('1. [x] c');
    expect(tickLine(text, 3)).toBe(text);
  });
});

describe('the form shown while writing (spec 036)', () => {
  /** What the person sees: hidden pieces taken out, drawn ones in braces. */
  function seen(marked: string, writing = true) {
    const s = state(marked);
    ensureSyntaxTree(s, s.doc.length, 5000);
    const text = s.doc.toString();
    let out = '';
    let at = 0;
    decorate(s, writing, [{ from: 0, to: text.length }]).between(0, text.length, (from, to, d) => {
      const spec = d.spec as { class?: string; widget?: object };
      if (spec.class || from === to) return;
      out += text.slice(at, from) + (spec.widget ? `{${spec.widget.constructor.name}}` : '');
      at = to;
    });
    return out + text.slice(at);
  }
  it('hides the signs except on the line being written (C1)', () => {
    const text = '# T\n**b** *i* `c` [w](https://a.test)\n> q\n- l\n- [x] d';
    expect(seen(`|${text}`, false)).toBe('T\nb i c w\n q\n{Bullet} l\n{Tick} d');
    expect(seen(text.replace('T', 'T|'))).toBe('# T\nb i c w\n q\n{Bullet} l\n{Tick} d');
    expect(seen(text.replace('w', 'w|'))).toContain('**b** *i* `c` [w](https://a.test)');
  });
  it('leaves a code block and half-written signs as they are', () => {
    expect(seen('|\n```\n**x**\n```', false)).toBe('\n```\n**x**\n```');
    expect(seen('|**x\n[a](', false)).toBe('**x\n[a](');
  });
});
