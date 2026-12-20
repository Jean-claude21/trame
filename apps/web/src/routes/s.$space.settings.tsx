import { createFileRoute } from '@tanstack/react-router';
import { read, type Agent, type Invitation, type Member, type Routine } from '@/console/api.ts';
import { SettingsView } from '@/console/SettingsView.tsx';

export const Route = createFileRoute('/s/$space/settings')({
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
        members={data.members}
        invitations={data.invitations}
        routines={data.routines}
        agents={data.agents}
      />
    );
  },
});
