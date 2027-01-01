import { describe, expect, it } from 'vitest';
import { googleFolders, googleTasks } from './index.ts';

const now = Date.parse('2027-01-10T10:00:00Z');
function fake(answers: unknown[]) {
  const asked: { url: URL; method: string; body: unknown }[] = [];
  const http = (async (url: string, init?: RequestInit) => {
    asked.push({
      url: new URL(url),
      method: init?.method ?? 'GET',
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const answer = answers.shift();
    return typeof answer === 'number'
      ? new Response('no', { status: answer })
      : Response.json(answer);
  }) as typeof fetch;
  return { http, asked };
}

describe('Google Tasks in the engine’s words (spec 110)', () => {
  it('reads one list, page by page, then only what changed, deleted ones included', async () => {
    const { http, asked } = fake([
      {
        items: [
          { id: 'a', title: 'Mairie', due: '2027-02-01T00:00:00.000Z', status: 'needsAction' },
        ],
        nextPageToken: 'p2',
      },
      { items: [{ id: 'b', title: 'Livre', status: 'completed', notes: 'Ici' }] },
      { items: [{ id: 'a', deleted: true }] },
    ]);
    const tasks = googleTasks({ fetch: http });
    const ask = { place: 'L/1', cursor: null, now };
    const first = await tasks.changes('key', ask);
    expect(first.items).toEqual([
      {
        id: 'a',
        values: { title: 'Mairie', due: '2027-02-01', notes: null, done: false },
        link: null,
        gone: false,
      },
      {
        id: 'b',
        values: { title: 'Livre', due: null, notes: 'Ici', done: true },
        link: null,
        gone: false,
      },
    ]);
    expect(asked[0]!.url.pathname).toBe('/tasks/v1/lists/L%2F1/tasks');
    expect(asked[0]!.url.searchParams.has('showDeleted')).toBe(false);
    expect(asked[1]!.url.searchParams.get('pageToken')).toBe('p2');
    const next = await tasks.changes('key', { ...ask, cursor: first.cursor });
    expect(asked[2]!.url.searchParams.get('updatedMin')).toBe('2027-01-10T09:55:00.000Z');
    expect(asked[2]!.url.searchParams.get('showDeleted')).toBe('true');
    expect(next.items[0]!.gone).toBe(true);
  });

  it('writes only what changed', async () => {
    const { http, asked } = fake([{ id: 'a', title: 'Mairie', status: 'completed' }, 403]);
    const tasks = googleTasks({ fetch: http });
    const values = { title: 'Mairie', due: null, notes: 'Ici', done: true };
    await tasks.write('key', { place: 'L', item: 'a', values, changed: ['due', 'done'] });
    expect(asked[0]).toMatchObject({ method: 'PATCH', body: { due: null, status: 'completed' } });
    await expect(
      tasks.write('key', { place: 'L', item: null, values, changed: ['title'] }),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe('a folder of Google Drive in the engine’s words (spec 110)', () => {
  it('asks for that folder only, whole, and has nothing to write with', async () => {
    const { http, asked } = fake([
      {
        files: [
          {
            id: 'f',
            name: 'Bail.pdf',
            modifiedTime: '2027-01-02T08:00:00Z',
            webViewLink: 'https://d',
          },
        ],
      },
    ]);
    const folders = googleFolders({ fetch: http });
    const read = await folders.changes('key', { place: "l'un", cursor: null, now });
    expect(asked[0]!.url.searchParams.get('q')).toContain(
      "'l\\'un' in parents and trashed = false",
    );
    expect(read).toMatchObject({
      whole: true,
      items: [{ id: 'f', values: { title: 'Bail.pdf', changed: '2027-01-02' }, link: 'https://d' }],
    });
    expect('write' in folders).toBe(false);
  });
});
