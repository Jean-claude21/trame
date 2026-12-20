import { createFileRoute } from '@tanstack/react-router';
import { read, type Entry } from '@/console/api.ts';
import { AgendaView, type CalendarState } from '@/console/AgendaView.tsx';

export const Route = createFileRoute('/s/$space/agenda')({
  loader: async ({ params }) => {
    const [entries, calendar] = await Promise.all([
      read<{ entries: Entry[] }>(`/v1/spaces/${params.space}/entries?limit=500`),
      read<{ state: CalendarState }>('/v1/me/calendar').catch(() => ({
        state: 'unavailable' as const,
      })),
    ]);
    return { entries: entries.entries, calendar: calendar.state };
  },
  component: () => {
    const { entries, calendar } = Route.useLoaderData();
    return <AgendaView entries={entries} calendar={calendar} />;
  },
});
