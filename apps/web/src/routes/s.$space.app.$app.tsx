import { createFileRoute, notFound } from '@tanstack/react-router';
import { read, type Entry } from '@/console/api.ts';
import { AppView } from '@/console/AppView.tsx';
import { useConsole } from '@/console/context.tsx';

export const Route = createFileRoute('/s/$space/app/$app')({
  loader: async ({ params }) =>
    (await read<{ entries: Entry[] }>(`/v1/spaces/${params.space}/entries?limit=500`)).entries,
  component: App,
});

function App() {
  const { structure } = useConsole();
  const { app: id } = Route.useParams();
  const search = Route.useSearch();
  const app = structure.apps.find((a) => a.id === id);
  if (!app) throw notFound();
  const types = new Set(structure.types.filter((t) => t.appId === id).map((t) => t.id));
  const entries = Route.useLoaderData().filter((e) => e.typeId && types.has(e.typeId));
  return (
    <AppView
      app={app}
      entries={entries}
      selected={search.e}
      viewId={search.v}
      query={search.q ?? ''}
    />
  );
}
