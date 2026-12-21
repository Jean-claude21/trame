import { describe, expect, it } from 'vitest';
import { eventOf, googleCalendar, GoogleCalendarRefused } from './index.ts';

const client = (handler: (url: string, init?: RequestInit) => Response) =>
  googleCalendar({
    clientId: 'id',
    clientSecret: 'secret',
    redirectUri: 'https://trame.test/auth/calendar/callback',
    fetch: (async (url: string, init?: RequestInit) => handler(String(url), init)) as typeof fetch,
  });

describe('google calendar adapter', () => {
  it('asks only to read events, offline', () => {
    const url = new URL(client(() => new Response()).authUrl('s'));
    expect(url.searchParams.get('scope')).toContain('calendar.events.readonly');
    expect(url.searchParams.get('scope')).not.toMatch(/calendar(\s|$)/);
    expect(url.searchParams.get('access_type')).toBe('offline');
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
});
