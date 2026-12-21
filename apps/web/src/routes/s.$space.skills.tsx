import { createFileRoute } from '@tanstack/react-router';
import { SkillsView } from '@/console/SkillsView.tsx';

/** The skills of the space (spec 024); `?k=` opens one. */
export const Route = createFileRoute('/s/$space/skills')({
  validateSearch: (search: Record<string, unknown>): { k?: string } =>
    typeof search.k === 'string' ? { k: search.k } : {},
  component: () => <SkillsView selected={Route.useSearch().k} />,
});
