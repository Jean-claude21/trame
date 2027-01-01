import { createFileRoute, notFound } from '@tanstack/react-router';
import { requireMember } from '@/account/guards.ts';
import { ADMIN_TABS, AdminView, type AdminTab } from '@/admin/AdminView.tsx';
import type { Need, Overview, People } from '@/admin/data.ts';
import { ApiError, read } from '@/console/api.ts';
import * as m from '@/paraglide/messages.js';

/** The platform's own space (spec 066), outside every space. The server decides who may read it. */
export const Route = createFileRoute('/admin')({
  validateSearch: (search: Record<string, unknown>): { tab?: AdminTab; q?: string } => ({
    ...(ADMIN_TABS.includes(search.tab as AdminTab) ? { tab: search.tab as AdminTab } : {}),
    ...(typeof search.q === 'string' && search.q ? { q: search.q } : {}),
  }),
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  loaderDeps: ({ search }) => ({ q: search.q ?? '' }),
  loader: async ({ deps }) => {
    try {
      const [overview, people, { needs }] = await Promise.all([
        read<Overview>('/v1/admin/overview'),
        read<People>(`/v1/admin/people?q=${encodeURIComponent(deps.q)}`),
        read<{ needs: Need[] }>('/v1/admin/needs'),
      ]);
      return { overview, people, needs };
    } catch (error) {
      // To anyone else, the address leads nowhere.
      if (error instanceof ApiError && error.status === 403) throw notFound();
      throw error;
    }
  },
  head: () => ({ meta: [{ title: `${m.nav_admin()} · ${m.meta_title()}` }] }),
  notFoundComponent: () => (
    <div className="entry-wrap">
      <div className="auth-card">
        <h1>{m.adm_closed()}</h1>
        <a className="btn pri lg full" href="/">
          {m.invite_home()}
        </a>
      </div>
    </div>
  ),
  component: () => {
    const { tab, q } = Route.useSearch();
    const { overview, people, needs } = Route.useLoaderData();
    return (
      <AdminView
        tab={tab ?? 'overview'}
        q={q ?? ''}
        overview={overview}
        people={people}
        needs={needs}
      />
    );
  },
});
