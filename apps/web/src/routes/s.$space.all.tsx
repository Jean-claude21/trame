import { createFileRoute } from '@tanstack/react-router';
import { MAX_ENTRIES, readEntries } from '@/console/api.ts';
import { AppView } from '@/console/AppView.tsx';
import { useConsole } from '@/console/context.tsx';
import { spaceHolder } from '@/console/holders.tsx';
import * as m from '@/paraglide/messages.js';

/** The whole space (spec 023): every collection, and the views saved across them. */
export const Route = createFileRoute('/s/$space/all')({
  loader: ({ params }) => readEntries(params.space),
  component: Whole,
});

function Whole() {
  const { structure } = useConsole();
  const search = Route.useSearch();
  const { entries: read, names } = Route.useLoaderData();
  return (
    <AppView
      holder={spaceHolder(structure, m.space_all())}
      entries={read}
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
