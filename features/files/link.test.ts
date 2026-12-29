import { describe, expect, it } from 'vitest';
import { fileLink } from './index.ts';

const file = {
  id: 'f1',
  name: 'bail [signé].pdf',
  store: 'drive' as const,
  link: 'https://drive.test/x',
  ownerId: 'ada',
};
describe('the link of a document (spec 056)', () => {
  it('leads its owner to their Drive, and any other member through Trame', () => {
    expect(fileLink('https://t.test', 'ada', 's1', file)).toBe(
      '[bail \\[signé\\].pdf](https://drive.test/x)',
    );
    expect(fileLink('https://t.test', 'bob', 's1', file)).toContain('](https://t.test/s/s1?f=f1)');
    expect(fileLink('https://t.test', 'ada', 's1', { ...file, store: 'local' })).toContain('?f=f1');
  });
});
