import { createFileRoute } from '@tanstack/react-router';
import { read, type Invitation, type Member, type Routine } from '@/console/api.ts';
import { readAccesses } from '@/console/access.ts';
import { SettingsView } from '@/console/SettingsView.tsx';
import { SETTINGS_TABS, type SettingsTab } from '@/console/settingsTabs.ts';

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
