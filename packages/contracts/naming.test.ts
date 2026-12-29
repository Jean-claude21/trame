import { describe, expect, it } from 'vitest';
import { entryName, firstWords } from './naming.ts';

describe('what an entry is called (spec 036)', () => {
  it('takes the title as it is written', () => {
    expect(entryName({ title: '# 1 *x*', body: 'b' })).toBe('# 1 *x*');
  });
  it('else reads the first line that says something, without its signs', () => {
    expect(entryName({ body: '\n---\n# Back **on** track\nmore' })).toBe('Back on track');
    expect(firstWords('- [ ] Call [Ann](trame:x) *now*')).toBe('Call Ann now');
    expect(firstWords('> 1. `a` ~~b~~')).toBe('a b');
  });
  it('leaves ordinary signs alone', () => {
    expect(firstWords('2 * 3 * 4 = 24, snake_case')).toBe('2 * 3 * 4 = 24, snake_case');
    expect(firstWords('---')).toBe('---');
    expect(entryName({ n: 3 })).toBe('');
  });
  it('cuts what is too long', () => {
    expect(entryName({ body: 'a'.repeat(90) }, 60)).toBe(`${'a'.repeat(60)}…`);
  });
});
