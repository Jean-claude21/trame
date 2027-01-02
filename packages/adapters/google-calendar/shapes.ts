export interface CalendarEventShape {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  link: string | null;
  place?: string;
  /** Where it is joined on video. */
  meet?: string;
  guests?: GuestShape[];
}
/** Someone invited, the person themself left out. */
export interface GuestShape {
  email: string;
  name?: string;
  answer: 'yes' | 'no' | 'maybe' | 'waiting';
}
/** What an event shows beyond its hours (spec 084). */
export const MEETING =
  'location,hangoutLink,conferenceData/entryPoints,attendees(email,displayName,responseStatus,self,resource)';

/** The day after a YYYY-MM-DD date (Google's ranges end before `timeMax`). */
export const nextDay = (day: string) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

export interface GoogleEvent {
  id: string;
  status?: string;
  summary?: string;
  htmlLink?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
  updated?: string;
  recurrence?: string[];
  recurringEventId?: string;
  extendedProperties?: { private?: Record<string, string> };
  location?: string;
  hangoutLink?: string;
  conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
  attendees?: GoogleGuest[];
}
export interface GoogleGuest {
  email?: string;
  displayName?: string;
  responseStatus?: string;
  self?: boolean;
  resource?: boolean;
}
const ANSWERS: Record<string, GuestShape['answer']> = {
  accepted: 'yes',
  declined: 'no',
  tentative: 'maybe',
};

/** The place, the video address and the guests of an event, each only when there is one. */
export function meetingOf(e: GoogleEvent): Pick<CalendarEventShape, 'place' | 'meet' | 'guests'> {
  const meet =
    e.hangoutLink ?? e.conferenceData?.entryPoints?.find((p) => p.entryPointType === 'video')?.uri;
  const guests = (e.attendees ?? []).flatMap((g) =>
    g.email && !g.self && !g.resource
      ? [
          {
            email: g.email,
            ...(g.displayName ? { name: g.displayName } : {}),
            answer: ANSWERS[g.responseStatus ?? ''] ?? ('waiting' as const),
          },
        ]
      : [],
  );
  return {
    ...(e.location?.trim() ? { place: e.location.trim() } : {}),
    // Written by whoever made the event: only an https address is ever opened.
    ...(meet?.startsWith('https://') ? { meet } : {}),
    ...(guests.length ? { guests } : {}),
  };
}
/** An event as the sync reads it: local times in the person's zone, whatever zone Google answers in. */
export interface RemoteEventShape {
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

const localIn = (instant: string, tz: string) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: tz, dateStyle: 'short', timeStyle: 'short' })
    .format(new Date(instant))
    .replace(' ', 'T');

export function remoteOf(e: GoogleEvent, tz: string): RemoteEventShape {
  const side = (at: GoogleEvent['start']) =>
    at?.date ?? (at?.dateTime ? localIn(at.dateTime, tz) : '');
  const start = side(e.start);
  return {
    id: e.id,
    title: e.summary?.trim() ?? '',
    start,
    end: side(e.end) || start,
    allDay: Boolean(e.start?.date),
    cancelled: e.status === 'cancelled' || !start,
    recurring: Boolean(e.recurrence?.length || e.recurringEventId),
    updated: e.updated ? Date.parse(e.updated) : 0,
    entry: e.extendedProperties?.private?.trame ?? null,
  };
}

/** Google's event, as Trame shows it; a cancelled or undated one is left out. */
export function eventOf(e: GoogleEvent): CalendarEventShape | null {
  if (e.status === 'cancelled') return null;
  const start = e.start?.dateTime ?? e.start?.date;
  const end = e.end?.dateTime ?? e.end?.date ?? start;
  if (!start || !end) return null;
  return {
    id: e.id,
    title: e.summary?.trim() ?? '',
    start,
    end,
    allDay: !e.start?.dateTime,
    link: e.htmlLink ?? null,
    ...meetingOf(e),
  };
}
