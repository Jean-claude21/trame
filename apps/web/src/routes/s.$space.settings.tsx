import { createFileRoute } from '@tanstack/react-router';
import { read } from '@/shared/data/api.ts';
import type { Invitation, Member } from '@/shared/data/shapes.ts';
import type { Routine } from '@/shared/data/routineShapes.ts';
import { readAccesses } from '@/features/connections/index.ts';
import { SettingsView, SETTINGS_TABS, type SettingsTab } from '@/features/settings/index.ts';

export const Route = createFileRoute('/s/$space/settings')({
  validateSearch: (search: Record<string, unknown>): { tab?: SettingsTab; paid?: string } =>
    SETTINGS_TABS.includes(search.tab as SettingsTab)
      ? {
          tab: search.tab as SettingsTab,
          ...(typeof search.paid === 'string' ? { paid: search.paid } : {}),
        }
      : // Its name before spec 039, still in people's links.
        search.tab === 'ai'
        ? { tab: 'access' }
        : {},
  loader: async ({ params }) => {
    const [people, { routines }, { accesses, url }] = await Promise.all([
      read<{ members: Member[]; invitations: Invitation[] }>(`/v1/spaces/${params.space}/members`),
      read<{ routines: Routine[] }>(`/v1/spaces/${params.space}/routines`),
      readAccesses(params.space),
    ]);
    return { ...people, routines, accesses, url };
  },
  component: () => {
    const data = Route.useLoaderData();
    return (
      <SettingsView
        tab={Route.useSearch().tab}
        paid={Route.useSearch().paid}
        members={data.members}
        invitations={data.invitations}
        routines={data.routines}
        accesses={data.accesses}
        url={data.url}
      />
    );
  },
});
