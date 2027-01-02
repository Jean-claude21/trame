import { describe, expect, it } from 'vitest';
import { RoutineWhat } from '@trame/routines';
import { levelHeld, ruleGap } from './rule-said.ts';

const rule = (over: object) => ({ kind: 'rule', name: 'Factures', steps: [{}], ...over });
const read = (over: object) =>
  RoutineWhat.parse(rule(over)) as Extract<RoutineWhat, { kind: 'rule' }>;

describe('what an assistant says of a rule (spec 127)', () => {
  it('R2: without any condition it is refused, unless it means every one', () => {
    for (const on of ['mail', 'entry']) {
      expect(ruleGap({ what: rule({ if: {} }) }, read({ if: {} }), on)).toMatch(/no condition/);
      const none = { where: { match: 'all', rules: [] } };
      expect(ruleGap({ what: rule({ if: none }) }, read({ if: none }), on)).toMatch(/no condition/);
      expect(ruleGap({ what: {} }, read({ if: { every: true } }), on)).toBeNull();
      expect(ruleGap({ what: {} }, read({ if: { judged: 'Une facture ?' } }), on)).toBeNull();
    }
    // At an hour or on a button, nothing is caught by surprise.
    expect(ruleGap({ what: {} }, read({}), 'press')).toBeNull();
    expect(ruleGap({ what: {} }, read({}), undefined)).toBeNull();
  });
  it('R3: a level is theirs to give', () => {
    const left = { what: rule({}) as Record<string, unknown> };
    expect(levelHeld(left, 'ask')).toBeNull();
    expect(left.what.level).toBeUndefined();
    for (const level of ['alone', 'propose']) {
      const taken = { what: rule({ level }) as Record<string, unknown> };
      expect(levelHeld(taken, 'ask')).toMatch(/« ask »/);
      expect(taken.what.level).toBe('ask');
      const said = { what: rule({ level, asked: 'fais-le sans me demander' }) as Record<string, unknown> }; // prettier-ignore
      expect(levelHeld(said, 'ask')).toBeNull();
      expect(said.what).toMatchObject({ level });
      expect(said.what).not.toHaveProperty('asked');
    }
    // Chosen by the person on the page, another change leaves it as it is.
    const kept = { what: rule({ level: 'alone' }) as Record<string, unknown> };
    expect(levelHeld(kept, 'alone')).toBeNull();
    expect(kept.what.level).toBe('alone');
  });
});
