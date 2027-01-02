import { describe, expect, it } from 'vitest';
import {
  doneOf,
  doneOption,
  isDone,
  stageOf,
  TableSettings,
  Where,
  type Condition,
  type TableEntry,
  type TableField,
  coverFields,
  shownFields,
} from './table.ts';
import {
  groupEntries,
  sortEntries,
  spanOf,
  stepStart,
  summarize,
  whereEntries,
} from './table-rows.ts';
import { pruneSettings, tableProblem } from './table-check.ts';

const F: TableField[] = [
  { key: 'title', label: 'Name', kind: 'text' },
  { key: 'size', label: 'Size', kind: 'number' },
  { key: 'cost', label: 'Cost', kind: 'money', currency: 'EUR' },
  { key: 'on', label: 'On', kind: 'date' },
  { key: 'state', label: 'State', kind: 'choice', options: ['new', 'going', 'over'] },
  { key: 'tags', label: 'Tags', kind: 'choice', options: ['x', 'y'], multiple: true },
  { key: 'ok', label: 'Ok', kind: 'checkbox' },
  { key: 'to', label: 'To', kind: 'link' },
  { key: 'twice', label: 'Twice', kind: 'formula' },
  { key: 'doc', label: 'Doc', kind: 'file' },
];
const eur = (amount: string) => ({ amount, currency: 'EUR' });
const E: TableEntry[] = [
  {
    id: 'a',
    values: {
      title: 'Éa 10',
      size: 2,
      cost: eur('0.10'),
      on: '2031-03-12',
      state: 'over',
      tags: ['x', 'y'],
      ok: true,
      to: ['p1'],
      twice: 4,
    },
  },
  {
    id: 'b',
    values: {
      title: 'eb 2',
      size: 10,
      cost: eur('0.20'),
      on: '2031-03-01/2031-03-20',
      state: 'new',
      tags: ['x'],
      to: ['p2'],
      twice: 20,
    },
  },
  { id: 'c', values: { title: 'Zed', on: '2031-02-28', state: 'going' } },
  { id: 'd', values: { title: 'eb 10', size: -1, cost: eur('5.00'), twice: -2 } },
];
const TODAY = '2031-03-12';
const F_ = (key: string) => F.find((f) => f.key === key)!;
const ids = (list: TableEntry[]) => list.map((e) => e.id).join('');
const keep = (...rules: Condition[]) => ids(whereEntries(E, F, { match: 'all', rules }, TODAY));

describe('conditions', () => {
  it('compares each kind its own way', () => {
    expect(keep({ field: 'title', op: 'contains', value: 'ea' })).toBe('a');
    expect(keep({ field: 'title', op: 'not_contains', value: 'EB' })).toBe('ac');
    expect(keep({ field: 'title', op: 'is', value: 'zed' })).toBe('c');
    expect(keep({ field: 'size', op: 'gt', value: 2 })).toBe('b');
    expect(keep({ field: 'cost', op: 'lte', value: '0,2' })).toBe('ab');
    expect(keep({ field: 'state', op: 'any', value: ['new', 'going'] })).toBe('bc');
    expect(keep({ field: 'state', op: 'none', value: ['new'] })).toBe('acd');
    expect(keep({ field: 'tags', op: 'any', value: ['y'] })).toBe('a');
    expect(keep({ field: 'ok', op: 'unchecked' })).toBe('bcd');
    expect(keep({ field: 'to', op: 'any', value: ['p2'] })).toBe('b');
    expect(keep({ field: 'twice', op: 'gte', value: 4 })).toBe('ab');
    expect(keep({ field: 'cost', op: 'empty' })).toBe('c');
    expect(keep({ field: 'doc', op: 'filled' })).toBe('');
  });

  it('keeps an empty value only for « is not » and « empty »', () => {
    expect(keep({ field: 'size', op: 'is_not', value: 2 })).toBe('bcd');
    expect(keep({ field: 'size', op: 'lt', value: 100 })).toBe('abd');
  });

  it('reads a period from its first to its last day', () => {
    expect(keep({ field: 'on', op: 'is', value: '2031-03-10' })).toBe('b');
    expect(keep({ field: 'on', op: 'during', value: 'today' })).toBe('ab');
    expect(keep({ field: 'on', op: 'during', value: 'past' })).toBe('c');
    expect(keep({ field: 'on', op: 'during', value: 'last_month' })).toBe('c');
    expect(keep({ field: 'on', op: 'during', value: 'month' })).toBe('ab');
  });

  it('joins with all or any, and one level of groups', () => {
    const where = (match: 'all' | 'any') => ({
      match,
      rules: [
        { field: 'ok', op: 'checked' as const },
        {
          match: 'all' as const,
          rules: [
            { field: 'title', op: 'contains' as const, value: 'eb' },
            { field: 'size', op: 'gt' as const, value: 0 },
          ],
        },
      ],
    });
    expect(ids(whereEntries(E, F, where('any'), TODAY))).toBe('ab');
    expect(ids(whereEntries(E, F, where('all'), TODAY))).toBe('');
  });

  it('leaves out a condition not finished, or on a field that is gone', () => {
    expect(keep({ field: 'size', op: 'gt', value: '' })).toBe('abcd');
    expect(keep({ field: 'gone', op: 'filled' })).toBe('abcd');
    expect(keep({ field: 'state', op: 'any', value: [] })).toBe('abcd');
  });

  it('knows its spans, across a year and a leap month', () => {
    expect(spanOf('week', '2031-03-12')).toEqual(['2031-03-10', '2031-03-16']);
    expect(spanOf('last_month', '2031-01-05')).toEqual(['2030-12-01', '2030-12-31']);
    expect(spanOf('month', '2032-02-10')).toEqual(['2032-02-01', '2032-02-29']);
  });
});

