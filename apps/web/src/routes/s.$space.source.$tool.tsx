import { createFileRoute } from '@tanstack/react-router';
import { SourcePage } from '@/features/sources/index.ts';

/** A tool with its own sign-in: what it holds, and where it enters in Trame (spec 130). */
export const Route = createFileRoute('/s/$space/source/$tool')({
  validateSearch: (search: Record<string, unknown>) => ({
    ...(search.opened ? { opened: 1 } : {}),
    ...(typeof search.problem === 'string' ? { problem: search.problem } : {}),
  }),
  component: () => {
    const { tool } = Route.useParams();
    return <SourcePage key={tool} {...Route.useSearch()} tool={tool} />;
  },
});
