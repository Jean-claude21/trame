import { CalendarRefused, type CalendarClient, type CalendarEvent } from './domain.ts';

/**
 * A calendar standing in for the person's own in development: the consent step comes straight
 * back, and a few sample events fill any period. `revoke` and a refresh token of « expired » let
 * the « to reconnect » path be tried by hand.
 */
export function localCalendar(options: { callbackUrl: string }): CalendarClient {
  return {
    authUrl: (state) => `${options.callbackUrl}?${new URLSearchParams({ code: 'local', state })}`,
    exchange: async () => ({
      refreshToken: 'local-refresh',
      accessToken: 'local-access',
      expiresAt: Date.now() + 3600_000,
      email: 'agenda.local@exemple.com',
    }),
    refresh: async (refreshToken) => {
      if (refreshToken === 'expired') throw new CalendarRefused(400, true);
      return { accessToken: 'local-access', expiresAt: Date.now() + 3600_000 };
    },
    revoke: async () => undefined,
    events: async (_access, range) => {
      const out: CalendarEvent[] = [];
      const first = Date.parse(`${range.from}T00:00:00Z`);
      const last = Date.parse(`${range.to}T00:00:00Z`);
      for (let t = first; t <= last; t += 86_400_000) {
        const d = new Date(t);
        const iso = d.toISOString().slice(0, 10);
        const weekday = d.getUTCDay();
        if (weekday === 2) out.push(timed(`${iso}-a`, 'Réunion d’équipe', iso, '09:30', '10:30'));
        if (weekday === 4) out.push(timed(`${iso}-b`, 'Sport', iso, '18:00', '19:00'));
        if (d.getUTCDate() === 15)
          out.push({
            id: `${iso}-c`,
            title: 'Anniversaire de Léa',
            start: iso,
            // Google gives all-day events an exclusive end date: the next day.
            end: new Date(t + 86_400_000).toISOString().slice(0, 10),
            allDay: true,
            link: null,
          });
      }
      return out;
    },
  };
}

function timed(id: string, title: string, day: string, from: string, to: string): CalendarEvent {
  return {
    id,
    title,
    start: `${day}T${from}:00`,
    end: `${day}T${to}:00`,
    allDay: false,
    link: null,
  };
}
