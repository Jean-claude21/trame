import { z } from 'zod';

/** One event of the person's own calendar, as Trame shows it (read only, never stored). */
export const CalendarEvent = z.object({
  id: z.string(),
  title: z.string(),
  /** ISO date-time, or YYYY-MM-DD for an all-day event. */
  start: z.string(),
  end: z.string(),
  allDay: z.boolean(),
  link: z.string().nullable(),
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

/** What the agenda can say about the calendar: off, connected, or to reconnect. */
export type CalendarState = 'unavailable' | 'off' | 'connected' | 'broken';

/** The answer of a read: the events, or why there are none. */
export interface CalendarRead {
  state: CalendarState | 'unreachable';
  events: CalendarEvent[];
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
  }>;
  refresh(refreshToken: string): Promise<{ accessToken: string; expiresAt: number }>;
  revoke(refreshToken: string): Promise<void>;
  events(access: string, range: { from: string; to: string; tz: string }): Promise<CalendarEvent[]>;
}

/** A refusal from the calendar's service; `revoked` when only a new consent can fix it. */
export class CalendarRefused extends Error {
  constructor(
    readonly status: number,
    readonly revoked: boolean,
  ) {
    super(`calendar refused (${status})`);
  }
}
