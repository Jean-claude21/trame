import { createFileRoute } from '@tanstack/react-router';
import { read, type Change } from '@/console/api.ts';
import { HistoryView } from '@/console/HistoryView.tsx';

export const Route = createFileRoute('/s/$space/history')({
  loader: async ({ params }) =>
    (await read<{ changes: Change[] }>(`/v1/spaces/${params.space}/changes?limit=200`)).changes,
  component: () => <HistoryView changes={Route.useLoaderData()} />,
});
