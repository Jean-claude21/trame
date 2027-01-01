import type { Detail, Item, Translation } from '@trame/sync';
import type { CalendarClient, RemoteEvent } from './domain.ts';
import { spanOfWhen, whenOfSpan } from './mirror.ts';

/** The person's main calendar. */
export const PLACE = { id: 'primary', name: 'Agenda' };
const DAY = 86_400_000;
// Not the past: yesterday still counts wherever the person is.
const since = (now: number) => new Date(now - DAY).toISOString().slice(0, 10);

/**
 * The calendar in the words of the common engine (spec 110): an event is a title and a date, the date
 * said as the list's field can hold it (`exact`: with hours and an end).
 */
export function calendarTranslation(client: CalendarClient): Translation {
  const item = (e: RemoteEvent, from: string | null): Item => ({
    id: e.id,
    values: { title: e.title, when: whenOfSpan(e, { time: true, end: true }) },
    link: null,
    gone: e.cancelled,
    entry: e.entry,
    ...(e.recurring || (from && e.end <= from) ? { passing: true as const } : {}),
  });
  const details: Detail[] = [
    { key: 'title', label: 'Title', kind: 'text' },
    { key: 'when', label: 'When', kind: 'date', settings: { time: true, end: true } },
  ];
  return {
    places: async () => [PLACE],
    details: async () => details,
    changes: async (access, ask) => {
      const from = since(ask.now);
      const read = await client.changes(access, {
        cursor: ask.cursor,
        from,
        tz: ask.timeZone,
      });
      return { items: read.events.map((e) => item(e, from)), cursor: read.cursor, whole: false };
    },
    write: async (access, ask) =>
      item(
        await client.write(access, {
          // The same entry always writes the same event, even when a run was cut in the middle.
          id: ask.item ?? `trame${ask.follow}${ask.entry}`.replaceAll('-', ''),
          known: ask.item !== null,
          entry: ask.entry,
          title: String(ask.values.title ?? ''),
          ...spanOfWhen(String(ask.values.when)),
          tz: ask.timeZone,
          url: ask.url,
        }),
        null,
      ),
    remove: (access, _place, id) => client.remove(access, id),
    holds: (values, known, now) =>
      Boolean(values.when) && (known || spanOfWhen(String(values.when)).end > since(now)),
    clears: ['when'],
    watch: (access, door) => client.watch(access, door),
    unwatch: (access, door) => client.unwatch(access, door),
    hookToken: (headers) => client.hookToken(headers),
  };
}
