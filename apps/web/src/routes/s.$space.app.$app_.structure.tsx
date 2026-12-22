import { createFileRoute, notFound } from '@tanstack/react-router';
import { read, type Entry } from '@/console/api.ts';
import { useConsole } from '@/console/context.tsx';
import { holderOfApp } from '@/console/holders.tsx';
import { StructureView } from '@/console/StructureView.tsx';

/** An app's structure editor: its types, fields and rules (spec 007). */
export const Route = createFileRoute('/s/$space/app/$app_/structure')({
  loader: async ({ params }) =>
    (await read<{ entries: Entry[] }>(`/v1/spaces/${params.space}/entries?limit=500`)).entries,
  component: Structure,
});

function Structure() {
  const { structure } = useConsole();
  const { app: id } = Route.useParams();
  const { t: only } = Route.useSearch();
  const app = structure.apps.find((a) => a.id === id);
  if (!app) throw notFound();
  return (
    <StructureView
      key={`${app.id}:${only ?? ''}`}
      {...(only ? { only } : {})}
      holder={holderOfApp(structure, app)}
      entries={Route.useLoaderData()}
    />
  );
}
