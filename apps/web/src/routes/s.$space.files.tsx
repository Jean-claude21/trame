import { createFileRoute } from '@tanstack/react-router';
import { FilesView } from '@/features/files/index.ts';

/** Every file of the space; `?filter=unfiled` keeps those no record uses yet. */
export const Route = createFileRoute('/s/$space/files')({
  validateSearch: (search: Record<string, unknown>): { filter?: 'unfiled' } =>
    search.filter === 'unfiled' ? { filter: 'unfiled' } : {},
  component: () => <FilesView unfiled={Route.useSearch().filter === 'unfiled'} />,
});
