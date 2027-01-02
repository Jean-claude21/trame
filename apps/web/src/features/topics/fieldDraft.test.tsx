import { describe, expect, it } from 'vitest';
import type { Field } from '@/shared/data/api.ts';
import { changedField, draftOf } from './fieldDraft.tsx';

const all = [
  { key: 'title', label: 'T', kind: 'text', long: false, unique: false },
  { key: 'a', label: 'A', kind: 'text', long: false, unique: true, required: true, default: 'x' },
  { key: 'm', label: 'M', kind: 'money', currency: 'XOF', default: '5.00', atLeast: 1 },
  { key: 'n', label: 'N', kind: 'number', default: 0, atLeast: -1.5, atMost: 3 },
  { key: 'c', label: 'C', kind: 'choice', options: ['a', 'b'], multiple: true, default: 'b' },
  { key: 'd', label: 'D', kind: 'date', deadline: true, time: false, end: false, default: 'today' },
  { key: 'k', label: 'K', kind: 'checkbox', default: true },
  { key: 'k2', label: 'K2', kind: 'checkbox', default: false },
  { key: 'l', label: 'L', kind: 'link', target: 't', multiple: true, required: true },
  { key: 'f', label: 'F', kind: 'file', multiple: false },
] as unknown as Field[];

describe('a field edited in the console (spec 035)', () => {
  it.each(all.map((f) => [f.key, f] as const))('keeps every setting of %s', (_, field) => {
    expect(changedField(field, draftOf(field))).toEqual(field);
  });
  it('drops a rule that was taken off', () => {
    const next = changedField(all[3]!, { ...draftOf(all[3]!), atMost: '', start: '' });
    expect(next).not.toHaveProperty('atMost');
    expect(next).not.toHaveProperty('default');
    expect(next).toHaveProperty('atLeast', -1.5);
  });
});
