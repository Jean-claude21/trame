import { expect, it } from 'vitest';
import type { Structure } from '@trame/structure';
import { drawnChange, drawnLines } from './drawn.ts';
import { planSays, topicGap, withExamples } from './topics.ts';
import { wholeOps } from './whole.ts';

const text = (key: string, label: string) => ({ key, label, kind: 'text' as const, long: false, unique: false }); // prettier-ignore
const held = {
  id: '11111111-1111-4111-8111-111111111111',
  appId: null,
  name: 'Courses',
  aliases: [],
  description: '',
  fields: [text('title', 'Nom'), text('shop', 'Magasin'), text('size', 'Quantité')],
  templates: [],
};
const known = {
  apps: [],
  types: [held],
  views: [],
  skills: [],
  people: [],
} as unknown as Structure;
const list = (name: string, fields: object[], more = {}) => ({ op: 'type.create', type: { name, fields: [text('title', 'Nom'), ...fields], examples: [{ title: 'Lait', shop: 'Halle' }] }, ...more }); // prettier-ignore
const ask = (ops: unknown[], large = false) => topicGap(wholeOps(known, withExamples(ops)) as Record<string, unknown>[], known, large); // prettier-ignore

it('C1: what looks like a list already there is not made beside it without a reason', () => {
  expect(ask([list('Courses de la semaine', [text('shop', 'Magasin')])])).toContain(held.id);
  expect(ask([list('Achats', [text('shop', 'Magasin'), text('size', 'Quantité')])])).toContain(
    held.id,
  );
  expect(ask([list('Achats', [text('shop', 'Magasin'), text('size', 'Quantité')], { decision: { keepBoth: 'pour le bureau' } })])).toBeNull(); // prettier-ignore
  expect(ask([list('Lectures', [text('author', 'Auteur')])])).toBeNull();
});
it('C3: small at first, unless the person named more', () => {
  const many = ['a', 'b', 'c', 'd', 'e', 'f'].map((k) => text(k, `Détail ${k}`));
  expect(ask([list('Lectures', many)])).toContain('6 details');
  expect(ask([list('Lectures', many)], true)).toBeNull();
});
it('C4: shown with its examples, said as such', () => {
  const ops = wholeOps(known, withExamples([list('Lectures', [text('shop', 'Lieu')])]));
  const drawn = drawnChange(known, ops as Record<string, unknown>[])!;
  expect(drawn.collections[0]!.examples).toEqual([['Lait', 'Halle']]);
  expect(drawnLines(drawn).join('\n')).toContain('example, not written: Lait · Halle');
  const { type, ...bare } = list('Lectures', [text('shop', 'Lieu')]);
  const empty = { name: type.name, fields: type.fields };
  expect(ask([{ ...bare, type: empty }])).toBeNull();
});

it('says a limit of the plan as it is, and leaves every other refusal alone (spec 126)', () => {
  const said = planSays({ code: 'plan_apps', details: { max: 3 } });
  expect(said).toContain('3 topics');
  expect(said).toContain('sending it again changes nothing');
  expect(planSays({ code: 'type_taken' })).toBeNull();
});
