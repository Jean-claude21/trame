import { describe, expect, it } from 'vitest';
import { notion } from './index.ts';

const now = Date.parse('2027-01-10T10:00:00Z');
const text = (t: string) => [{ type: 'text', plain_text: t }];
const SOURCE = {
  object: 'data_source',
  id: 'D',
  title: text('Lectures'),
  properties: {
    Nom: { id: 'title', name: 'Nom', type: 'title', title: {} },
    Quand: { id: 'q%3A', name: 'Quand', type: 'date', date: {} },
    État: {
      id: 'st',
      name: 'État',
      type: 'status',
      status: { options: [{ name: 'À lire' }, { name: 'Lu' }], groups: [] },
    },
    Genre: { id: 'ge', name: 'Genre', type: 'multi_select', multi_select: { options: [] } },
    Total: { id: 'to', name: 'Total', type: 'formula', formula: {} },
  },
};
const PAGE = {
  object: 'page',
  id: 'p1',
  url: 'https://www.notion.so/p1',
  in_trash: false,
  properties: {
    Nom: { id: 'title', type: 'title', title: text('Germinal') },
    Quand: {
      id: 'q%3A',
      type: 'date',
      date: { start: '2027-01-12T09:00:00.000+01:00', end: null, time_zone: null },
    },
    État: { id: 'st', type: 'status', status: { name: 'À lire' } },
    Total: { id: 'to', type: 'formula', formula: { type: 'number', number: 3 } },
  },
};

function fake(answers: unknown[]) {
  const asked: { path: string; method: string; body: Record<string, never> }[] = [];
  const http = (async (url: string, init?: RequestInit) => {
    asked.push({
      path: new URL(url).pathname,
      method: init?.method ?? 'GET',
      body: init?.body ? JSON.parse(String(init.body)) : {},
    });
    const answer = answers.shift();
    return typeof answer === 'number'
      ? Response.json({ object: 'error', code: 'unauthorized', message: 'no' }, { status: answer })
      : Response.json(answer);
  }) as typeof fetch;
  return { tool: notion({ fetch: http }), asked };
}
const ask = {
  place: 'D',
  cursor: null as string | null,
  details: [],
  timeZone: 'Europe/Paris',
  now,
};
const page = (results: unknown[], next: string | null = null) => ({
  object: 'list',
  results,
  has_more: next !== null,
  next_cursor: next,
});

describe('a Notion database in the engine’s words (spec 110)', () => {
  it('says its properties, and leaves out what Trame cannot hold', async () => {
    const { tool } = fake([SOURCE]);
    expect(await tool.details('key', 'D')).toEqual([
      { key: 'title', label: 'Nom', kind: 'text', settings: {} },
      { key: 'q%3A', label: 'Quand', kind: 'date', settings: { time: true, end: true } },
      { key: 'st', label: 'État', kind: 'choice', settings: { options: ['À lire', 'Lu'] } },
    ]);
  });

  it('reads everything first, then what changed, and everything again the next day', async () => {
    const { tool, asked } = fake([page([PAGE], 'n'), page([]), page([PAGE]), page([])]);
    const first = await tool.changes('key', ask);
    expect(first).toMatchObject({
      whole: true,
      items: [
        { id: 'p1', values: { title: 'Germinal', 'q%3A': '2027-01-12T09:00', st: 'À lire' } },
      ],
    });
    const soon = await tool.changes('key', { ...ask, cursor: first.cursor, now: now + 3_600_000 });
    expect(soon.whole).toBe(false);
    expect(asked[2]!.body).toMatchObject({
      filter: { last_edited_time: { on_or_after: '2027-01-10T09:55:00.000Z' } },
    });
    const later = { ...ask, cursor: soon.cursor, now: now + 21 * 3_600_000 };
    expect((await tool.changes('key', later)).whole).toBe(true);
    expect(asked[3]!.body).not.toHaveProperty('filter');
    expect(new Set(asked.map((a) => a.path))).toEqual(new Set(['/v1/data_sources/D/query']));
  });

  it('writes only what changed, each in its own shape', async () => {
    const { tool, asked } = fake([SOURCE, PAGE, 401]);
    const values = { title: 'X'.repeat(2500), 'q%3A': '2027-01-12T00:00', st: 'Lu' };
    await tool.write('key', { ...ask, item: 'p1', values, changed: ['title', 'q%3A'] });
    const { properties } = asked[1]!.body as unknown as {
      properties: Record<string, { title?: unknown[]; date?: unknown }>;
    };
    expect(Object.keys(properties)).toEqual(['title', 'q%3A']);
    expect(properties.title!.title).toHaveLength(2);
    expect(properties['q%3A']!.date).toEqual({ start: '2027-01-12', end: null });
    await expect(tool.places('bad')).rejects.toMatchObject({ status: 401 });
  });
});
