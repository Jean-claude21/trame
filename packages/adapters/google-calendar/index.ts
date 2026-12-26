/**
 * Google Calendar through its REST API (`calendar.events`): the person's primary calendar, read on
 * display, and followed both ways when they ask for it (spec 050). The shapes match the
 * `CalendarClient` port of features/calendar; no Google type leaves this file.
 */
export interface GoogleCalendarOptions {
  clientId: string;
  clientSecret: string;
  /** Where Google sends the person back, e.g. https://trame.example/auth/calendar/callback */
  redirectUri: string;
  fetch?: typeof fetch;
}

export interface CalendarEventShape {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  link: string | null;
}

/** Google's refusal; `revoked` when only a new consent can fix it (invalid_grant, 401). */
export class GoogleCalendarRefused extends Error {
  constructor(
    readonly status: number,
    readonly revoked: boolean,
  ) {
    super(`google calendar refused (${status})`);
  }
}

const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const REVOKE = 'https://oauth2.googleapis.com/revoke';
const API = 'https://www.googleapis.com/calendar/v3';
const EVENTS = `${API}/calendars/primary/events`;
const LIST_SCOPE = 'https://www.googleapis.com/auth/calendar.calendarlist.readonly';
const STOP = 'https://www.googleapis.com/calendar/v3/channels/stop';
/** Pages of 250 read in one go: far more than a personal calendar holds ahead. */
const MAX_PAGES = 40;
const FIELDS =
  'id,status,summary,start,end,updated,recurrence,recurringEventId,extendedProperties/private';
const SCOPES = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/calendar.events',
  // Only the list: names and colours, to choose among them (spec 076).
  LIST_SCOPE,
];

/** Google's API still answers with its first colours; its own agenda paints these ones instead. */
const SHOWN_AS: Record<string, string> = {
  '#ac725e': '#795548',
  '#d06b64': '#e67c73',
  '#f83a22': '#d50000',
  '#fa573c': '#f4511e',
  '#ff7537': '#ef6c00',
  '#ffad46': '#f09300',
  '#42d692': '#009688',
  '#16a765': '#0b8043',
  '#7bd148': '#7cb342',
  '#b3dc6c': '#c0ca33',
  '#fbe983': '#e4c441',
  '#fad165': '#f6bf26',
  '#92e1c0': '#33b679',
  '#9fe1e7': '#039be5',
  '#9fc6e7': '#4285f4',
  '#4986e7': '#3f51b5',
  '#9a9cff': '#7986cb',
  '#b99aff': '#b39ddb',
  '#c2c2c2': '#616161',
  '#cabdbf': '#a79b8e',
  '#cca6ac': '#ad1457',
  '#f691b2': '#d81b60',
  '#cd74e6': '#8e24aa',
  '#a47ae2': '#9e69af',
};
interface GoogleCalendarRow {
  id: string;
  summary?: string;
  summaryOverride?: string;
  backgroundColor?: string;
  primary?: boolean;
  deleted?: boolean;
  /** `freeBusyReader` sees only when someone is busy: nothing to show. */
  accessRole?: string;
}

function emailOf(idToken: string | undefined): string {
  const payload = idToken?.split('.')[1];
  if (!payload) return '';
  const json = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { email?: string };
  return json.email ?? '';
}

/** The day after a YYYY-MM-DD date (Google's ranges end before `timeMax`). */
const nextDay = (day: string) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

interface GoogleEvent {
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

const bearer = (access: string) => ({ authorization: `Bearer ${access}` });
/** Google's refusal; an access given for reading only says 403. */
const refusal = async (response: Response) =>
  new GoogleCalendarRefused(response.status, response.status === 401);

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
  };
}

