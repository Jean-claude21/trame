import { createFileRoute, Navigate, notFound } from '@tanstack/react-router';
import { readEntries } from '@/shared/data/api.ts';
import { AppView } from '@/features/views/index.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { holderById } from '@/shared/words/holders.tsx';

/** A collection on its own (spec 021): the same screen as an app, with one collection. */
export const Route = createFileRoute('/s/$space/c/$type')({
  loader: ({ params }) => readEntries(params.space, params.type),
  component: Collection,
});

function Collection() {
  const { structure } = useConsole();
  const { space, type: id } = Route.useParams();
  const search = Route.useSearch();
  const read = Route.useLoaderData();
  const type = structure.types.find((t) => t.id === id);
  // A collection moved into an app keeps its old address: it leads to its place there.
  if (type?.appId)
    return (
      <Navigate
        replace
        to="/s/$space/app/$app"
        params={{ space, app: type.appId }}
        search={{ ...search, t: id }}
      />
    );
  const holder = holderById(structure, id);
  if (!holder || holder.app) throw notFound();
  return (
    <AppView
      key={holder.id}
      holder={holder}
      read={read}
      draft={search.set}
      selected={search.e}
      viewId={search.v}
      query={search.q ?? ''}
    />
  );
}
