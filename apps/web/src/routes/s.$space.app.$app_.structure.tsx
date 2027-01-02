import { createFileRoute, notFound } from '@tanstack/react-router';
import { readEntries } from '@/shared/data/api.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { holderOfApp } from '@/shared/words/holders.tsx';
import { StructureView } from '@/features/topics/index.ts';

/** An app's structure editor: its types, fields and rules (spec 007). */
export const Route = createFileRoute('/s/$space/app/$app_/structure')({
  loader: ({ params }) => readEntries(params.space),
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
      entries={Route.useLoaderData().entries}
    />
  );
}