export function googleCalendar(options: GoogleCalendarOptions) {
  const http = options.fetch ?? fetch;

  async function token(form: Record<string, string>) {
    const response = await http(TOKEN, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: options.clientId,
        client_secret: options.clientSecret,
        ...form,
      }),
    });
    const body = (await response.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      id_token?: string;
      scope?: string;
      error?: string;
    };
    if (!response.ok || !body.access_token)
      throw new GoogleCalendarRefused(response.status, body.error === 'invalid_grant');
    return body;
  }

  return {
    authUrl(state: string): string {
      return `${AUTH}?${new URLSearchParams({
        client_id: options.clientId,
        redirect_uri: options.redirectUri,
        response_type: 'code',
        scope: SCOPES.join(' '),
        access_type: 'offline',
        prompt: 'consent',
        include_granted_scopes: 'true',
        state,
      })}`;
    },

    async exchange(code: string) {
      const body = await token({
        code,
        redirect_uri: options.redirectUri,
        grant_type: 'authorization_code',
      });
      if (!body.refresh_token) throw new GoogleCalendarRefused(400, false);
      return {
        refreshToken: body.refresh_token,
        accessToken: body.access_token!,
        expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000,
        email: emailOf(body.id_token),
        // The person may have unticked it on Google's page.
        writes: (body.scope ?? '')
          .split(' ')
          .includes('https://www.googleapis.com/auth/calendar.events'),
        lists: (body.scope ?? '').split(' ').includes(LIST_SCOPE),
      };
    },

    async refresh(refreshToken: string) {
      const body = await token({ refresh_token: refreshToken, grant_type: 'refresh_token' });
      return {
        accessToken: body.access_token!,
        expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000,
      };
    },

    async revoke(refreshToken: string): Promise<void> {
      await http(`${REVOKE}?${new URLSearchParams({ token: refreshToken })}`, { method: 'POST' });
    },

    /** The person's calendars, the main one first. */
    async calendars(access: string) {
      const rows: GoogleCalendarRow[] = [];
      let page: string | undefined;
      do {
        const params = new URLSearchParams({
          maxResults: '250',
          fields:
            'nextPageToken,items(id,summary,summaryOverride,backgroundColor,primary,deleted,accessRole)',
          ...(page ? { pageToken: page } : {}),
        });
        const response = await http(`${API}/users/me/calendarList?${params}`, {
          headers: bearer(access),
        });
        if (!response.ok) throw await refusal(response);
        const body = (await response.json()) as {
          items?: GoogleCalendarRow[];
          nextPageToken?: string;
        };
        rows.push(...(body.items ?? []));
        page = body.nextPageToken;
      } while (page && rows.length < 1000);
      return rows
        .filter((r) => !r.deleted && r.accessRole !== 'freeBusyReader')
        .map((r) => {
          const color = r.backgroundColor?.toLowerCase() ?? '';
          return {
            id: r.id,
            name: r.summaryOverride?.trim() || r.summary?.trim() || r.id,
            color: SHOWN_AS[color] ?? (/^#[0-9a-f]{6}$/.test(color) ? color : '#4285f4'),
            primary: Boolean(r.primary),
          };
        })
        .sort((a, b) => Number(b.primary) - Number(a.primary) || a.name.localeCompare(b.name));
    },

    /** One calendar's events of a period (inclusive days), recurring ones expanded. */
    async events(
      access: string,
      range: { from: string; to: string; tz: string },
      calendar = 'primary',
    ) {
      const params = new URLSearchParams({
        timeMin: `${range.from}T00:00:00Z`,
        timeMax: `${nextDay(range.to)}T00:00:00Z`,
        timeZone: range.tz,
        singleEvents: 'true',
        orderBy: 'startTime',
        maxResults: '250',
        fields: 'items(id,status,summary,htmlLink,start,end)',
      });
      const at = `${API}/calendars/${encodeURIComponent(calendar)}/events`;
      const response = await http(`${at}?${params}`, {
        headers: { authorization: `Bearer ${access}` },
      });
      if (!response.ok) throw new GoogleCalendarRefused(response.status, response.status === 401);
      const body = (await response.json()) as { items?: GoogleEvent[] };
      return (body.items ?? []).flatMap((e) => {
        const shown = eventOf(e);
        return shown ? [shown] : [];
      });
    },

    /**
     * What changed since the cursor, or everything from a day on without one. Repeating events come
     * once, marked: Trame shows them but never copies them.
     */
    async changes(access: string, ask: { cursor: string | null; from: string; tz: string }) {
      const events: RemoteEventShape[] = [];
      let page: string | undefined;
      let cursor = ask.cursor;
      let next: string | undefined;
      for (let n = 0; n < MAX_PAGES; n++) {
        const params = new URLSearchParams({
          maxResults: '250',
          fields: `nextPageToken,nextSyncToken,items(${FIELDS})`,
          ...(cursor
            ? { syncToken: cursor }
            : { timeMin: `${ask.from}T00:00:00Z`, showDeleted: 'false' }),
          ...(page ? { pageToken: page } : {}),
        });
        const response = await http(`${EVENTS}?${params}`, { headers: bearer(access) });
        // Too old a cursor: everything is read again, the mirrors tell what is already known.
        if (response.status === 410 && cursor) {
          cursor = null;
          page = undefined;
          events.length = 0;
          n = -1;
          continue;
        }
        if (!response.ok) throw await refusal(response);
        const body = (await response.json()) as {
          items?: GoogleEvent[];
          nextPageToken?: string;
          nextSyncToken?: string;
        };
        events.push(...(body.items ?? []).map((e) => remoteOf(e, ask.tz)));
        next = body.nextSyncToken;
        page = body.nextPageToken;
        if (!page) break;
      }
      return { events, cursor: next ?? null };
    },

    /** Writes an event: made with its own id, so writing it twice makes one. */
    async write(
      access: string,
      event: {
        id: string;
        known: boolean;
        entry: string | null;
        title: string;
        start: string;
        end: string;
        allDay: boolean;
        tz: string;
        url: string;
      },
    ): Promise<RemoteEventShape> {
      const at = (value: string) =>
        event.allDay
          ? { date: value, dateTime: null, timeZone: null }
          : { date: null, dateTime: `${value}:00`, timeZone: event.tz };
      const body = {
        summary: event.title,
        status: 'confirmed',
        start: at(event.start),
        end: at(event.end),
      };
      const born = {
        ...body,
        id: event.id,
        source: { title: 'Trame', url: event.url },
        ...(event.entry ? { extendedProperties: { private: { trame: event.entry } } } : {}),
      };
      const send = (method: string, path: string, json: unknown) =>
        http(`${EVENTS}${path}?${new URLSearchParams({ fields: FIELDS })}`, {
          method,
          headers: { ...bearer(access), 'content-type': 'application/json' },
          body: JSON.stringify(json),
        });
      const path = `/${encodeURIComponent(event.id)}`;
      let response = event.known ? await send('PATCH', path, body) : await send('POST', '', born);
      if (!event.known && response.status === 409) response = await send('PATCH', path, body);
      if (event.known && (response.status === 404 || response.status === 410))
        response = await send('POST', '', { ...born, id: undefined });
      if (!response.ok) throw await refusal(response);
      return remoteOf((await response.json()) as GoogleEvent, event.tz);
    },

    async remove(access: string, id: string): Promise<void> {
      const response = await http(`${EVENTS}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: bearer(access),
      });
      // Already gone is what was asked.
      if (!response.ok && response.status !== 404 && response.status !== 410)
        throw await refusal(response);
    },

    /** Asks Google to knock at `address` when an event changes. */
    async watch(access: string, door: { channel: string; token: string; address: string }) {
      const response = await http(`${EVENTS}/watch`, {
        method: 'POST',
        headers: { ...bearer(access), 'content-type': 'application/json' },
        body: JSON.stringify({
          id: door.channel,
          type: 'web_hook',
          address: door.address,
          token: door.token,
        }),
      });
      if (!response.ok) throw await refusal(response);
      const body = (await response.json()) as { resourceId: string; expiration?: string };
      return {
        resource: body.resourceId,
        expiresAt: Number(body.expiration) || Date.now() + 7 * 86_400_000,
      };
    },

    async unwatch(access: string, door: { channel: string; resource: string }): Promise<void> {
      await http(STOP, {
        method: 'POST',
        headers: { ...bearer(access), 'content-type': 'application/json' },
        body: JSON.stringify({ id: door.channel, resourceId: door.resource }),
      });
    },

    /** The secret Trame gave with the door; null for the first knock, which only says it opened. */
    hookToken(headers: Headers): string | null {
      if (headers.get('x-goog-resource-state') === 'sync') return null;
      return headers.get('x-goog-channel-token');
    },
  };
}