describe('order', () => {
  it('sorts by several fields, nothing last either way, options by rank', () => {
    expect(ids(sortEntries(E, F, [{ field: 'size' }]))).toBe('dabc');
    expect(ids(sortEntries(E, F, [{ field: 'size', desc: true }]))).toBe('badc');
    expect(ids(sortEntries(E, F, [{ field: 'state' }]))).toBe('bcad');
    expect(ids(sortEntries(E, F, [{ field: 'title' }]))).toBe('abdc');
    expect(
      ids(
        sortEntries(E, F, [
          { field: 'ok', desc: true },
          { field: 'size', desc: true },
        ]),
      ),
    ).toBe('abdc');
    expect(ids(sortEntries(E, F, [{ field: 'to' }], { names: { p1: 'Zoo', p2: 'Ant' } }))).toBe(
      'bacd',
    );
  });
});

describe('groups', () => {
  it('goes by option rank, and puts an entry in each of its options', () => {
    const g = groupEntries(E, F, [{ field: 'tags' }]);
    expect(g.map((x) => [x.value, ids(x.entries)])).toEqual([
      ['x', 'ab'],
      ['y', 'a'],
      [null, 'cd'],
    ]);
  });

  it('cuts dates in spans, nested with other fields', () => {
    const g = groupEntries(E, F, [{ field: 'on', by: 'quarter' }, { field: 'state' }]);
    expect(g.map((x) => x.value)).toEqual(['2031-01-01', null]);
    expect(g[0]!.groups.map((x) => [x.value, ids(x.entries)])).toEqual([
      ['new', 'b'],
      ['going', 'c'],
      ['over', 'a'],
    ]);
    expect(groupEntries(E, F, [{ field: 'on' }]).map((x) => x.value)).toEqual([
      '2031-02-01',
      '2031-03-01',
      null,
    ]);
    expect(stepStart('2031-12-31', 'quarter')).toBe('2031-10-01');
    expect(stepStart('2031-03-02', 'week')).toBe('2031-02-24');
  });
});

describe('summaries', () => {
  it('is exact, and counts what is there', () => {
    expect(summarize('sum', F_('cost'), E)).toEqual(eur('5.30'));
    expect(summarize('sum', F_('cost'), [])).toEqual(eur('0.00'));
    expect(summarize('avg', F_('size'), E)).toBeCloseTo(11 / 3);
    expect(summarize('max', F_('twice'), E)).toBe(20);
    expect(summarize('min', F_('on'), E)).toBe('2031-02-28');
    expect(summarize('filled', F_('cost'), E)).toBe(3);
    expect(summarize('empty', F_('cost'), E)).toBe(1);
    expect(summarize('unique', F_('tags'), E)).toBe(2);
    expect(summarize('checked', F_('ok'), E)).toBe(1);
  });

  it('never adds two currencies', () => {
    const mixed = [...E, { id: 'z', values: { cost: { amount: '1.00', currency: 'USD' } } }];
    expect(summarize('sum', F_('cost'), mixed)).toBeNull();
  });
});

