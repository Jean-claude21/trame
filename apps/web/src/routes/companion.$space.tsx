import { createFileRoute, redirect } from '@tanstack/react-router';
import { Companion } from '@/features/companion/index.ts';
import { requireMember } from '@/account/guards.ts';
import { readSpace } from '@/shared/data/api.ts';
import { ConsoleProvider } from '@/shared/data/context.tsx';
import { TalkProvider } from '@/features/talk/index.ts';

/** The companion in one space (spec 052): the desktop window, or a tab of its own. */
export const Route = createFileRoute('/companion/$space')({
  beforeLoad: ({ context }) => {
    if (!context.viewer) throw redirect({ to: '/companion' });
    return { viewer: requireMember(context.viewer) };
  },
  loader: async ({ params }) => {
    const found = await readSpace(params.space);
    if (!found) throw redirect({ to: '/companion' });
    return found;
  },
  component: Page,
});

function Page() {
  const { viewer } = Route.useRouteContext();
  const data = Route.useLoaderData();
  return (
    <ConsoleProvider viewer={viewer} {...data}>
      <TalkProvider>
        <Companion />
      </TalkProvider>
    </ConsoleProvider>
  );
}
