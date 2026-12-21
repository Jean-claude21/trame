import { createFileRoute } from '@tanstack/react-router';
import { read, type Agent, type Invitation, type Member, type Routine } from '@/console/api.ts';
import { SETTINGS_TABS, SettingsView, type SettingsTab } from '@/console/SettingsView.tsx';

export const Route = createFileRoute('/s/$space/settings')({
  validateSearch: (search: Record<string, unknown>): { tab?: SettingsTab } =>
    SETTINGS_TABS.includes(search.tab as SettingsTab) ? { tab: search.tab as SettingsTab } : {},
  loader: async ({ params }) => {
    const [people, { routines }, { agents }] = await Promise.all([
      read<{ members: Member[]; invitations: Invitation[] }>(`/v1/spaces/${params.space}/members`),
      read<{ routines: Routine[] }>(`/v1/spaces/${params.space}/routines`),
      read<{ agents: Agent[] }>(`/v1/spaces/${params.space}/agents`),
    ]);
    return { ...people, routines, agents };
  },
  component: () => {
    const data = Route.useLoaderData();
    return (
      <SettingsView
        tab={Route.useSearch().tab ?? 'space'}
        members={data.members}
        invitations={data.invitations}
        routines={data.routines}
        agents={data.agents}
      />
    );
  },
});
