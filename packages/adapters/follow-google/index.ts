/**
 * Google Tasks and the folders of Google Drive in the words of the sync engine (`Translation` of
 * features/sync). Spoken to directly: four calls do not need Google's whole library. No Google type
 * leaves this file.
 */
type Value = string | number | boolean | string[] | null;
type Values = Record<string, Value>;
interface Reading {
  place: string;
  cursor: string | null;
  now: number;
}
interface Writing {
  place: string;
  item: string | null;
  values: Values;
  changed: string[];
}
type Kind = 'text' | 'date' | 'number' | 'money' | 'choice' | 'checkbox';
interface Detail {
  key: string;
  label: string;
  kind: Kind;
  settings?: Record<string, unknown>;
  reads?: true;
}

const TASKS = 'https://tasks.googleapis.com/tasks/v1';
const FILES = 'https://www.googleapis.com/drive/v3/files';
/** Read again a little further back than the last time: clocks differ, and the same thing twice changes nothing. */
const OVERLAP = 5 * 60_000;
/** The most pages of a hundred read at once. */
const PAGES = 20;

class Refused extends Error {
  constructor(readonly status: number) {
    super(`google refused (${status})`);
  }
}

const WORDS = {
  fr: {
    title: 'Titre',
    due: 'Échéance',
    notes: 'Notes',
    done: 'Fait',
    file: 'Nom',
    changed: 'Modifié le',
  },
  en: {
    title: 'Title',
    due: 'Due',
    notes: 'Notes',
    done: 'Done',
    file: 'Name',
    changed: 'Changed on',
  },
};

const caller =
  (http: typeof fetch) =>
  async <T>(access: string, url: string, method = 'GET', json?: unknown): Promise<T> => {
    const response = await http(url, {
      method,
      headers: {
        authorization: `Bearer ${access}`,
        ...(json ? { 'content-type': 'application/json' } : {}),
      },
      ...(json ? { body: JSON.stringify(json) } : {}),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Refused(response.status);
    return (await response.json()) as T;
  };

interface Page<T> {
  items?: T[];
  files?: T[];
  nextPageToken?: string;
}
async function all<T>(
  read: (page: string) => Promise<Page<T>>,
): Promise<{ out: T[]; whole: boolean }> {
  const out: T[] = [];
  let page = '';
  for (let n = 0; n < PAGES; n++) {
    const got = await read(page);
    out.push(...(got.items ?? got.files ?? []));
    if (!got.nextPageToken) return { out, whole: true };
    page = got.nextPageToken;
  }
  return { out, whole: false };
}

interface Task {
  id: string;
  title?: string;
  notes?: string;
  due?: string;
  status?: string;
  deleted?: boolean;
  webViewLink?: string;
}

export function googleTasks(options: { fetch?: typeof fetch } = {}) {
  const call = caller(options.fetch ?? fetch);
  const item = (t: Task) => ({
    id: t.id,
    values: {
      title: t.title ?? '',
      // Google keeps a day there; its hour is always midnight and means nothing.
      due: t.due?.slice(0, 10) ?? null,
      notes: t.notes ?? null,
      done: t.status === 'completed',
    } as Values,
    link: t.webViewLink ?? null,
    gone: t.deleted ?? false,
  });
  return {
    places: async (access: string) =>
      (
        await all<{ id: string; title: string }>((page) =>
          call(access, `${TASKS}/users/@me/lists?maxResults=100${page && `&pageToken=${page}`}`),
        )
      ).out.map((l) => ({ id: l.id, name: l.title })),
    details: async (_access: string, _place: string, locale: 'fr' | 'en'): Promise<Detail[]> => [
      { key: 'title', label: WORDS[locale].title, kind: 'text' },
      { key: 'due', label: WORDS[locale].due, kind: 'date', settings: { deadline: true } },
      { key: 'notes', label: WORDS[locale].notes, kind: 'text', settings: { long: true } },
      { key: 'done', label: WORDS[locale].done, kind: 'checkbox' },
    ],
    changes: async (access: string, ask: Reading) => {
      const query = new URLSearchParams({
        maxResults: '100',
        showCompleted: 'true',
        showHidden: 'true',
        ...(ask.cursor ? { updatedMin: ask.cursor, showDeleted: 'true' } : {}),
      });
      const { out } = await all<Task>((page) => {
        if (page) query.set('pageToken', page);
        return call(access, `${TASKS}/lists/${encodeURIComponent(ask.place)}/tasks?${query}`);
      });
      return {
        items: out.map(item),
        cursor: new Date(ask.now - OVERLAP).toISOString(),
        whole: false,
      };
    },
    write: async (access: string, ask: Writing) => {
      const has = (key: string) => ask.changed.includes(key);
      const { title, due, notes, done } = ask.values;
      const body = {
        ...(has('title') ? { title: String(title ?? '').slice(0, 1024) } : {}),
        ...(has('due') ? { due: due ? `${String(due).slice(0, 10)}T00:00:00.000Z` : null } : {}),
        ...(has('notes') ? { notes: notes ? String(notes).slice(0, 8192) : '' } : {}),
        ...(has('done') ? { status: done ? 'completed' : 'needsAction' } : {}),
      };
      const at = `${TASKS}/lists/${encodeURIComponent(ask.place)}/tasks`;
      return item(
        ask.item
          ? await call<Task>(access, `${at}/${encodeURIComponent(ask.item)}`, 'PATCH', body)
          : await call<Task>(access, at, 'POST', body),
      );
    },
  };
}

interface File {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}
const FOLDER = 'application/vnd.google-apps.folder';
const literal = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** A folder of the person's Drive: its files by name, date and link. Nothing is ever written there. */
export function googleFolders(options: { fetch?: typeof fetch } = {}) {
  const call = caller(options.fetch ?? fetch);
  const list = (access: string, q: string, more: string) => (page: string) =>
    call<Page<File>>(
      access,
      `${FILES}?${new URLSearchParams({
        q,
        pageSize: '100',
        fields: 'nextPageToken,files(id,name,modifiedTime,webViewLink)',
        orderBy: more,
        ...(page ? { pageToken: page } : {}),
      })}`,
    );
  return {
    places: async (access: string) => {
      const folders = `mimeType = '${FOLDER}' and trashed = false and 'me' in owners`;
      const found = await all<File>(list(access, folders, 'name_natural'));
      return found.out.map((f) => ({ id: f.id, name: f.name }));
    },
    details: async (_access: string, _place: string, locale: 'fr' | 'en'): Promise<Detail[]> => [
      { key: 'title', label: WORDS[locale].file, kind: 'text', reads: true },
      { key: 'changed', label: WORDS[locale].changed, kind: 'date', reads: true },
    ],
    changes: async (access: string, ask: Reading) => {
      const inside = `${literal(ask.place)} in parents and trashed = false and mimeType != '${FOLDER}'`;
      const { out, whole } = await all<File>(list(access, inside, 'modifiedTime desc'));
      return {
        items: out.map((f) => ({
          id: f.id,
          values: { title: f.name, changed: f.modifiedTime?.slice(0, 10) ?? null } as Values,
          link: f.webViewLink ?? null,
          gone: false,
        })),
        cursor: null,
        whole,
      };
    },
  };
}
