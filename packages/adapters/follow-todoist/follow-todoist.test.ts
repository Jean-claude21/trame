import { describe, expect, it } from 'vitest';
import { TodoistRequestError, type Task, type TodoistApi } from '@todoist/sdk';
import { clockAt, instantOf, todoist } from './index.ts';

const now = Date.parse('2027-01-10T10:00:00Z');
const task = (id: string, more: Partial<Task> = {}): Task =>
  ({
    id,
    content: `Tâche ${id}`,
    description: '',
    projectId: 'P',
    checked: false,
    isDeleted: false,
    due: null,
    url: `https://app.todoist.com/app/task/${id}`,
    ...more,
  }) as Task;

function fake(tasks: Map<string, Task>) {
  const calls: unknown[][] = [];
  const api = {
    getTasks: async (ask: { projectId: string }) => {
      calls.push(['getTasks', ask.projectId]);
      const results = [...tasks.values()].filter(
        (t) => t.projectId === ask.projectId && !t.checked,
      );
      return { results, nextCursor: null };
    },
    getCompletedTasksByCompletionDate: async (ask: { projectId: string }) => {
      calls.push(['completed', ask.projectId]);
      const items = [...tasks.values()].filter((t) => t.projectId === ask.projectId && t.checked);
      return { items, nextCursor: null };
    },
    getTask: async (id: string) => {
      const t = tasks.get(id);
      if (!t) throw new TodoistRequestError('no', 404);
      return t;
    },
    addTask: async (args: object, requestId: string) => {
      calls.push(['addTask', args, requestId]);
      tasks.set('new', task('new', args as Partial<Task>));
      return tasks.get('new');
    },
    updateTask: async (...args: unknown[]) => void calls.push(['updateTask', ...args]),
    closeTask: async (id: string) => void calls.push(['closeTask', id]),
  };
  return { calls, tool: todoist({ api: () => api as unknown as TodoistApi }) };
}

describe('Todoist in the engine’s words (spec 110)', () => {
  it('tells ticked, moved and deleted apart, from the chosen project only', async () => {
    const tasks = new Map([
      ['a', task('a', { due: { date: '2027-01-12', isRecurring: false, string: '' } })],
      ['b', task('b', { checked: true })],
      ['c', task('c', { projectId: 'Q' })],
      ['old', task('old', { checked: true })],
    ]);
    const { tool, calls } = fake(tasks);
    const known = new Map(
      ['a', 'b', 'c', 'd'].map((id) => [id, { title: id, done: false }] as const),
    ) as Map<string, { title: string; done: boolean }>;
    known.set('old', { title: 'old', done: true });
    const read = await tool.changes('key', {
      place: 'P',
      cursor: '2027-01-09T00:00:00Z',
      timeZone: 'Europe/Paris',
      now,
      known,
    });
    const of = (id: string) => read.items.find((i) => i.id === id);
    expect(of('a')).toMatchObject({ gone: false, values: { due: '2027-01-12', done: false } });
    expect(of('b')).toMatchObject({ gone: false, values: { done: true } });
    expect(of('c')).toMatchObject({ gone: true });
    expect(of('d')).toMatchObject({ gone: true });
    expect(of('old')).toBeUndefined();
    expect(new Set(calls.map((c) => c[1]))).toEqual(new Set(['P']));
  });

  it('writes only what changed, and makes a task once', async () => {
    const { tool, calls } = fake(new Map([['a', task('a')]]));
    const base = { follow: 'f', place: 'P', entry: 'e1', timeZone: 'Europe/Paris' };
    const values = { title: 'T', due: '2027-07-12T09:00', notes: null, done: true };
    await tool.write('key', { ...base, item: 'a', values, changed: ['due', 'done'] });
    expect(calls).toEqual([
      ['updateTask', 'a', { dueDatetime: '2027-07-12T07:00:00Z' }],
      ['closeTask', 'a'],
    ]);
    calls.length = 0;
    const day = { ...values, due: '2027-07-12T00:00', done: false };
    await tool.write('key', {
      ...base,
      item: null,
      values: day,
      changed: ['title', 'due', 'done'],
    });
    expect(calls).toEqual([
      ['addTask', { content: 'T', projectId: 'P', dueDate: '2027-07-12' }, 'e1'],
    ]);
  });

  it('goes from a clock to an instant and back, around a change of hour', () => {
    for (const local of ['2027-01-12T09:00', '2027-07-12T09:00', '2027-03-28T03:30'])
      expect(clockAt(instantOf(local, 'Europe/Paris'), 'Europe/Paris')).toBe(local);
  });
});
