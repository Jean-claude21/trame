import { createFileRoute } from '@tanstack/react-router';
import { read, type Invitation, type Member } from '@/console/api.ts';
import { SettingsView } from '@/console/SettingsView.tsx';

export const Route = createFileRoute('/s/$space/settings')({
  loader: ({ params }) =>
    read<{ members: Member[]; invitations: Invitation[] }>(`/v1/spaces/${params.space}/members`),
  component: () => {
    const data = Route.useLoaderData();
    return <SettingsView members={data.members} invitations={data.invitations} />;
  },
});
