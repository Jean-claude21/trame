import { Client, type GetDataSourceResponse, type PageObjectResponse } from '@notionhq/client';

/**
 * A Notion database in the words of the sync engine (`Translation` of features/sync), through Notion's
 * own library: it waits and tries again by itself when Notion asks to slow down.
 */
type Value = string | number | boolean | string[] | null;
type Values = Record<string, Value>;
type Kind = 'text' | 'date' | 'number' | 'money' | 'choice' | 'checkbox';
interface Detail {
  key: string;
  label: string;
  kind: Kind;
  settings?: Record<string, unknown>;
  reads?: true;
}
interface Reading {
  place: string;
  cursor: string | null;
  details: Detail[];
  timeZone: string;
  now: number;
}
interface Writing {
  place: string;
  item: string | null;
  values: Values;
  changed: string[];
  timeZone: string;
}

const VERSION = '2026-03-11';
/** What is missing is only seen by reading everything: once in a while, not each time. */
const WHOLE_EVERY = 20 * 3_600_000;
const OVERLAP = 5 * 60_000;
/** The longest piece of text Notion takes at once. */
const PIECE = 2000;
/** What a choice of Trame can hold. */
const MAX_OPTIONS = 60;
const optionName = (name: string) => name.trim().slice(0, 60);

const clockAt = (instant: string, timeZone: string) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'short' })
    .format(new Date(instant))
    .replace(' ', 'T');
const moment = (v: string, timeZone: string) =>
  v.length === 10 ? v : /Z$|[+-]\d\d:\d\d$/.test(v) ? clockAt(v, timeZone) : v.slice(0, 16);

type Property = PageObjectResponse['properties'][string];
function read(p: Property, timeZone: string): Value | undefined {
  switch (p.type) {
    case 'title':
      return p.title.map((t) => t.plain_text).join('');
    case 'rich_text':
      return p.rich_text.map((t) => t.plain_text).join('') || null;
    case 'number':
      return p.number;
    case 'checkbox':
      return p.checkbox;
    case 'select':
      return p.select ? optionName(p.select.name) : null;
    case 'status':
      return p.status ? optionName(p.status.name) : null;
    case 'multi_select':
      return p.multi_select.map((o) => optionName(o.name));
    case 'url':
      return p.url;
    case 'email':
      return p.email;
    case 'phone_number':
      return p.phone_number;
    case 'date':
      return p.date
        ? [p.date.start, p.date.end]
            .filter((d) => d !== null)
            .map((d) => moment(d, timeZone))
            .join('/')
        : null;
    default:
      return undefined;
  }
}

/** The property as a detail of Trame; null for what Trame cannot hold. */
function detailOf(p: GetDataSourceResponse['properties'][string]): Detail | null {
  const it = (kind: Kind, settings: Record<string, unknown> = {}): Detail => ({
    key: p.id,
    label: p.name.trim() || p.id,
    kind,
    settings,
  });
  const choice = (options: { name: string }[], more = {}) => {
    const names = [...new Set(options.map((o) => optionName(o.name)))].filter(Boolean);
    // None yet, or too many for a choice: nothing would be lost by reading it, only by writing it.
    return names.length && names.length <= MAX_OPTIONS
      ? it('choice', { options: names, ...more })
      : null;
  };
  switch (p.type) {
    case 'title':
      return { ...it('text'), key: 'title' };
    case 'rich_text':
      return it('text', { long: true });
    case 'number':
      return it('number');
    case 'checkbox':
      return it('checkbox');
    case 'date':
      return it('date', { time: true, end: true });
    case 'url':
      return it('text', { format: 'url' });
    case 'email':
      return it('text', { format: 'email' });
    case 'phone_number':
      return it('text', { format: 'phone' });
    case 'select':
      return choice(p.select.options);
    case 'status':
      return choice(p.status.options);
    case 'multi_select':
      return choice(p.multi_select.options, { multiple: true });
    default:
      return null;
  }
}

const pieces = (value: Value) => {
  const text = String(value ?? '');
  const out = [];
  for (let i = 0; i < text.length && out.length < 100; i += PIECE)
    out.push({ text: { content: text.slice(i, i + PIECE) } });
  return out;
};
const named = (v: Value) => (v ? { name: String(v) } : null);

