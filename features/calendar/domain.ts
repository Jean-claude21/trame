import { z } from 'zod';

/** Someone invited to an event, the person themself left out (spec 084). */
export const EventGuest = z.object({
  email: z.string(),
  name: z.string().optional(),
  answer: z.enum(['yes', 'no', 'maybe', 'waiting']),
});
export type EventGuest = z.infer<typeof EventGuest>;

/** One event of the person's own calendar, as the agenda shows it, read on display. */
export const CalendarEvent = z.object({
  id: z.string(),
  title: z.string(),
  /** ISO date-time, or YYYY-MM-DD for an all-day event. */
  start: z.string(),
  end: z.string(),
  allDay: z.boolean(),
  link: z.string().nullable(),
  place: z.string().optional(),
  /** Where it is joined on video. */
  meet: z.string().optional(),
  guests: z.array(EventGuest).optional(),
  /** Which of the person's calendars it is in; the main one without it. */
  calendar: z.string().optional(),
});
export type CalendarEvent = z.infer<typeof CalendarEvent>;

/** The longest period one read may ask for: a month view with its edges. */
export const MAX_RANGE_DAYS = 62;
/** At most this many events in one read. */
export const MAX_EVENTS = 250;

const day = z.iso.date();

/** A period to read, from the first day to the last (inclusive), in the person's time zone. */
export const AgendaRange = z
  .object({ from: day, to: day, tz: z.string().min(1).max(64).default('UTC') })
  .refine((r) => r.from <= r.to, { message: 'range_reversed' })
  .refine((r) => (Date.parse(r.to) - Date.parse(r.from)) / 86_400_000 < MAX_RANGE_DAYS, {
    message: 'range_too_long',
  });
export type AgendaRange = z.infer<typeof AgendaRange>;

/** One of the person's calendars, as the service names and colours it. */
export interface OwnCalendar {
  id: string;
  name: string;
  /** `#rrggbb`, as the person sees it there. */
  color: string;
  primary: boolean;
}
/** The calendars to show, by their ids. */
export const ChosenCalendars = z.object({
  calendars: z.array(z.string().min(1).max(300)).max(30),
});

/** What the agenda can say about the calendar: off, connected, or to reconnect. */
export type CalendarState = 'unavailable' | 'off' | 'connected' | 'broken';

/** The answer of a read: the events, or why there are none. */
export interface CalendarRead {
  state: CalendarState | 'unreachable';
  events: CalendarEvent[];
  /** The calendars read; empty when Trame may not list them. */
  calendars?: OwnCalendar[];
  /** The names of those that did not answer. */
  missing?: string[];
}

/**
 * The person's calendar as Trame needs it (an adapter speaks the provider's API). `events` throws
 * `CalendarRefused` with `revoked: true` when the access is gone for good.
 */
export interface CalendarClient {
  authUrl(state: string): string;
  exchange(code: string): Promise<{
    refreshToken: string;
    accessToken: string;
    expiresAt: number;
    email: string;
    /** Whether the person let Trame write events too. */
    writes: boolean;
    /** Whether the person let Trame read the list of their calendars. */
    lists: boolean;
  }>;
  refresh(refreshToken: string): Promise<{ accessToken: string; expiresAt: number }>;
  revoke(refreshToken: string): Promise<void>;
  /** The person's calendars, the main one first. */
  calendars(access: string): Promise<OwnCalendar[]>;
  /** The events of a period in one calendar; the main one without an id. */
  events(
    access: string,
    range: { from: string; to: string; tz: string },
    calendar?: string,
  ): Promise<CalendarEvent[]>;
  /** What changed since `cursor`, or every event from a day on without one. */
  changes(
    access: string,
    ask: { cursor: string | null; from: string; tz: string },
  ): Promise<{ events: RemoteEvent[]; cursor: string | null }>;
  /** Writes one event; `known` when it exists already. */
  write(
    access: string,
    event: EventToWrite,
  ): Promise<RemoteEvent & Partial<Pick<CalendarEvent, 'link' | 'place' | 'meet' | 'guests'>>>;
  /** `tell`: its guests are told by the service. */
  remove(access: string, id: string, tell?: boolean): Promise<void>;
  /** Asks the service to knock at `address` when an event changes; `token` comes back with it. */
  watch(
    access: string,
    door: { channel: string; token: string; address: string },
  ): Promise<{ resource: string; expiresAt: number }>;
  unwatch(access: string, door: { channel: string; resource: string }): Promise<void>;
  /** The token of a knock, or null when it says nothing changed. */
  hookToken(headers: Headers): string | null;
}

/** An event as the sync reads it: days, or local times in the person's zone; the end is left out. */
export interface RemoteEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  cancelled: boolean;
  recurring: boolean;
  updated: number;
  /** The entry it was written for, when Trame wrote it. */
  entry: string | null;
}
export interface EventToWrite {
  id: string;
  known: boolean;
  /** The entry it is the date of; null for an event of its own (spec 081). */
  entry: string | null;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  tz: string;
  url: string;
  place?: string | undefined;
  notes?: string | undefined;
  /** The whole list of guests, by address; those already there keep their answer. */
  guests?: string[] | undefined;
  meet?: boolean | undefined;
  /** The guests are told by the service. */
  tell?: boolean | undefined;
}

const LOCAL = /^\d{4}-\d{2}-\d{2}(T([01]\d|2[0-3]):[0-5]\d)?$/;
const moment = z.string().regex(LOCAL);
/** An event asked in words (spec 081): a day, or a local time; without end, an hour or that day. */
export const EventInput = z.object({
  title: z.string().trim().min(1).max(300),
  start: moment,
  end: moment.optional(),
  timeZone: z.string().min(1).max(64).default('UTC'),
  place: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(4000).optional(),
  /** By address, the whole list: writing to someone is asked first by whoever proposes it (spec 084). */
  guests: z.array(z.email().max(254)).max(50).optional(),
  /** With a video address, or without any more. */
  meet: z.boolean().optional(),
});
export const EventPatch = EventInput.partial().extend({
  /** The day it starts on now: where to look for it. */
  day: z.iso.date(),
  /** The guests are told; asked when it has some. */
  tell: z.boolean().optional(),
  timeZone: z.string().min(1).max(64).default('UTC'),
});
const later = (local: string, minutes: number) =>
  new Date(Date.parse(`${local}:00Z`) + minutes * 60_000).toISOString().slice(0, 16);

/** The span as the service takes it: a whole day ends before the next one; null when it makes no sense. */
export function eventSpan(
  start: string,
  end?: string,
): { start: string; end: string; allDay: boolean } | null {
  const allDay = start.length === 10;
  if (Number.isNaN(Date.parse(start)) || (end && Number.isNaN(Date.parse(end)))) return null;
  if (end && (end.length === 10) !== allDay) return null;
  if (allDay) {
    if (end && end < start) return null;
    return { start, end: later(`${end ?? start}T00:00`, 24 * 60).slice(0, 10), allDay };
  }
  if (end && end <= start) return null;
  return { start, end: end ?? later(start, 60), allDay };
}

/** One dated collection that follows the calendar (spec 050). */
export const SyncInput = z.object({
  space: z.uuid(),
  type: z.uuid(),
  field: z.string().min(1).max(60),
  /** The person's own events come into the collection too. */
  imports: z.boolean().default(false),
  timeZone: z.string().min(1).max(64).default('UTC'),
});

/** A refusal from the calendar's service; `revoked` when only a new consent can fix it. */
export class CalendarRefused extends Error {
  constructor(
    readonly status: number,
    readonly revoked: boolean,
  ) {
    super(`calendar refused (${status})`);
  }
}
