import { createFileRoute, Navigate, notFound } from '@tanstack/react-router';
import { readEntries } from '@/shared/data/api.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { holderById } from '@/shared/words/holders.tsx';
import { StructureView } from '@/features/topics/index.ts';

/** The structure of a collection on its own: its fields and rules (spec 021). */
export const Route = createFileRoute('/s/$space/c/$type_/structure')({
  loader: ({ params }) => readEntries(params.space, params.type),
  component: Structure,
});

function Structure() {
  const { structure } = useConsole();
  const { space, type: id } = Route.useParams();
  const { entries } = Route.useLoaderData();
  const type = structure.types.find((t) => t.id === id);
  // A collection moved into an app keeps its old address: it leads to its place there.
  if (type?.appId)
    return (
      <Navigate
        replace
        to="/s/$space/app/$app/structure"
        params={{ space, app: type.appId }}
        search={{ t: id }}
      />
    );
  const holder = holderById(structure, id);
  if (!holder || holder.app) throw notFound();
  return <StructureView key={holder.id} holder={holder} entries={entries} />;
}
