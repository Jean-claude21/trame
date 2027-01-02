import { createFileRoute, notFound } from '@tanstack/react-router';
import { readEntries } from '@/shared/data/api.ts';
import { AppView } from '@/features/views/index.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { holderOfApp } from '@/shared/words/holders.tsx';

export const Route = createFileRoute('/s/$space/app/$app')({
  loader: ({ params }) => readEntries(params.space),
  component: App,
});

function App() {
  const { structure } = useConsole();
  const { app: id } = Route.useParams();
  const search = Route.useSearch();
  const app = structure.apps.find((a) => a.id === id);
  if (!app) throw notFound();
  const holder = holderOfApp(structure, app);
  const read = Route.useLoaderData();
  return (
    <AppView
      key={holder.id}
      holder={holder}
      read={read}
      draft={search.set}
      selected={search.e}
      viewId={search.v}
      query={search.q ?? ''}
      only={search.t}
    />
  );
}
