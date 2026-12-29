import {
  CalendarRefused,
  type CalendarClient,
  type CalendarEvent,
  type RemoteEvent,
} from './domain.ts';

type Written = RemoteEvent & { seq: number } & Pick<CalendarEvent, 'place' | 'meet' | 'guests'>;

/**
 * A calendar standing in for the person's own in development: the consent step comes straight
 * back, and a few sample events fill any period. `revoke` and a refresh token of « expired » let
 * the « to reconnect » path be tried by hand.
 */
export function localCalendar(options: { callbackUrl: string }): CalendarClient & {
  /** The events written here; a test plays the person in their own calendar with `touch`. */
  store: Map<string, Written>;
  /** Which guests were told, and of what. */
  told: { id: string; guests: string[]; removed?: true }[];
  touch: (event: Partial<Written> & { id: string }) => void;
} {
  const store = new Map<string, Written>();
  const told: { id: string; guests: string[]; removed?: true }[] = [];
  let seq = 0;
  const touch = (event: Partial<Written> & { id: string }) => {
    const was = store.get(event.id) ?? {
      title: '',
      start: '',
      end: '',
      allDay: false,
      cancelled: false,
      recurring: false,
      entry: null,
    };
    store.set(event.id, { ...was, updated: Date.now(), ...event, seq: ++seq });
  };
  return {
    store,
    told,
    touch,
    changes: async (_access, ask) => ({
      events: [...store.values()].filter((e) =>
        ask.cursor ? e.seq > Number(ask.cursor) : !e.cancelled && e.end > ask.from,
      ),
      cursor: String(seq),
    }),
    write: async (_access, event) => {
      const { id, entry, title, start, end, allDay, place, guests, meet, tell } = event;
      const was = store.get(id);
      touch({
        id,
        title,
        start,
        end,
        allDay,
        cancelled: false,
        ...(was ? {} : { entry }),
        ...(place === undefined ? {} : { place }),
        ...(guests
          ? {
              guests: guests.map(
                (email) =>
                  was?.guests?.find((g) => g.email === email) ?? { email, answer: 'waiting' },
              ),
            }
          : {}),
        ...(meet === undefined ? {} : { meet: meet ? `https://meet.local/${id.slice(-8)}` : '' }),
      });
      const made = store.get(id)!;
      if (tell) told.push({ id, guests: (made.guests ?? []).map((g) => g.email) });
      return made;
    },
    remove: async (_access, id, tell) => {
      const guests = (store.get(id)?.guests ?? []).map((g) => g.email);
      if (tell) told.push({ id, guests, removed: true });
      if (store.has(id)) touch({ id, cancelled: true });
    },
    watch: async () => ({ resource: 'local', expiresAt: Date.now() + 7 * 86_400_000 }),
    unwatch: async () => undefined,
    hookToken: (headers) => headers.get('x-local-hook'),
    authUrl: (state) => `${options.callbackUrl}?${new URLSearchParams({ code: 'local', state })}`,
    exchange: async () => ({
      refreshToken: 'local-refresh',
      accessToken: 'local-access',
      expiresAt: Date.now() + 3600_000,
      email: 'agenda.local@exemple.com',
      writes: true,
      lists: true,
    }),
    refresh: async (refreshToken) => {
      if (refreshToken === 'expired') throw new CalendarRefused(400, true);
      return { accessToken: 'local-access', expiresAt: Date.now() + 3600_000 };
    },
    revoke: async () => undefined,
    calendars: async () => [
      { id: 'local', name: 'agenda.local@exemple.com', color: '#039be5', primary: true },
      { id: 'local-home', name: 'Famille', color: '#7cb342', primary: false },
      { id: 'local-work', name: 'Équipe', color: '#f4511e', primary: false },
    ],
    events: async (_access, range, calendar) => {
      const out: CalendarEvent[] = [];
      const first = Date.parse(`${range.from}T00:00:00Z`);
      const last = Date.parse(`${range.to}T00:00:00Z`);
      for (let t = first; t <= last; t += 86_400_000) {
        const d = new Date(t);
        const iso = d.toISOString().slice(0, 10);
        const weekday = d.getUTCDay();
        if (calendar === 'local-home' && weekday === 3)
          out.push(timed(`${iso}-d`, 'Piscine des enfants', iso, '14:00', '15:30'));
        if (calendar === 'local-work' && weekday === 5)
          out.push(timed(`${iso}-e`, 'Démonstration', iso, '11:00', '12:00'));
        if (calendar) continue;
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
      // What was written here shows as in the person's own calendar.
      for (const e of calendar ? [] : store.values())
        if (!e.cancelled && e.start.slice(0, 10) <= range.to && e.end.slice(0, 10) >= range.from) {
          const { id, title, start, end, allDay, place, meet, guests } = e;
          out.push({
            id,
            title,
            start,
            end,
            allDay,
            link: null,
            ...(place ? { place } : {}),
            ...(meet ? { meet } : {}),
            ...(guests?.length ? { guests } : {}),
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
