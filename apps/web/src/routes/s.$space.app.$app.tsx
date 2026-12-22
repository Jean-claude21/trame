import { createFileRoute, notFound } from '@tanstack/react-router';
import { MAX_ENTRIES, readEntries } from '@/console/api.ts';
import { AppView } from '@/console/AppView.tsx';
import { useConsole } from '@/console/context.tsx';
import { holderOfApp } from '@/console/holders.tsx';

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
  const types = new Set(holder.types.map((t) => t.id));
  const { entries: read, names } = Route.useLoaderData();
  const entries = read.filter((e) => types.has(e.typeId));
  return (
    <AppView
      key={holder.id}
      holder={holder}
      entries={entries}
      names={names}
      partial={read.length === MAX_ENTRIES}
      draft={search.set}
      selected={search.e}
      viewId={search.v}
      query={search.q ?? ''}
      only={search.t}
    />
  );
}
