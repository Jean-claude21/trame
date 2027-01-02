import type { Same } from '@/features/follows/index.ts';
import { createFileRoute } from '@tanstack/react-router';
import { read, readEntries } from '@/shared/data/api.ts';
import type { Change } from '@/shared/data/shapes.ts';
import type { Routine } from '@/shared/data/routineShapes.ts';
import { readAccesses } from '@/features/connections/index.ts';
import type { ToolCall } from '@/shared/data/tools.ts';
import { type Idea, Home } from '@/features/home/index.ts';
import type { Work } from '@/features/works/index.ts';
import type { Held } from '@/features/routines/index.ts';

export const Route = createFileRoute('/s/$space/')({
  loader: async ({ params }) => {
    const base = `/v1/spaces/${params.space}`;
    const [
      proposed,
      entries,
      recent,
      { accesses },
      routines,
      { calls },
      { ideas },
      { works },
      { held },
      { sames },
    ] = await Promise.all([
      read<{ changes: Change[] }>(`${base}/changes?state=proposed`),
      readEntries(params.space),
      read<{ changes: Change[] }>(`${base}/changes?limit=200`),
      readAccesses(params.space),
      read<{ routines: Routine[] }>(`${base}/routines`),
      read<{ calls: ToolCall[] }>('/v1/me/tool-calls?state=waiting'),
      read<{ ideas: Idea[] }>('/v1/me/ideas'),
      read<{ works: Work[] }>(`/v1/me/works?open=1&space=${params.space}`),
      read<{ held: Held[] }>(`/v1/me/held?space=${params.space}`),
      read<{ sames: Same[] }>('/v1/me/follows/sames'),
    ]);
    const since = Date.now() - 24 * 3600 * 1000;
    return {
      // Those of a work are decided on its card.
      calls: calls.filter((c) => !works.some((w) => w.steps.some((s) => s.calls.includes(c.id)))),
      sames,
      works,
      held,
      ideas,
      proposed: proposed.changes,
      entries: entries.entries,
      today: recent.changes.filter((c) => Date.parse(c.createdAt) > since).length,
      plugged: { accesses, routines: routines.routines },
    };
  },
  component: () => {
    const data = Route.useLoaderData();
    return (
      <Home
        calls={data.calls}
        sames={data.sames}
        ideas={data.ideas}
        works={data.works}
        held={data.held}
        proposed={data.proposed}
        entries={data.entries}
        today={data.today}
        plugged={data.plugged}
      />
    );
  },
});
