import { call } from '@/shared/data/api.ts';
import { canApply, type Change } from '@/shared/data/shapes.ts';
import { ActorAvatar } from '@/shared/ui/ActorAvatar.tsx';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { summaryOf, VIA_TEXT, whoOf } from '@/shared/words/format.ts';
import { type Same, WaitingSame } from '@/features/follows/index.ts';

import { ServicesAsked } from '@/features/services/index.ts';
import type { ToolCall } from '@/shared/data/tools.ts';
import { WaitingCall } from '@/features/connections/index.ts';
import * as m from '@/paraglide/messages.js';

/** French quotes keep to their words at the end of a line. */
const held = (text: string) => text.replaceAll('« ', '«\u00a0').replaceAll(' »', '\u00a0»');

/** What waits for the person's word: on the home page, and from the bar on any other (spec 117). */
export function Decisions({
  proposed,
  calls,
  sames = [],
}: Readonly<{ proposed: Change[]; calls: ToolCall[]; sames?: Same[] }>) {
  const { viewer, space, structure, files, refresh, toast } = useConsole();
  // Who can apply decides; who can only propose sees their suggestions wait.
  const decides = canApply(space.role);

  async function decide(change: Change, verb: 'accept' | 'refuse') {
    try {
      const decided = await call<Change>(
        'POST',
        `/v1/spaces/${space.id}/changes/${change.id}/${verb}`,
      );
      await refresh();
      toast(verb === 'accept' ? m.toast_accepted() : m.toast_refused(), {
        impact: decided.impact ?? [],
        ...(decided.state === 'applied' ? { undo: change.id } : {}),
      });
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }

  return (
    <>
      {calls.map((c) => (
        <WaitingCall key={c.id} waiting={c} onDecided={() => void refresh()} />
      ))}
      {sames.map((s) => (
        <WaitingSame key={`${s.follow} ${s.item}`} same={s} onSaid={() => undefined} />
      ))}
      {proposed.map((change) => (
        <div className="dc" key={change.id}>
          <ActorAvatar change={change} />
          <div className="body">
            <b>
              {whoOf(change, viewer)} · {held(summaryOf(change, structure, files))}
            </b>
            <small>
              {VIA_TEXT[change.via]()}
              {change.said ? ` · « ${change.said} »` : ''}
            </small>
            <ServicesAsked change={change} />
          </div>
          <div className="acts">
            {decides ? (
              <>
                <button
                  className="btn sm pri"
                  type="button"
                  onClick={() => decide(change, 'accept')}
                >
                  {m.accept()}
                </button>
                <button
                  className="btn sm ghost"
                  type="button"
                  onClick={() => decide(change, 'refuse')}
                >
                  {m.refuse()}
                </button>
              </>
            ) : (
              <span className="chip">{m.waiting_owner()}</span>
            )}
          </div>
        </div>
      ))}
    </>
  );
}
