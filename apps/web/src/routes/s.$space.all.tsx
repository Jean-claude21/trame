import { createFileRoute } from '@tanstack/react-router';
import { read, type Entry } from '@/console/api.ts';
import { AppView } from '@/console/AppView.tsx';
import { useConsole } from '@/console/context.tsx';
import { spaceHolder } from '@/console/holders.tsx';
import * as m from '@/paraglide/messages.js';

/** The whole space (spec 023): every collection, and the views saved across them. */
export const Route = createFileRoute('/s/$space/all')({
  loader: async ({ params }) =>
    (await read<{ entries: Entry[] }>(`/v1/spaces/${params.space}/entries?limit=500`)).entries,
  component: Whole,
});

function Whole() {
  const { structure } = useConsole();
  const search = Route.useSearch();
  return (
    <AppView
      holder={spaceHolder(structure, m.space_all())}
      entries={Route.useLoaderData()}
      selected={search.e}
      viewId={search.v}
      query={search.q ?? ''}
      only={search.t}
    />
  );
}
