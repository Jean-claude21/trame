import { createFileRoute } from '@tanstack/react-router';
import { read, type Agent, type Change, type Entry, type Routine } from '@/console/api.ts';
import type { PluggedAssistant } from '@/console/Plugged.tsx';
import { Home } from '@/console/Home.tsx';

export const Route = createFileRoute('/s/$space/')({
  loader: async ({ params }) => {
    const base = `/v1/spaces/${params.space}`;
    const [proposed, entries, recent, assistants, routines, agents] = await Promise.all([
      read<{ changes: Change[] }>(`${base}/changes?state=proposed`),
      read<{ entries: Entry[] }>(`${base}/entries?limit=500`),
      read<{ changes: Change[] }>(`${base}/changes?limit=200`),
      read<{ assistants: PluggedAssistant[] }>('/v1/assistants'),
      read<{ routines: Routine[] }>(`${base}/routines`),
      read<{ agents: Agent[] }>(`${base}/agents`),
    ]);
    const since = Date.now() - 24 * 3600 * 1000;
    return {
      proposed: proposed.changes,
      entries: entries.entries,
      today: recent.changes.filter((c) => Date.parse(c.createdAt) > since).length,
      plugged: {
        assistants: assistants.assistants,
        routines: routines.routines,
        agents: agents.agents,
      },
    };
  },
  component: () => {
    const data = Route.useLoaderData();
    return (
      <Home
        proposed={data.proposed}
        entries={data.entries}
        today={data.today}
        plugged={data.plugged}
      />
    );
  },
});
