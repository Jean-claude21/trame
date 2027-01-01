import { TodoistApi, TodoistRequestError, type Task } from '@todoist/sdk';

/**
 * A Todoist project in the words of the sync engine (`Translation` of features/sync), through Doist's
 * own library. Only the chosen project is asked for: the call that brings back a whole account at once
 * is left aside.
 */
type Value = string | number | boolean | string[] | null;
type Values = Record<string, Value>;
interface Reading {
  place: string;
  cursor: string | null;
  timeZone: string;
  now: number;
  /** What is already followed there, as it was last read. */
  known: Map<string, Values>;
}
interface Writing {
  follow: string;
  place: string;
  item: string | null;
  entry: string;
  values: Values;
  changed: string[];
  timeZone: string;
}

const DAY = 86_400_000;
const WORDS = {
  fr: { title: 'Titre', due: 'Échéance', notes: 'Description', done: 'Fait' },
  en: { title: 'Title', due: 'Due', notes: 'Description', done: 'Done' },
};

/** An instant as the clock shows it there: `2027-01-12T09:00`. */
export function clockAt(instant: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(instant));
  return parts.replace(' ', 'T');
}
/** The instant a clock showed this, in UTC. */
export function instantOf(local: string, timeZone: string): string {
  const wanted = Date.parse(`${local}:00Z`);
  let at = wanted;
  // Twice: the first guess may fall on the other side of a change of hour.
  for (let n = 0; n < 2; n++)
    at += wanted - Date.parse(`${clockAt(new Date(at).toISOString(), timeZone)}:00Z`);
  return new Date(at).toISOString().replace('.000Z', 'Z');
}

/** Failures as the engine reads them: the status, nothing of the answer. */
const said = async <T>(ask: Promise<T>): Promise<T> => {
  try {
    return await ask;
  } catch (error) {
    const status = error instanceof TodoistRequestError ? error.httpStatusCode : undefined;
    throw Object.assign(new Error(`todoist refused (${status ?? 'no answer'})`), { status });
  }
};
const statusOf = (error: unknown) => (error as { status?: number }).status;

export function todoist(options: { api?: (key: string) => TodoistApi } = {}) {
  const open = options.api ?? ((key: string) => new TodoistApi(key));
  const item = (t: Task, place: string, timeZone: string) => {
    const due = t.due?.datetime ?? t.due?.date ?? null;
    return {
      id: t.id,
      values: {
        title: t.content,
        due: !due ? null : due.endsWith('Z') ? clockAt(due, timeZone) : due.slice(0, 16),
        notes: t.description || null,
        done: t.checked,
      } as Values,
      link: t.url,
      // Moved to another project, it is no longer there.
      gone: t.isDeleted || t.projectId !== place,
    };
  };
  return {
    places: async (access: string) => {
      const api = open(access);
      const out: { id: string; name: string }[] = [];
      let cursor: string | null = null;
      do {
        const page: Awaited<ReturnType<TodoistApi['getProjects']>> = await said(
          api.getProjects({ limit: 200, ...(cursor ? { cursor } : {}) }),
        );
        out.push(...page.results.map((p) => ({ id: p.id, name: p.name })));
        cursor = page.nextCursor;
      } while (cursor && out.length < 1000);
      return out;
    },
    details: async (_access: string, _place: string, locale: 'fr' | 'en') => [
      { key: 'title', label: WORDS[locale].title, kind: 'text' as const },
      {
        key: 'due',
        label: WORDS[locale].due,
        kind: 'date' as const,
        settings: { deadline: true, time: true },
      },
      { key: 'notes', label: WORDS[locale].notes, kind: 'text' as const, settings: { long: true } },
      { key: 'done', label: WORDS[locale].done, kind: 'checkbox' as const },
    ],
    changes: async (access: string, ask: Reading) => {
      const api = open(access);
      const found = new Map<string, Task>();
      let cursor: string | null = null;
      do {
        const page: Awaited<ReturnType<TodoistApi['getTasks']>> = await said(
          api.getTasks({ projectId: ask.place, limit: 200, ...(cursor ? { cursor } : {}) }),
        );
        for (const t of page.results) found.set(t.id, t);
        cursor = page.nextCursor;
      } while (cursor && found.size < 2000);
      const items = [...found.values()].map((t) => item(t, ask.place, ask.timeZone));
      // A list of what is to do says nothing of what was ticked or deleted: each one missing is asked
      // for. Those already done were ticked before; they come back in the list if they are reopened.
      const missing = [...ask.known].filter(([id, v]) => !found.has(id) && v.done !== true);
      const ticked = new Map<string, Task>();
      if (missing.length && ask.cursor) {
        const since = new Date(Math.max(Date.parse(ask.cursor), ask.now - 89 * DAY)).toISOString();
        const until = new Date(ask.now + DAY).toISOString();
        let next: string | null = null;
        do {
          const page: Awaited<ReturnType<TodoistApi['getCompletedTasksByCompletionDate']>> =
            await said(
              api.getCompletedTasksByCompletionDate({
                since,
                until,
                projectId: ask.place,
                limit: 200,
                ...(next ? { cursor: next } : {}),
              }),
            );
          for (const t of page.items) ticked.set(t.id, t);
          next = page.nextCursor;
        } while (next && ticked.size < 2000);
      }
      for (const [id, values] of missing) {
        const done = ticked.get(id);
        if (done) {
          const read = item(done, ask.place, ask.timeZone);
          items.push({ ...read, values: { ...read.values, done: true }, gone: false });
          continue;
        }
        const one = await said(api.getTask(id)).catch((error: unknown) => {
          if (statusOf(error) === 404) return null;
          throw error;
        });
        items.push(one ? item(one, ask.place, ask.timeZone) : { id, values, link: '', gone: true });
      }
      return {
        items: items.map((i) => ({ ...i, link: i.link || null })),
        cursor: new Date(ask.now - DAY).toISOString(),
        whole: false,
      };
    },
    write: async (access: string, ask: Writing) => {
      const api = open(access);
      const has = (key: string) => ask.changed.includes(key);
      const { title, due, notes, done } = ask.values;
      const day = typeof due === 'string' ? due.slice(0, 10) : '';
      const hour = typeof due === 'string' ? due.slice(11, 16) : '';
      const when = !has('due')
        ? {}
        : !day
          ? { dueString: 'no date' as const }
          : !hour || hour === '00:00'
            ? { dueDate: day }
            : { dueDatetime: instantOf(`${day}T${hour}`, ask.timeZone) };
      const words = {
        ...(has('title') ? { content: String(title ?? '…') } : {}),
        ...(has('notes') ? { description: String(notes ?? '') } : {}),
      };
      let id = ask.item;
      if (!id)
        // The same number each time: cut in the middle, the same task is not made twice.
        id = (
          await said(
            api.addTask(
              {
                content: String(title ?? '…'),
                projectId: ask.place,
                ...(notes ? { description: String(notes) } : {}),
                ...(day ? when : {}),
              },
              ask.entry,
            ),
          )
        ).id;
      else if (has('title') || has('notes') || has('due'))
        await said(api.updateTask(id, { ...words, ...when }));
      if (has('done') && (ask.item || done))
        await said(done ? api.closeTask(id) : api.reopenTask(id));
      const now = await said(api.getTask(id));
      return item(now, ask.place, ask.timeZone);
    },
  };
}
