import { createFileRoute } from '@tanstack/react-router';
import { read, type Agent, type Routine } from '@/console/api.ts';
import { SkillsView } from '@/console/SkillsView.tsx';

/** The skills of the space (spec 024); `?k=` opens one. */
export const Route = createFileRoute('/s/$space/skills')({
  validateSearch: (search: Record<string, unknown>): { k?: string } =>
    typeof search.k === 'string' ? { k: search.k } : {},
  loader: async ({ params }) => {
    const [{ routines }, { agents }] = await Promise.all([
      read<{ routines: Routine[] }>(`/v1/spaces/${params.space}/routines`),
      read<{ agents: Agent[] }>(`/v1/spaces/${params.space}/agents`),
    ]);
    return { routines, agents };
  },
  component: () => {
    const { routines, agents } = Route.useLoaderData();
    return <SkillsView selected={Route.useSearch().k} routines={routines} agents={agents} />;
  },
});
