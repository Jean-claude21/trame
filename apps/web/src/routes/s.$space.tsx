import { createFileRoute, notFound, Outlet, useMatch } from '@tanstack/react-router';
import { requireMember } from '@/account/guards.ts';
import { readSpace } from '@/console/api.ts';
import { TableSettings } from '@trame/contracts';
import { ConsoleProvider } from '@/console/context.tsx';
import { AddSheet } from '@/console/AddSheet.tsx';
import { EntrySheet } from '@/console/EntrySheet.tsx';
import { TalkProvider } from '@/console/TalkProvider.tsx';
import { Shell } from '@/console/Shell.tsx';
import { ViewSheet } from '@/console/ViewSheet.tsx';
import { ExportSheet } from '@/console/ExportSheet.tsx';
import { FileSheet } from '@/console/FileSheet.tsx';
import { AddToolSheet, ToolSheet } from '@/console/ToolSheet.tsx';
import { RoutineSheet } from '@/console/RoutineSheet.tsx';
import { AccessSheet } from '@/console/AccessSheet.tsx';
import { ScheduledSheet } from '@/console/ScheduledSheet.tsx';
import { SharedScope } from '@/shares/SharedScope.tsx';
import { BoxesSheet, MailSheet, NewMailSheet } from '@/mail/index.ts';
import { ArrivedTrial } from '@/landing/trial/index.ts';
import * as m from '@/paraglide/messages.js';

export interface SheetSearch {
  e?: string;
  add?: string;
  /** The saved view shown in an app, and the word filter. */
  v?: string;
  q?: string;
  /** Table settings not saved yet, by collection (spec 033). */
  set?: Record<string, TableSettings>;
  /** The file whose sheet is open. */
  f?: string;
  /** A value a new entry starts with, as `field=value` (a calendar slot, a column of stages). */
  at?: string;
  /** One collection shown among several (audit 028). */
  t?: string;
  /** A service asked for in the conversation, and how its sign-in ended (spec 102). */
  linked?: string;
  tool?: string;
  /** The days a dashboard covers, when not those it opens on (spec 088). */
  per?: string;
}

const text = (search: Record<string, unknown>, key: string) =>
  typeof search[key] === 'string' && search[key] ? { [key]: search[key] as string } : {};

/** The settings of an address, those that make sense: a link made by hand never breaks a screen. */
const tables = (set: unknown): Pick<SheetSearch, 'set'> => {
  if (typeof set !== 'object' || set === null) return {};
  const good = Object.entries(set).flatMap(([type, settings]) => {
    const read = TableSettings.safeParse(settings);
    return read.success ? [[type, read.data] as const] : [];
  });
  return good.length ? { set: Object.fromEntries(good) } : {};
};

/** One space of the console: the window of the mockup, and the sheet named by `?e=` or `?add=`. */
export const Route = createFileRoute('/s/$space')({
  validateSearch: (search: Record<string, unknown>): SheetSearch => ({
    ...text(search, 'e'),
    ...text(search, 'add'),
    ...text(search, 'v'),
    ...text(search, 'q'),
    ...tables(search.set),
    ...text(search, 'f'),
    ...text(search, 'at'),
    ...text(search, 't'),
    ...text(search, 'linked'),
    ...text(search, 'tool'),
    ...text(search, 'per'),
  }),
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  loader: async ({ params }) => {
    const found = await readSpace(params.space);
    if (!found) throw notFound();
    return found;
  },
  head: ({ loaderData }) => ({
    meta: [{ title: loaderData ? `${loaderData.space.name} · ${m.meta_title()}` : m.meta_title() }],
  }),
  notFoundComponent: SpaceNotFound,
  component: Layout,
});

function Layout() {
  const { viewer } = Route.useRouteContext();
  const { spaces, space, structure, files, shared, mail } = Route.useLoaderData();
  // On something shared with them, a sheet reads that part, not their space.
  const part = useMatch({ from: '/s/$space/shared/$share', shouldThrow: false })?.loaderData;
  const search = Route.useSearch();
  const sheet = search.e ? (
    <EntrySheet key={search.e} id={search.e} />
  ) : search.f ? (
    <FileSheet key={search.f} id={search.f} />
  ) : search.add === 'routine' ? (
    <RoutineSheet />
  ) : search.add?.startsWith('mail:') ? (
    <MailSheet key={search.add} id={search.add.slice(5)} />
  ) : search.add === 'mail-new' ? (
    <NewMailSheet />
  ) : search.add === 'mail-boxes' ? (
    <BoxesSheet />
  ) : search.add === 'export' || search.add?.startsWith('export:') ? (
    <ExportSheet key={search.add} from={search.add.slice(7) || undefined} />
  ) : search.add === 'tool' ? (
    <AddToolSheet />
  ) : search.add?.startsWith('tool:') ? (
    <ToolSheet key={search.add} id={search.add.slice(5)} />
  ) : search.add === 'program' ||
    search.add?.startsWith('program:') ||
    search.add?.startsWith('assistant:') ? (
    <AccessSheet key={search.add} id={search.add} />
  ) : search.add === 'scheduled' || search.add?.startsWith('scheduled:') ? (
    <ScheduledSheet key={search.add} skill={search.add.slice(10) || undefined} />
  ) : search.add === 'view' || search.add?.startsWith('view:') ? (
    <ViewSheet
      key={search.add}
      viewId={search.add === 'view' ? null : search.add.slice(5)}
      start={search.at}
    />
  ) : search.add ? (
    <AddSheet key={search.add} typeId={search.add} at={search.at} />
  ) : (
    <aside className="sheet" />
  );
  return (
    <ConsoleProvider
      viewer={viewer}
      spaces={spaces}
      space={space}
      structure={structure}
      files={files}
      shared={shared}
      mail={mail}
    >
      <ArrivedTrial />
      <TalkProvider>
        <Shell sheet={part ? <SharedScope part={part}>{sheet}</SharedScope> : sheet}>
          <Outlet />
        </Shell>
      </TalkProvider>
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
