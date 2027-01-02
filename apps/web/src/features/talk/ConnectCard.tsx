import { useEffect, useState } from 'react';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { useTalk } from '@/shared/data/talk.ts';
import { OfferedRow } from '@/features/connections/index.ts';
import { toolLogo, type OfferedTool, type Tool } from '@/shared/data/tools.ts';
import * as m from '@/paraglide/messages.js';

/**
 * A service the request needs and that is not there yet, connected without leaving the conversation
 * (spec 102): its own sign-in brings the person back here, and Trame goes on.
 */
export function ConnectCard({ id, name }: Readonly<{ id: string; name: string }>) {
  const { space, revision, refresh } = useConsole();
  const talk = useTalk();
  const [offer, setOffer] = useState<OfferedTool | null>(null);
  const [there, setThere] = useState(false);
  useEffect(() => {
    let here = true;
    call<{ tools: Tool[]; offered: OfferedTool[] }>('GET', '/v1/me/tools')
      .then(({ tools, offered }) => {
        if (!here) return;
        const found = offered.find((o) => o.id === id) ?? null;
        setOffer(found);
        setThere(tools.some((t) => t.address === found?.address && t.state === 'connected'));
      })
      .catch(() => undefined);
    return () => {
      here = false;
    };
  }, [id, revision]);
  if (there)
    return (
      <div className="did">
        <Icon name={toolLogo(id)} />
        <span>{m.connect_done({ name })}</span>
      </div>
    );
  if (!offer) return null;
  return (
    <div className="blk linkup">
      <OfferedRow
        offer={offer}
        back={() =>
          `/s/${space.id}/talk?${new URLSearchParams({ ...(talk.id ? { t: talk.id } : {}), linked: id }).toString()}`
        }
        added={() => {
          void refresh();
          void talk.follow({ kind: 'connect', id }, m.connect_done({ name }));
        }}
      />
    </div>
  );
}
