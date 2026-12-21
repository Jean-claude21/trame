import { createFileRoute, notFound } from '@tanstack/react-router';
import { read, type Entry } from '@/console/api.ts';
import { AppView } from '@/console/AppView.tsx';
import { useConsole } from '@/console/context.tsx';
import { holderById } from '@/console/holders.tsx';

/** A collection on its own (spec 021): the same screen as an app, with one collection. */
export const Route = createFileRoute('/s/$space/c/$type')({
  loader: async ({ params }) =>
    (
      await read<{ entries: Entry[] }>(
        `/v1/spaces/${params.space}/entries?type=${params.type}&limit=500`,
      )
    ).entries,
  component: Collection,
});

function Collection() {
  const { structure } = useConsole();
  const { type: id } = Route.useParams();
  const search = Route.useSearch();
  const holder = holderById(structure, id);
  if (!holder || holder.app) throw notFound();
  return (
    <AppView
      key={holder.id}
      holder={holder}
      entries={Route.useLoaderData()}
      selected={search.e}
      viewId={search.v}
      query={search.q ?? ''}
    />
  );
}
