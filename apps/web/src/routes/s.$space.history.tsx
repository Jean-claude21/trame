import { createFileRoute } from '@tanstack/react-router';
import { read } from '@/shared/data/api.ts';
import type { Change } from '@/shared/data/shapes.ts';
import { HISTORY_PAGE, HistoryView, type Source } from '@/features/history/index.ts';

export const Route = createFileRoute('/s/$space/history')({
  loader: async ({ params }) => {
    const [page, kinds] = await Promise.all([
      read<{ changes: Change[] }>(`/v1/spaces/${params.space}/changes?limit=${HISTORY_PAGE}`),
      read<{ sources: Source[] }>(`/v1/spaces/${params.space}/changes/sources`),
    ]);
    return { changes: page.changes, sources: kinds.sources };
  },
  component: () => {
    const { changes, sources } = Route.useLoaderData();
    return <HistoryView changes={changes} sources={sources} />;
  },
});
