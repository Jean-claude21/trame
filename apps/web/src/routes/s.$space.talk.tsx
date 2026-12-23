import { useEffect } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useTalk } from '@/console/talk.ts';
import { failure, useConsole } from '@/console/context.tsx';
import { TalkView } from '@/console/TalkView.tsx';

/** The conversation on its own page; `?t=` opens one of before, as a routine's message does. */
export const Route = createFileRoute('/s/$space/talk')({ component: TalkPage });

function TalkPage() {
  const { t } = Route.useSearch();
  const { load, id } = useTalk();
  const { toast } = useConsole();
  useEffect(() => {
    if (t && t !== id) void load(t).catch((e: unknown) => toast(failure(e), { refused: true }));
    // Once per address: the person may start another one from here.
  }, [t]);
  return <TalkView page />;
}
