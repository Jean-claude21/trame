/**
 * Google Calendar through its REST API, read only (`calendar.events.readonly`): Trame reads the
 * events of the person's primary calendar on display and keeps none. The shapes match the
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
const EVENTS = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const SCOPES = ['openid', 'email', 'https://www.googleapis.com/auth/calendar.events.readonly'];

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

    /** The primary calendar's events of a period (inclusive days), recurring ones expanded. */
    async events(access: string, range: { from: string; to: string; tz: string }) {
      const params = new URLSearchParams({
        timeMin: `${range.from}T00:00:00Z`,
        timeMax: `${nextDay(range.to)}T00:00:00Z`,
        timeZone: range.tz,
        singleEvents: 'true',
        orderBy: 'startTime',
        maxResults: '250',
        fields: 'items(id,status,summary,htmlLink,start,end)',
      });
      const response = await http(`${EVENTS}?${params}`, {
        headers: { authorization: `Bearer ${access}` },
      });
      if (!response.ok) throw new GoogleCalendarRefused(response.status, response.status === 401);
      const body = (await response.json()) as { items?: GoogleEvent[] };
      return (body.items ?? []).flatMap((e) => {
        const shown = eventOf(e);
        return shown ? [shown] : [];
      });
    },
  };
}
