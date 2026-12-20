import { createFileRoute, notFound, Outlet } from '@tanstack/react-router';
import { requireMember } from '@/account/guards.ts';
import { read, type Space, type Structure } from '@/console/api.ts';
import { ConsoleProvider } from '@/console/context.tsx';
import { AddSheet, EntrySheet } from '@/console/EntrySheet.tsx';
import { Shell } from '@/console/Shell.tsx';
import * as m from '@/paraglide/messages.js';

export interface SheetSearch {
  e?: string;
  add?: string;
}

/** One space of the console: the window of the mockup, and the sheet named by `?e=` or `?add=`. */
export const Route = createFileRoute('/s/$space')({
  validateSearch: (search: Record<string, unknown>): SheetSearch => ({
    ...(typeof search.e === 'string' && search.e ? { e: search.e } : {}),
    ...(typeof search.add === 'string' && search.add ? { add: search.add } : {}),
  }),
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  loader: async ({ params }) => {
    const { spaces } = await read<{ spaces: Space[] }>('/v1/spaces');
    const space = spaces.find((s) => s.id === params.space);
    if (!space) throw notFound();
    const structure = await read<Structure>(`/v1/spaces/${space.id}/structure`);
    return { spaces, space, structure };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: loaderData ? `${loaderData.space.name} · ${m.meta_title()}` : m.meta_title() }],
  }),
  notFoundComponent: SpaceNotFound,
  component: Layout,
});

function Layout() {
  const { viewer } = Route.useRouteContext();
  const { spaces, space, structure } = Route.useLoaderData();
  const search = Route.useSearch();
  const sheet = search.e ? (
    <EntrySheet key={search.e} id={search.e} />
  ) : search.add ? (
    <AddSheet key={search.add} typeId={search.add} />
  ) : (
    <aside className="sheet" />
  );
  return (
    <ConsoleProvider viewer={viewer} spaces={spaces} space={space} structure={structure}>
      <Shell sheet={sheet}>
        <Outlet />
      </Shell>
    </ConsoleProvider>
  );
}

function SpaceNotFound() {
  return (
    <div className="entry-wrap">
      <div className="auth-card">
        <h1>{m.space_not_found()}</h1>
        <p className="lead">{m.space_not_found_lead()}</p>
        <a className="btn pri lg full" href="/">
          {m.invite_home()}
        </a>
      </div>
    </div>
  );
}
