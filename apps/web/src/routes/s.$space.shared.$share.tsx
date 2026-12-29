import { createFileRoute, notFound } from '@tanstack/react-router';
import { readShared } from '@/console/api.ts';
import { SharedScope } from '@/shares/SharedScope.tsx';
import { SharedView } from '@/shares/SharedView.tsx';
import * as m from '@/paraglide/messages.js';

export const Route = createFileRoute('/s/$space/shared/$share')({
  loader: async ({ params }) => {
    const part = await readShared(params.share);
    if (!part) throw notFound();
    return part;
  },
  head: ({ loaderData }) => ({
    meta: [{ title: loaderData ? `${loaderData.name} · ${m.meta_title()}` : m.meta_title() }],
  }),
  notFoundComponent: Gone,
  component: Shared,
});

function Shared() {
  const part = Route.useLoaderData();
  const { space } = Route.useParams();
  return (
    <SharedScope part={part}>
      <SharedView home={space} />
    </SharedScope>
  );
}

function Gone() {
  return (
    <div className="empty big">
      <b>{m.shared_gone()}</b>
      <p>{m.shared_gone_lead()}</p>
    </div>
  );
}