function write(type: string, value: Value, timeZone: string): Record<string, unknown> | null {
  switch (type) {
    case 'title':
    case 'rich_text':
      return { [type]: pieces(value) };
    case 'number':
      return { number: value };
    case 'checkbox':
      return { checkbox: value === true };
    case 'select':
    case 'status':
      return { [type]: named(value) };
    case 'multi_select':
      return { multi_select: (Array.isArray(value) ? value : []).map((name) => ({ name })) };
    case 'url':
    case 'email':
    case 'phone_number':
      return { [type]: value || null };
    case 'date': {
      if (typeof value !== 'string' || !value) return { date: null };
      const [start = '', end = ''] = value.split('/');
      // A whole day is kept as midnight here; Notion wants the day alone.
      const days = [start, end].every((d) => !d || d.length === 10 || d.endsWith('T00:00'));
      const fit = (d: string) =>
        days ? d.slice(0, 10) : d.length === 10 ? `${d}T00:00:00` : `${d}:00`;
      return {
        date: {
          start: fit(start),
          end: end ? fit(end) : null,
          ...(days ? {} : { time_zone: timeZone }),
        },
      };
    }
    default:
      return null;
  }
}

export function notion(options: { fetch?: typeof fetch } = {}) {
  const open = (auth: string) =>
    new Client({
      auth,
      notionVersion: VERSION,
      timeoutMs: 20_000,
      // It says nothing by itself: what fails is told by the engine, without what the page holds.
      logger: () => undefined,
      ...(options.fetch ? { fetch: options.fetch as never } : {}),
    });
  const item = (page: PageObjectResponse, timeZone: string) => {
    const values: Values = {};
    for (const p of Object.values(page.properties)) {
      const value = read(p, timeZone);
      if (value !== undefined) values[p.type === 'title' ? 'title' : p.id] = value;
    }
    return { id: page.id, values, link: page.url, gone: page.in_trash };
  };
  const isPage = (r: { object: string }): r is PageObjectResponse =>
    r.object === 'page' && 'properties' in r;

  return {
    places: async (access: string) => {
      const client = open(access);
      const out: { id: string; name: string }[] = [];
      let cursor: string | undefined;
      do {
        const page = await client.search({
          filter: { property: 'object', value: 'data_source' },
          page_size: 100,
          ...(cursor ? { start_cursor: cursor } : {}),
        });
        for (const r of page.results)
          if (r.object === 'data_source' && 'title' in r)
            out.push({ id: r.id, name: r.title.map((t) => t.plain_text).join('') || '…' });
        cursor = page.next_cursor ?? undefined;
      } while (cursor && out.length < 500);
      return out;
    },
    details: async (access: string, place: string): Promise<Detail[]> => {
      const source = await open(access).dataSources.retrieve({ data_source_id: place });
      const details = Object.values(source.properties)
        .map(detailOf)
        .filter((d) => d !== null);
      // The title first, as in Trame.
      return details.sort((a, b) => Number(b.key === 'title') - Number(a.key === 'title'));
    },
    changes: async (access: string, ask: Reading) => {
      const client = open(access);
      const last = ask.cursor ? (JSON.parse(ask.cursor) as { at: string; whole: number }) : null;
      const everything = !last || ask.now - last.whole > WHOLE_EVERY;
      const items = [];
      let cursor: string | undefined;
      let complete = true;
      do {
        const page = await client.dataSources.query({
          data_source_id: ask.place,
          page_size: 100,
          result_type: 'page',
          ...(everything
            ? {}
            : {
                filter: {
                  timestamp: 'last_edited_time' as const,
                  last_edited_time: { on_or_after: last.at },
                },
              }),
          ...(cursor ? { start_cursor: cursor } : {}),
        });
        items.push(...page.results.filter(isPage).map((p) => item(p, ask.timeZone)));
        cursor = page.next_cursor ?? undefined;
        if (cursor && items.length >= 2000) {
          complete = false;
          break;
        }
      } while (cursor);
      return {
        items,
        cursor: JSON.stringify({
          at: new Date(ask.now - OVERLAP).toISOString(),
          whole: everything ? ask.now : last.whole,
        }),
        whole: everything && complete,
      };
    },
    write: async (access: string, ask: Writing) => {
      const client = open(access);
      const source = await client.dataSources.retrieve({ data_source_id: ask.place });
      const types = new Map(
        Object.values(source.properties).map((p) => [p.type === 'title' ? 'title' : p.id, p]),
      );
      const properties: Record<string, unknown> = {};
      for (const key of ask.changed) {
        const p = types.get(key);
        const value = p && write(p.type, ask.values[key] ?? null, ask.timeZone);
        if (p && value) properties[p.id] = value;
      }
      const made = ask.item
        ? await client.pages.update({ page_id: ask.item, properties: properties as never })
        : await client.pages.create({
            parent: { type: 'data_source_id', data_source_id: ask.place },
            properties: properties as never,
          });
      if (!isPage(made)) throw Object.assign(new Error('notion kept the page'), { status: 403 });
      return item(made, ask.timeZone);
    },
  };
}
