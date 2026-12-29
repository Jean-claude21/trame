import { describe, expect, it } from 'vitest';
import type { Structure } from '@trame/structure';
import { drawnChange, drawnLines, drawnOf } from './drawn.ts';
import { wholeOps } from './whole.ts';

type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const HELD = '11111111-1111-4111-8111-111111111111';
const known = { apps: [], views: [], types: [{ id: HELD, name: 'Lieu', aliases: ['Endroit'] }] };
const title = { key: 'title', label: 'Nom', kind: 'text' };

const ops = [
  { op: 'view.create', appOp: 1, view: { name: 'Tableau', kind: 'overview', layout: { blocks: [{ view: 'Tout', size: 'l' }, { chart: { type: 'Livre', form: 'figure', measure: { op: 'count' }, by: null, split: '' }, size: 's' }, { chart: { type: 'Livre', form: 'bars', by: 'at' }, size: 'm' }, { list: { type: 'livre', order: 'latest' }, size: 'm' }] } } }, // prettier-ignore
  { op: 'app.create', app: { name: 'Biblio' } },
  { op: 'type.create', appOp: 1, type: { name: 'Auteur', fields: [title, { key: 'best', label: 'Préféré', kind: 'link', target: 'Livre' }, { key: 'n', label: 'Livres', kind: 'rollup', from: { type: 'livre', link: 'by' }, op: 'count' }] } }, // prettier-ignore
  { op: 'type.create', type: { name: 'Livre', appId: 'Biblio', fields: [title, { key: 'by', label: 'Auteur', kind: 'link', target: { op: 2 } }, { key: 'at', label: 'Où', kind: 'link', to: 'endroit' }] } }, // prettier-ignore
  { op: 'view.create', view: { name: 'Tout', kind: 'table', appId: 'biblio', typeId: 'Livre', tables: { Livre: { columns: ['title'] } } } }, // prettier-ignore
];

describe('a whole app in one Change (spec 054)', () => {
  const put = wholeOps(known, ops) as Raw[];
  it('gives every part an id and an order that holds', () => {
    expect(put.map((o) => o.op)).toEqual([
      'app.create',
      'type.create',
      'type.create',
      'type.update',
      'view.create',
      'view.create',
    ]);
    const [app, author, book, later, all, board] = put as [Raw, Raw, Raw, Raw, Raw, Raw];
    expect(author.type.appId).toBe(app.id);
    expect(book.type.appId).toBe(app.id);
    // What waits for the other collection comes after it.
    expect(author.type.fields.map((f: Raw) => f.key)).toEqual(['title']);
    expect(later).toMatchObject({ type: author.id });
    expect(later.values.fields[1].target).toBe(book.id);
    expect(later.values.fields[2].from).toEqual({ type: book.id, link: 'by' });
    expect(book.type.fields[1].target).toBe(author.id);
    expect(book.type.fields[2].target).toBe(HELD);
    expect(all.view).toMatchObject({
      appId: app.id,
      tables: { [book.id]: { columns: ['title'] } },
    });
    // In the app, about one collection: its view, kept to it.
    expect(all.view.filter).toEqual({ types: [book.id] });
    expect(all.view.typeId).toBeUndefined();
    expect(board.view.layout.blocks[0].view).toBe(all.id);
    // A card says its collection by name too (spec 088).
    expect(board.view.layout.blocks[1].chart).toEqual({
      type: book.id,
      form: 'figure',
      measure: { op: 'count' },
    });
    expect(board.view.layout.blocks[2].chart.by).toEqual({ field: 'at' });
    expect(board.view.layout.blocks[3].list).toEqual({ type: book.id, order: 'latest' });
  });
  it('leaves ids, and what it does not know, as they were said', () => {
    const [one] = wholeOps(known, [
      { op: 'type.update', type: HELD, values: { fields: [{ key: 'x', label: 'X', kind: 'link', target: 'Nulle part' }] } }, // prettier-ignore
    ]) as Raw[];
    expect(one).toMatchObject({ type: HELD, values: { fields: [{ target: 'Nulle part' }] } });
  });
  it('understands small slips: a setting one level too high, a key said as a word', () => {
    const [made, plan] = wholeOps(known, [
      {
        op: 'type.create',
        type: {
          name: 'Mois',
          fields: [
            title,
            { key: 'n', label: 'N', kind: 'rollup', from: { type: HELD, link: 'by' }, via: 'what', during: { field: 'at', by: 'on', span: 'month' }, op: 'count' }, // prettier-ignore
          ],
          templates: [{ key: 'Été-suivant', name: 'Été', values: {} }],
        },
      },
      { op: 'routine.create', routine: { what: { kind: 'write', type: 'Mois', template: 'Été-suivant' } } }, // prettier-ignore
    ]) as [Raw, Raw];
    expect(made.type.fields[1]).toEqual({
      key: 'n',
      label: 'N',
      kind: 'rollup',
      op: 'count',
      from: {
        type: HELD,
        link: 'by',
        via: 'what',
        during: { field: 'at', by: 'on', span: 'month' },
      },
    });
    expect(made.type.templates[0].key).toBe('ete_suivant');
    expect(plan.routine.what).toMatchObject({ type: made.id, template: 'ete_suivant' });
  });
  it('draws what the Change makes, and what it takes away', () => {
    const type = (id: string, name: string, fields: Raw[]) => ({ id, name, description: '', appId: null, aliases: [], fields }); // prettier-ignore
    const structure = { apps: [], views: [], types: [type(HELD, 'Lieu', [title, { key: 'old', label: 'Vieux', kind: 'text' }])] } as unknown as Structure; // prettier-ignore
    const drawn = drawnChange(structure, put)!;
    expect(drawn.title).toBe('Biblio');
    expect(drawn.collections.map((c) => [c.name, c.mark])).toEqual([
      ['Auteur', 'new'],
      ['Livre', 'new'],
    ]);
    expect(drawn.collections[0]!.fields[1]).toMatchObject({ kind: 'link', to: 'Livre' });
    expect(drawnLines(drawn)).toContain('  · Livres: rollup count → Livre');
    const changed = drawnChange(structure, [
      { op: 'type.update', type: HELD, values: { fields: [title, { key: 'new', label: 'Neuf', kind: 'date' }] } }, // prettier-ignore
    ])!;
    expect(changed.collections[0]!.fields.map((f) => [f.label, f.mark])).toEqual([
      ['Nom', undefined],
      ['Neuf', 'new'],
      ['Vieux', 'gone'],
    ]);
    expect(drawnOf(structure, { type: 'lieu' })).toMatchObject({ held: true, title: 'Lieu' });
    expect(drawnOf(structure, { app: 'rien' })).toBeNull();
  });

  it('writes a total after the link the same list adds to what it reads (spec 070)', () => {
    const put = wholeOps(known, [
      {
        op: 'type.create',
        type: {
          name: 'Mois',
          fields: [
            { key: 'title', label: 'Nom', kind: 'text' },
            {
              key: 'sum',
              label: 'Total',
              kind: 'rollup',
              from: { type: 'X', link: 'm' },
              op: 'count',
            },
          ],
        },
      },
      {
        op: 'type.update',
        type: 'X',
        values: { fields: [{ key: 'm', kind: 'link', target: 'Mois' }] },
      },
    ]) as { op: string; type: unknown; id?: string; values?: { fields: unknown[] } }[];
    expect(put.map((o) => o.op)).toEqual(['type.create', 'type.update', 'type.update']);
    expect(put[1]!.type).toBe('X');
    expect(put[2]!.type).toBe(put[0]!.id);
    expect(put[2]!.values!.fields).toHaveLength(2);
  });
});
