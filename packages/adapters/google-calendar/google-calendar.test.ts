import { describe, expect, it } from 'vitest';
import { eventOf } from './shapes.ts';
import { googleCalendar, GoogleCalendarRefused } from './index.ts';

const client = (handler: (url: string, init?: RequestInit) => Response) =>
  googleCalendar({
    clientId: 'id',
    clientSecret: 'secret',
    redirectUri: 'https://trame.test/auth/calendar/callback',
    fetch: (async (url: string, init?: RequestInit) => handler(String(url), init)) as typeof fetch,
  });

describe('google calendar adapter', () => {
  it('asks for events and nothing else, offline', () => {
    const url = new URL(client(() => new Response()).authUrl('s'));
    expect(url.searchParams.get('scope')).toContain('calendar.events');
    expect(url.searchParams.get('scope')).not.toMatch(/calendar(\s|$)/);
    expect(url.searchParams.get('access_type')).toBe('offline');
  });

  it('lists the calendars, the main one first, with the colours the person sees', async () => {
    const calendars = await client((url) => {
      expect(url).toContain('/users/me/calendarList?');
      return Response.json({
        items: [
          { id: 'b', summary: 'Zoé', summaryOverride: 'École', backgroundColor: '#7BD148' },
          { id: 'busy', summary: 'Salle', accessRole: 'freeBusyReader' },
          { id: 'old', summary: 'Ancien', deleted: true },
          { id: 'me', summary: 'ada@exemple.fr', primary: true, backgroundColor: '#123456' },
        ],
      });
    }).calendars('a');
    expect(calendars).toEqual([
      { id: 'me', name: 'ada@exemple.fr', color: '#123456', primary: true },
      { id: 'b', name: 'École', color: '#7cb342', primary: false },
    ]);
    let asked = '';
    await client((url) => {
      asked = url;
      return Response.json({ items: [] });
    }).events('a', { from: '2027-01-11', to: '2027-01-11', tz: 'UTC' }, 'x@group.calendar');
    expect(asked).toContain('/calendars/x%40group.calendar/events?');
  });

  it('reads a period, expands nothing itself and leaves cancelled events out', async () => {
    let asked = '';
    const events = await client((url) => {
      asked = url;
      return Response.json({
        items: [
          {
            id: '1',
            summary: 'Dentiste',
            start: { dateTime: '2027-01-12T09:00:00+01:00' },
            end: { dateTime: '2027-01-12T09:30:00+01:00' },
            htmlLink: 'https://calendar.google.com/x',
          },
          {
            id: '2',
            summary: 'Vacances',
            start: { date: '2027-01-13' },
            end: { date: '2027-01-14' },
          },
          { id: '3', status: 'cancelled' },
        ],
      });
    }).events('a', { from: '2027-01-11', to: '2027-01-17', tz: 'Europe/Paris' });
    const q = new URL(asked).searchParams;
    expect(q.get('timeMax')).toBe('2027-01-18T00:00:00Z');
    expect(q.get('singleEvents')).toBe('true');
    expect(events.map((e) => [e.title, e.allDay])).toEqual([
      ['Dentiste', false],
      ['Vacances', true],
    ]);
  });

  it('follows changes from a cursor, and starts over when it is too old', async () => {
    const asked: URLSearchParams[] = [];
    const read = await client((url) => {
      const q = new URL(url).searchParams;
      asked.push(q);
      if (q.has('syncToken')) return new Response('', { status: 410 });
      if (!q.has('pageToken')) return Response.json({ items: [], nextPageToken: 'p2' });
      return Response.json({
        items: [
          {
            id: '1',
            summary: 'Dentiste',
            updated: '2027-01-10T08:00:00Z',
            start: { dateTime: '2027-01-12T09:00:00Z' },
            end: { dateTime: '2027-01-12T09:30:00Z' },
            extendedProperties: { private: { trame: 'entry-1' } },
          },
          { id: '2', status: 'cancelled' },
          { id: '3', recurrence: ['RRULE:FREQ=WEEKLY'], start: { date: '2027-01-13' } },
        ],
        nextSyncToken: 'next',
      });
    }).changes('a', { cursor: 'old', from: '2027-01-11', tz: 'Europe/Paris' });
    expect(asked.map((q) => q.get('syncToken') ?? q.get('pageToken') ?? 'all')).toEqual([
      'old',
      'all',
      'p2',
    ]);
    // Google refuses a start date beside a cursor.
    expect(asked[0]!.has('timeMin')).toBe(false);
    expect(read.cursor).toBe('next');
    expect(read.events[0]).toMatchObject({
      start: '2027-01-12T10:00',
      end: '2027-01-12T10:30',
      entry: 'entry-1',
    });
    expect(read.events.map((e) => [e.cancelled, e.recurring])).toEqual([
      [false, false],
      [true, false],
      [false, true],
    ]);
  });

  it('writes an event once, even when it was written already', async () => {
    const sent: [string, Record<string, unknown>][] = [];
    const written = await client((_url, init) => {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      sent.push([init!.method!, body]);
      return init!.method === 'POST'
        ? new Response('', { status: 409 })
        : Response.json({ id: 'trame1', summary: body.summary, start: { date: '2027-01-12' } });
    }).write('a', {
      id: 'trame1',
      known: false,
      entry: 'entry-1',
      title: 'Voyage',
      start: '2027-01-12',
      end: '2027-01-15',
      allDay: true,
      tz: 'Europe/Paris',
      url: 'https://trame.test/s/1?e=entry-1',
    });
    expect(sent.map(([method]) => method)).toEqual(['POST', 'PATCH']);
    expect(sent[0]![1]).toMatchObject({
      id: 'trame1',
      start: { date: '2027-01-12' },
      extendedProperties: { private: { trame: 'entry-1' } },
    });
    expect(written).toMatchObject({ id: 'trame1', title: 'Voyage', allDay: true });
  });

  it('tells a revoked access from a passing failure', async () => {
    const gone = client(() => Response.json({ error: 'invalid_grant' }, { status: 400 }));
    await expect(gone.refresh('r')).rejects.toMatchObject({ revoked: true });
    const down = client(() => new Response('', { status: 503 }));
    await expect(
      down.events('a', { from: '2027-01-01', to: '2027-01-02', tz: 'UTC' }),
    ).rejects.toBeInstanceOf(GoogleCalendarRefused);
    await expect(
      down.events('a', { from: '2027-01-01', to: '2027-01-02', tz: 'UTC' }),
    ).rejects.toMatchObject({ revoked: false });
    expect(eventOf({ id: 'x', start: {} })).toBeNull();
  });

  it('G4 G6: invites with a video address, and leaves the answers of those who stay', async () => {
    const asked: { method: string; url: URL; body: Record<string, unknown> }[] = [];
    const attendees = [
      { email: 'me@x.test', self: true, responseStatus: 'accepted' },
      { email: 'Paul@x.test', displayName: 'Paul', responseStatus: 'accepted' },
      { email: 'gone@x.test', responseStatus: 'declined' },
    ];
    const google = client((url, init) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      asked.push({ method: init?.method ?? 'GET', url: new URL(url), body });
      return Response.json({
        id: 'e1',
        start: { dateTime: '2027-01-13T15:00:00+01:00' },
        end: { dateTime: '2027-01-13T16:00:00+01:00' },
        hangoutLink: 'https://meet.google.com/abc',
        attendees: body.attendees ?? attendees,
      });
    });
    const event = {
      id: 'e1',
      entry: null,
      title: 'Point',
      start: '2027-01-13T15:00',
      end: '2027-01-13T16:00',
      allDay: false,
      tz: 'Europe/Paris',
      url: 'https://trame.test',
    };
    const made = await google.write('a', {
      ...event,
      known: false,
      guests: ['paul@x.test'],
      meet: true,
      tell: true,
    });
    expect(made).toMatchObject({
      meet: 'https://meet.google.com/abc',
      guests: [{ email: 'paul@x.test', answer: 'waiting' }],
    });
    expect(asked[0]!.url.searchParams.get('sendUpdates')).toBe('all');
    expect(asked[0]!.url.searchParams.get('conferenceDataVersion')).toBe('1');
    expect(asked[0]!.body.conferenceData).toMatchObject({
      createRequest: { conferenceSolutionKey: { type: 'hangoutsMeet' } },
    });
    asked.length = 0;
    await google.write('a', {
      ...event,
      known: true,
      guests: ['paul@x.test', 'new@x.test'],
      tell: true,
    });
    expect(asked.map((a) => a.method)).toEqual(['GET', 'PATCH']);
    expect(asked[1]!.body.attendees).toEqual([attendees[0], attendees[1], { email: 'new@x.test' }]);
    // What Trame writes from an entry tells nobody and touches no guest.
    asked.length = 0;
    await google.write('a', { ...event, known: true });
    expect(asked[0]!.url.searchParams.get('sendUpdates')).toBeNull();
    expect(asked[0]!.body).not.toHaveProperty('attendees');
  });
});
