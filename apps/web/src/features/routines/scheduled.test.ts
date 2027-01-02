import { describe, expect, it } from 'vitest';
import type { Entry, Structure } from '@/shared/data/shapes.ts';
import { scheduledPrompt, SCHEDULERS } from './scheduled.ts';
import { toCheck } from '@/shared/words/views.ts';

describe('the words of a scheduled task (spec 039, C10)', () => {
  it('says nothing while nothing is asked, a view alone included', () => {
    expect(scheduledPrompt({ space: 'Home' })).toBeNull();
    expect(scheduledPrompt({ space: 'Home', view: 'Waiting', text: '  ' })).toBeNull();
  });
  it('names the space, the view and the skill, numbered in the order to follow', () => {
    const lines = scheduledPrompt({ space: 'Home', view: 'Waiting', skill: 'Sort' })!.split('\n');
    expect(lines[0]).toContain('Home');
    expect(lines[1]).toMatch(/^1\. .*Waiting/);
    expect(lines[2]).toMatch(/^2\. .*Sort/);
    expect(lines).toHaveLength(5);
  });
  it('has steps and an official help page for each assistant', () => {
    for (const s of SCHEDULERS) {
      expect(s.steps.length).toBeGreaterThan(1);
      expect(s.help).toMatch(/^https:/);
    }
  });
});

describe('what waits to be checked (spec 039, C6)', () => {
  const structure = {
    types: [{ id: 't', fields: [{ key: 'a' }, { key: 'b' }] }],
  } as unknown as Structure;
  const entry = (id: string, provenance: object) =>
    ({ id, typeId: 't', values: { a: '1', b: '2' }, provenance }) as unknown as Entry;

  it('keeps entries with a value read or deduced, and names only those fields', () => {
    const rows = toCheck(
      [
        entry('1', { a: { how: 'read' }, b: { how: 'said' } }),
        entry('2', { a: { how: 'confirmed' }, b: { how: 'said' } }),
      ],
      structure,
    );
    expect(rows.map((r) => [r.entry.id, r.fields.map((f) => f.key)])).toEqual([['1', ['a']]]);
  });
});
