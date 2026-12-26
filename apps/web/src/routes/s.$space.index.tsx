import { createFileRoute } from '@tanstack/react-router';
import { read, readEntries, type Change, type Routine } from '@/console/api.ts';
import { readAccesses } from '@/console/access.ts';
import type { ToolCall } from '@/console/tools.ts';
import type { Idea } from '@/console/Ideas.tsx';
import { Home } from '@/console/Home.tsx';

export const Route = createFileRoute('/s/$space/')({
  loader: async ({ params }) => {
    const base = `/v1/spaces/${params.space}`;
    const [proposed, entries, recent, { accesses }, routines, { calls }, { ideas }] =
      await Promise.all([
        read<{ changes: Change[] }>(`${base}/changes?state=proposed`),
        readEntries(params.space),
        read<{ changes: Change[] }>(`${base}/changes?limit=200`),
        readAccesses(params.space),
        read<{ routines: Routine[] }>(`${base}/routines`),
        read<{ calls: ToolCall[] }>('/v1/me/tool-calls?state=waiting'),
        read<{ ideas: Idea[] }>('/v1/me/ideas'),
      ]);
    const since = Date.now() - 24 * 3600 * 1000;
    return {
      calls,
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
        ideas={data.ideas}
        proposed={data.proposed}
        entries={data.entries}
        today={data.today}
        plugged={data.plugged}
      />
    );
  },
});
