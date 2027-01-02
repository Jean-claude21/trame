import type { MapInput } from '@trame/contracts';
import { createFileRoute } from '@tanstack/react-router';
import { read } from '@/shared/data/api.ts';
import type { DriveStatus } from '@/shared/data/shapes.ts';
import type { Routine } from '@/shared/data/routineShapes.ts';
import type { CalendarState } from '@/features/calendar/index.ts';
import { readAccesses } from '@/features/connections/index.ts';
import { MapView } from '@/features/map/index.ts';

/** The map of the space (spec 031): apps, collections, links and the points worth a look. */
export const Route = createFileRoute('/s/$space/map')({
  loader: async ({ params }) => {
    const base = `/v1/spaces/${params.space}`;
    const [counts, routines, { accesses }, drive, calendar, messenger] = await Promise.all([
      read<{ counts: Record<string, number>; gaps?: MapInput['gaps'] }>(`${base}/counts`),
      read<{ routines: Routine[] }>(`${base}/routines`),
      readAccesses(params.space),
      read<DriveStatus>('/v1/me/drive').catch(() => null),
      read<{ state: CalendarState }>('/v1/me/calendar').catch(() => null),
      read<{ configured: boolean; linked: boolean }>('/v1/messenger').catch(() => null),
    ]);
    return {
      counts: counts.counts,
      gaps: counts.gaps,
      routines: routines.routines,
      doors: {
        accesses,
        // A service this installation does not offer is not shown at all.
        drive: drive && drive.store === 'drive' ? drive.connected : null,
        calendar:
          calendar && calendar.state !== 'unavailable' ? calendar.state === 'connected' : null,
        messenger: messenger?.configured ? messenger.linked : null,
      },
    };
  },
  component: () => {
    const { counts, gaps, routines, doors } = Route.useLoaderData();
    return <MapView counts={counts} gaps={gaps} routines={routines} doors={doors} />;
  },
});
