import { useEffect } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useTalk } from '@/shared/data/talk.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { TalkView } from '@/features/talk/index.ts';
import * as m from '@/paraglide/messages.js';

/**
 * The conversation on its own page; `?t=` opens one of before, as a routine's message does. `linked` and
 * `tool` come from the sign-in of a service asked for here (spec 102): Trame goes on from there.
 */
export const Route = createFileRoute('/s/$space/talk')({ component: TalkPage });

function TalkPage() {
  const { t, linked, tool } = Route.useSearch();
  const navigate = useNavigate();
  const { load, id, follow } = useTalk();
  const { toast } = useConsole();
  useEffect(() => {
    if (t && t !== id) void load(t).catch((e: unknown) => toast(failure(e), { refused: true }));
    // Once per address: the person may start another one from here.
  }, [t]);
  useEffect(() => {
    if (!linked || !t || id !== t) return;
    // Taken out of the address first: a reload never asks twice.
    void navigate({ to: '.', search: { t }, replace: true });
    if (tool === 'connected') void follow({ kind: 'connect', id: linked });
    else toast(m.connect_not_done(), { refused: true });
  }, [linked, tool, t, id]);
  return <TalkView page />;
}
