import { createFileRoute } from '@tanstack/react-router';
import { read, type Entry, type Routine } from '@/console/api.ts';
import { AgendaView, type CalendarState } from '@/console/AgendaView.tsx';

export const Route = createFileRoute('/s/$space/agenda')({
  loader: async ({ params }) => {
    const [entries, calendar, { routines }] = await Promise.all([
      read<{ entries: Entry[] }>(`/v1/spaces/${params.space}/entries?limit=500`),
      read<{ state: CalendarState }>('/v1/me/calendar').catch(() => ({
        state: 'unavailable' as const,
      })),
      read<{ routines: Routine[] }>(`/v1/spaces/${params.space}/routines`),
    ]);
    return { entries: entries.entries, calendar: calendar.state, routines };
  },
  component: () => {
    const { entries, calendar, routines } = Route.useLoaderData();
    return <AgendaView entries={entries} calendar={calendar} routines={routines} />;
  },
});
