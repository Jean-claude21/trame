import { createFileRoute } from '@tanstack/react-router';
import { read, type Routine } from '@/console/api.ts';
import { SkillsView } from '@/console/SkillsView.tsx';

/** The skills of the space (spec 024); `?k=` opens one. */
export const Route = createFileRoute('/s/$space/skills')({
  validateSearch: (search: Record<string, unknown>): { k?: string } =>
    typeof search.k === 'string' ? { k: search.k } : {},
  loader: async ({ params }) => {
    return read<{ routines: Routine[] }>(`/v1/spaces/${params.space}/routines`);
  },
  component: () => {
    const { routines } = Route.useLoaderData();
    return <SkillsView selected={Route.useSearch().k} routines={routines} />;
  },
});
