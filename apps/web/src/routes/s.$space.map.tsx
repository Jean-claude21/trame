import { createFileRoute } from '@tanstack/react-router';
import { read, type DriveStatus, type Routine } from '@/console/api.ts';
import type { CalendarState } from '@/console/AgendaView.tsx';
import type { PluggedAssistant } from '@/console/Plugged.tsx';
import { MapView } from '@/console/MapView.tsx';

/** The map of the space (spec 031): apps, collections, links and the points worth a look. */
export const Route = createFileRoute('/s/$space/map')({
  loader: async ({ params }) => {
    const base = `/v1/spaces/${params.space}`;
    const [counts, routines, assistants, drive, calendar, messenger] = await Promise.all([
      read<{ counts: Record<string, number> }>(`${base}/counts`),
      read<{ routines: Routine[] }>(`${base}/routines`),
      read<{ assistants: PluggedAssistant[] }>('/v1/assistants'),
      read<DriveStatus>('/v1/me/drive').catch(() => null),
      read<{ state: CalendarState }>('/v1/me/calendar').catch(() => null),
      read<{ configured: boolean; linked: boolean }>('/v1/messenger').catch(() => null),
    ]);
    return {
      counts: counts.counts,
      routines: routines.routines,
      doors: {
        assistants: assistants.assistants,
        // A service this installation does not offer is not shown at all.
        drive: drive && drive.store === 'drive' ? drive.connected : null,
        calendar:
          calendar && calendar.state !== 'unavailable' ? calendar.state === 'connected' : null,
        messenger: messenger?.configured ? messenger.linked : null,
      },
    };
  },
  component: () => {
    const { counts, routines, doors } = Route.useLoaderData();
    return <MapView counts={counts} routines={routines} doors={doors} />;
  },
});
