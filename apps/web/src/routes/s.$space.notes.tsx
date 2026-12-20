import { createFileRoute } from '@tanstack/react-router';
import { read, type Entry } from '@/console/api.ts';
import { NotesView } from '@/console/NotesView.tsx';

export const Route = createFileRoute('/s/$space/notes')({
  loader: async ({ params }) =>
    (await read<{ entries: Entry[] }>(`/v1/spaces/${params.space}/entries?type=note&limit=500`))
      .entries,
  component: () => <NotesView notes={Route.useLoaderData()} />,
});