describe('settings', () => {
  it('says what the fields cannot give', () => {
    const problem = (s: unknown) => tableProblem(F, TableSettings.parse(s))?.code ?? null;
    expect(problem({ sort: [{ field: 'size' }], summary: { cost: 'sum' } })).toBeNull();
    expect(problem({ sort: [{ field: 'gone' }] })).toBe('unknown_field');
    expect(problem({ summary: { title: 'sum' } })).toBe('summary');
    expect(problem({ group: [{ field: 'doc' }] })).toBe('group');
    expect(problem({ where: { rules: [{ field: 'ok', op: 'gt', value: 1 }] } })).toBe('condition');
    expect(problem({ where: { rules: [{ field: 'size', op: 'gt' }] } })).toBe('condition_value');
    expect(problem({ where: { rules: [{ field: 'state', op: 'any', value: ['odd'] }] } })).toBe(
      'condition_value',
    );
    expect(TableSettings.safeParse({ group: Array(4).fill({ field: 'ok' }) }).success).toBe(false);
  });

  it('forgets what the fields no longer give, and nothing else', () => {
    const settings = TableSettings.parse({
      where: {
        match: 'any',
        rules: [
          { field: 'gone', op: 'filled' },
          { field: 'size', op: 'gt' },
          { rules: [{ field: 'ok', op: 'checked' }] },
        ],
      },
      sort: [{ field: 'gone' }, { field: 'size', desc: true }],
      group: [{ field: 'doc' }],
      summary: { cost: 'sum', title: 'sum' },
      columns: [],
    });
    expect(pruneSettings(F, settings)).toEqual({
      where: { match: 'any', rules: [{ match: 'all', rules: [{ field: 'ok', op: 'checked' }] }] },
      sort: [{ field: 'size', desc: true }],
      summary: { cost: 'sum' },
      columns: [],
    });
  });
});

describe('what is linked, and stages (spec 034)', () => {
  const boxes = [
    { key: 'title', label: 'T', kind: 'text' },
    { key: 'state', label: 'S', kind: 'choice', options: ['on', 'off'] },
    { key: 'size', label: 'N', kind: 'number' },
  ];
  const parts = [
    { key: 'title', label: 'T', kind: 'text' },
    { key: 'box', label: 'B', kind: 'link', target: 'boxes', multiple: true },
  ];
  const values: Record<string, Record<string, unknown>> = {
    b1: { state: 'on', size: 1 },
    b2: { state: 'off', size: 9 },
  };
  const linked = {
    fields: (type: string) => (type === 'boxes' ? boxes : undefined),
    values: (id: string) => values[id],
  };
  const list = [
    { id: 'p1', values: { box: ['b1'] } },
    { id: 'p2', values: { box: ['b1', 'b2'] } },
    { id: 'p3', values: {} },
    { id: 'p4', values: { box: ['gone'] } },
  ];
  const kept = (field: string, op: string, value?: unknown) =>
    whereEntries(
      list,
      parts,
      Where.parse({ rules: [{ field, op, value }] }),
      '2031-01-01',
      linked,
    ).map((e) => e.id);

  it('reads a field of the linked entries: one is enough, « not » means none', () => {
    expect(kept('box.state', 'any', ['off'])).toEqual(['p2']);
    expect(kept('box.state', 'none', ['off'])).toEqual(['p1', 'p3', 'p4']);
    expect(kept('box.size', 'lt', 5)).toEqual(['p1', 'p2']);
    expect(kept('box.size', 'is_not', 1)).toEqual(['p3', 'p4']);
    expect(kept('box.state', 'empty')).toEqual(['p3', 'p4']);
    // What cannot be read filters nothing, and is refused when saved.
    expect(kept('box.gone', 'any', ['off'])).toHaveLength(4);
    const ask = (field: string) =>
      tableProblem(parts, { where: Where.parse({ rules: [{ field, op: 'filled' }] }) }, linked);
    expect(ask('box.state')).toBeNull();
    expect(ask('box.gone')?.code).toBe('unknown_field');
    expect(ask('title.state')?.code).toBe('unknown_field');
  });

  it('follows the choice asked, else the first single one', () => {
    const many = [{ key: 'm', label: 'M', kind: 'choice', options: ['x'], multiple: true }];
    const two = [...many, ...boxes, { key: 'who', label: 'W', kind: 'choice', options: ['z'] }];
    expect(stageOf(two)?.key).toBe('state');
    expect(stageOf(two, 'who')?.key).toBe('who');
    expect(stageOf(two, 'm')?.key).toBe('state');
    expect(stageOf(many)).toBeNull();
    expect(tableProblem(two, { stage: 'm' })?.code).toBe('stage');
  });
});

