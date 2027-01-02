import { useState } from 'react';
import { Icon } from '@trame/design';
import type { View } from '@/shared/data/shapes.ts';
import type { Holder } from '@/shared/words/holders.tsx';
import { ShareModal } from './ShareModal.tsx';
import type { Part } from './shares.ts';
import * as m from '@/paraglide/messages.js';

/** « Partager » what is on screen: the saved view open, or all of the app. */
export function ShareButton({ holder, view }: Readonly<{ holder: Holder; view: View }>) {
  const [open, setOpen] = useState(false);
  const parts: Part[] = [
    ...(view.id ? [{ kind: 'view' as const, target: view.id, name: view.name }] : []),
    ...(holder.whole
      ? []
      : [
          {
            kind: holder.app ? ('app' as const) : ('type' as const),
            target: holder.id,
            name: holder.name,
          },
        ]),
  ];
  return (
    <>
      <button
        className="btn sm ghost"
        type="button"
        aria-label={m.share()}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Icon name="i-users" />
        <span className="hm-l">{m.share()}</span>
      </button>
      {open ? <ShareModal parts={parts} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
