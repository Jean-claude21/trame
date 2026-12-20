import { createFileRoute } from '@tanstack/react-router';
import { read, type Change, type Entry } from '@/console/api.ts';
import { Home } from '@/console/Home.tsx';

export const Route = createFileRoute('/s/$space/')({
  loader: async ({ params }) => {
    const base = `/v1/spaces/${params.space}`;
    const [proposed, entries, recent] = await Promise.all([
      read<{ changes: Change[] }>(`${base}/changes?state=proposed`),
      read<{ entries: Entry[] }>(`${base}/entries?limit=500`),
      read<{ changes: Change[] }>(`${base}/changes?limit=200`),
    ]);
    const since = Date.now() - 24 * 3600 * 1000;
    return {
      proposed: proposed.changes,
      entries: entries.entries,
      today: recent.changes.filter((c) => Date.parse(c.createdAt) > since).length,
    };
  },
  component: () => {
    const data = Route.useLoaderData();
    return <Home proposed={data.proposed} entries={data.entries} today={data.today} />;
  },
});
