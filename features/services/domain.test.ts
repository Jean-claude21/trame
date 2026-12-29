import { describe, expect, it } from 'vitest';
import {
  dataIn,
  filesIn,
  filled,
  fitted,
  guessed,
  keyOf,
  listsIn,
  partsOf,
  rowsOf,
  sameAddress,
  settle,
  uniqueIn,
  withFiles,
} from './index.ts';

const digest = (t: string) => `#${t.length}`;
const clock = (d: Date) => d.toISOString().slice(0, 16);
const JOBS = {
  status: 200,
  body: {
    meta: { next: 'abc' },
    data: [
      {
        id: 'j1',
        title: 'Engineer',
        posted_at: '2026-12-01T10:00:00Z',
        company: { name: 'Acme' },
        url: 'https://www.a.test/j1?utm_source=x',
      },
      { id: 'j2', title: 'Designer', company: { name: 'Bolt' }, url: 'https://a.test/j2' },
    ],
  },
};

describe('rows of an answer (C1)', () => {
  it('reads JSON alone, inside words, and inside itself', () => {
    expect(rowsOf(dataIn(JSON.stringify(JOBS)))).toHaveLength(2);
    expect(rowsOf(dataIn(`Here it is [ok]:\n${JSON.stringify(JOBS)}\nDone.`))).toHaveLength(2);
    expect(rowsOf(dataIn(JSON.stringify({ body: JSON.stringify(JOBS.body) })))).toHaveLength(2);
    expect(rowsOf(dataIn('[{"a":1}]'))).toEqual([{ a: 1 }]);
    expect(dataIn('Nothing found.')).toBeNull();
    expect(rowsOf(null)).toEqual([]);
  });
  it('finds the list, its parts and what names a row', () => {
    expect(listsIn(JOBS)).toEqual([{ path: 'body.data', count: 2 }]);
    const rows = rowsOf(JOBS);
    expect(partsOf(rows).map((p) => p.path)).toEqual([
      'id',
      'title',
      'posted_at',
      'company.name',
      'url',
    ]);
    expect(uniqueIn(rows)).toBe('id');
    expect(uniqueIn([{ url: 'https://a.test/1' }, { url: 'https://a.test/2' }])).toBe('url');
    expect(uniqueIn([{ price: 3 }, { price: 3 }])).toBeUndefined();
    // Without a name of its own, a row is known by what it holds.
    expect(keyOf({ price: 3 }, undefined, digest)).toMatch(/^#/);
  });
  it('proposes a field for each part', () => {
    const fields = [
      { key: 'title', label: 'Poste', kind: 'text' },
      { key: 'entreprise', label: 'Entreprise', kind: 'text' },
      { key: 'lien', label: 'Lien', kind: 'text' },
      { key: 'etat', label: 'État', kind: 'choice' },
      { key: 'jour', label: 'Publiée le', kind: 'date' },
    ];
    expect(guessed(fields, partsOf(rowsOf(JOBS)))).toEqual({
      title: 'title',
      entreprise: 'company.name',
      lien: 'url',
      jour: 'posted_at',
    });
  });
});

describe('a part as its field takes it (C2)', () => {
  const fit = (field: object, value: unknown) => fitted(field as never, value, clock);
  it('numbers and money', () => {
    expect(fit({ kind: 'number' }, '1 234,50 vues')).toBe(1234.5);
    expect(fit({ kind: 'number' }, '1,234')).toBe(1234);
    expect(fit({ kind: 'number' }, '1.234.567')).toBe(1234567);
    expect(fit({ kind: 'money', currency: 'EUR' }, '89,90 €')).toEqual({
      amount: '89.90',
      currency: 'EUR',
    });
    expect(fit({ kind: 'money', currency: 'EUR' }, { amount: '12', currency: 'USD' })).toEqual({
      amount: '12.00',
      currency: 'USD',
    });
    expect(fit({ kind: 'money', currency: 'EUR' }, 'gratuit')).toBeUndefined();
  });
  it('dates, never a guess between day and month', () => {
    expect(fit({ kind: 'date' }, '2026-11-13T06:00:00+00:00')).toBe('2026-11-13');
    expect(fit({ kind: 'date', time: true }, '2026-11-13T06:00:00Z')).toBe('2026-11-13T06:00');
    expect(fit({ kind: 'date' }, 'Tue, 29 Dec 2026 10:00:00 GMT')).toBe('2026-12-29');
    expect(fit({ kind: 'date' }, '1798538400')).toMatch(/^2026-/);
    expect(fit({ kind: 'date' }, '25/12/2026')).toBe('2026-12-25');
    expect(fit({ kind: 'date' }, '03/04/2026')).toBeUndefined();
    expect(fit({ kind: 'date' }, 'il y a 3 jours')).toBeUndefined();
  });
  it('choices only among the options, words without tags', () => {
    expect(fit({ kind: 'choice', options: ['CDI', 'Alternance'] }, 'alternance')).toBe(
      'Alternance',
    );
    expect(fit({ kind: 'choice', options: ['CDI'] }, 'Stage')).toBeUndefined();
    expect(fit({ kind: 'text' }, '<b>Un</b>\n poste')).toBe('Un poste');
    expect(fit({ kind: 'link' }, 'x')).toBeUndefined();
  });
});

describe('each row once (C3, C4, C5)', () => {
  const none = { follow: [], same: [] };
  it('knows an address whatever follows the visitor', () => {
    expect(sameAddress('https://www.a.test/j1/?utm_source=x&b=2&a=1')).toBe('a.test/j1?a=1&b=2');
    expect(sameAddress('pas une adresse')).toBeNull();
  });
  it('already brought, deleted, already there by its address, new', () => {
    const fate = settle(
      [
        { key: 'j1', values: { title: 'A' } },
        { key: 'j2', values: { title: 'B' } },
        { key: 'j3', values: { title: 'C', lien: 'https://www.a.test/3?utm_medium=m' } },
        { key: 'j4', values: { title: 'D' } },
        { key: 'j4', values: { title: 'D' } },
      ],
      new Map([
        ['j1', 'e1'],
        ['j2', 'gone'],
      ]),
      [
        { id: 'e1', values: { title: 'mine' } },
        { id: 'e3', values: { title: 'by hand', lien: 'https://a.test/3' } },
      ],
      none,
    );
    expect(fate.create.map((c) => c.key)).toEqual(['j4']);
    expect(fate.link).toEqual([{ key: 'j3', entry: 'e3' }]);
    expect(fate).toMatchObject({ known: 3, update: [], ask: [] });
  });
  it('only the followed fields change; one that looks the same is asked', () => {
    const fate = settle(
      [
        { key: 'v1', values: { title: 'Autre titre', vues: 20 } },
        { key: 'v2', values: { title: 'Le  Même', lieu: 'Paris' } },
      ],
      new Map([['v1', 'e1']]),
      [
        { id: 'e1', values: { title: 'Mon titre', vues: 10 } },
        { id: 'e2', values: { title: 'le même', lieu: 'PARIS' } },
      ].map((e) => ({ ...e, values: { ...e.values, title: e.values.title } })),
      { follow: ['vues'], same: ['title', 'lieu'] },
    );
    expect(fate.update).toEqual([{ entry: 'e1', values: { vues: 20 } }]);
    expect(fate.ask.map((a) => a.key)).toEqual(['v2']);
  });
});

describe('what is sent', () => {
  it('puts the days in, at any depth', () => {
    const days = { today: '2026-12-29', last: '2026-12-28' };
    expect(
      filled({ q: 'after:{today-7}', deep: [{ from: '{last}' }], n: 3, k: '{other}' }, days),
    ).toEqual({
      q: 'after:2026-12-22',
      deep: [{ from: '2026-12-28' }],
      n: 3,
      k: '{other}',
    });
  });
  it('puts the files in as it leaves (C9)', () => {
    const id = '0f6f1a34-0f3c-4a73-9d3c-1f2f3a4b5c6d';
    const input = { files: [{ data: `{file:${id}:content}`, as: `{file:${id}:name}` }] };
    expect(filesIn(input)).toEqual([id]);
    expect(
      withFiles(input, new Map([[id, { content: 'QQ==', name: 'cv.pdf', type: 'x' }]])),
    ).toEqual({
      files: [{ data: 'QQ==', as: 'cv.pdf' }],
    });
  });
});
