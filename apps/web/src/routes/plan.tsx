import { createFileRoute, redirect } from '@tanstack/react-router';
import { read } from '@/shared/data/api.ts';
import type { Space } from '@/shared/data/shapes.ts';

/** The address e-mails give: the person's plan, in the settings of their first space. */
export const Route = createFileRoute('/plan')({
  beforeLoad: async ({ context }) => {
    if (!context.viewer) throw redirect({ href: '/sign-in' });
    if (!context.viewer.termsAccepted) throw redirect({ to: '/welcome' });
    const { spaces } = await read<{ spaces: Space[] }>('/v1/spaces');
    throw redirect({ href: `/s/${spaces[0]!.id}/settings?tab=plan` });
  },
});
