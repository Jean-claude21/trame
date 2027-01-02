import { createFileRoute } from '@tanstack/react-router';
import { read } from '@/shared/data/api.ts';
import type { Routine } from '@/shared/data/routineShapes.ts';
import { SkillsView } from '@/features/skills/index.ts';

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
