import { createFileRoute } from '@tanstack/react-router';
import { readEntries } from '@/shared/data/api.ts';
import { AppView } from '@/features/views/index.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { spaceHolder } from '@/shared/words/holders.tsx';
import * as m from '@/paraglide/messages.js';

/** The whole space (spec 023): every collection, and the views saved across them. */
export const Route = createFileRoute('/s/$space/all')({
  loader: ({ params }) => readEntries(params.space),
  component: Whole,
});

function Whole() {
  const { structure } = useConsole();
  const search = Route.useSearch();
  const read = Route.useLoaderData();
  return (
    <AppView
      holder={spaceHolder(structure, m.space_all())}
      read={read}
      draft={search.set}
      selected={search.e}
      viewId={search.v}
      query={search.q ?? ''}
      only={search.t}
    />
  );
}