describe('what a card shows (spec 087)', () => {
  const fields: TableField[] = [
    { key: 'title', label: 'Nom', kind: 'text' },
    { key: 'site', label: 'Site', kind: 'text', format: 'url' },
    { key: 'photo', label: 'Photo', kind: 'file' },
    { key: 'cost', label: 'Prix', kind: 'money' },
  ];
  const keys = (list: TableField[]) => list.map((f) => f.key);
  it('A1, A2: is what was chosen, in order, else what the layout starts with', () => {
    expect(keys(shownFields(fields, ['cost', 'title', 'gone', 'site'], []))).toEqual([
      'cost',
      'site',
    ]);
    expect(keys(shownFields(fields, undefined, [fields[3]!]))).toEqual(['cost']);
    expect(shownFields(fields, [], [fields[3]!])).toEqual([]);
  });
  it('A3, A4: takes its picture from a file before a link, from the field chosen, or from none', () => {
    expect(keys(coverFields(fields))).toEqual(['photo', 'site']);
    expect(keys(coverFields(fields, 'site'))).toEqual(['site']);
    expect(keys(coverFields(fields, 'gone'))).toEqual(['photo', 'site']);
    expect(coverFields(fields, null)).toEqual([]);
    expect(tableProblem(fields, { cover: 'cost' })).toEqual({ code: 'cover', field: 'cost' });
    expect(pruneSettings(fields, { cover: 'cost' })).toEqual({});
    // What filters in one touch is a choice; where entries come from needs no field (spec 141).
    expect(pruneSettings(fields, { chips: 'cost', origin: true })).toEqual({ origin: true });
    expect(pruneSettings(fields, { cover: null, columns: ['gone', 'cost'] })).toEqual({
      cover: null,
      columns: ['cost'],
    });
  });
});

describe('done (spec 041)', () => {
  it('is the option a choice says, else a last option that reads as done (spec 043)', () => {
    const c = (options: string[], done?: string | null) => ({
      key: 'k',
      label: 'K',
      kind: 'choice',
      options,
      ...(done === undefined ? {} : { done }),
    });
    expect(doneOption(c(['À faire', 'Terminé']))).toBe('Terminé');
    expect(doneOption(c(['To do', 'Done']))).toBe('Done');
    expect(doneOption(c(['Courses', 'Santé']))).toBeNull();
    expect(doneOption(c(['Reçu', 'Payé', 'Archivé'], 'Payé'))).toBe('Payé');
    expect(doneOption(c(['À faire', 'Fait'], null))).toBeNull();
    expect(doneOf([c(['Courses', 'Santé']), { ...c(['Non', 'Fait']), key: 's' }])?.key).toBe('s');
  });
  it('is the first box, else the last stage, else nothing', () => {
    expect(doneOf(F)?.key).toBe('ok');
    const stages = F.filter((f) => f.kind !== 'checkbox');
    expect(doneOf(stages)?.key).toBe('state');
    expect(doneOf(F.filter((f) => f.kind === 'text'))).toBeNull();
    const state = doneOf(stages)!;
    expect([{ state: 'over' }, { state: 'going' }, {}].map((v) => isDone(state, v))).toEqual([
      true,
      false,
      false,
    ]);
    expect(isDone(doneOf(F)!, { ok: true })).toBe(true);
    expect(isDone(doneOf(F)!, {})).toBe(false);
  });
});
