import { createFileRoute } from '@tanstack/react-router';
import { read, readEntries } from '@/shared/data/api.ts';
import type { Routine } from '@/shared/data/routineShapes.ts';
import { AgendaView, type CalendarState } from '@/features/calendar/index.ts';

export const Route = createFileRoute('/s/$space/agenda')({
  loader: async ({ params }) => {
    const [entries, calendar, { routines }] = await Promise.all([
      readEntries(params.space),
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
