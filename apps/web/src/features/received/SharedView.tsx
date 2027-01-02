import { useState } from 'react';
import { useNavigate, useRouter, useSearch } from '@tanstack/react-router';
import { call } from '@/shared/data/api.ts';
import { AppView } from '@/features/views/index.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { holderOfApp, holderOfType, spaceHolder, type Holder } from '@/shared/words/holders.tsx';
import { SharedEntryPage } from '@/features/entries/index.ts';
import * as m from '@/paraglide/messages.js';

/** What someone shares, as they see it, with who shares it and what the person may do. */
export function SharedView({ home }: Readonly<{ home: string }>) {
  const { space, structure } = useConsole();
  const part = space.shared!;
  const search = useSearch({ from: '/s/$space' });
  const app = structure.apps[0];
  const holder: Holder =
    part.kind === 'app' && app
      ? holderOfApp(structure, app)
      : part.kind === 'type' && structure.types[0]
        ? holderOfType(structure, structure.types[0])
        : spaceHolder(structure, part.name);
  return (
    <>
      <SharedBar home={home} />
      {part.kind === 'entry' ? (
        <SharedEntryPage />
      ) : (
        <AppView
          key={part.id}
          holder={holder}
          read={{ entries: part.entries, names: part.names, linked: {} }}
          selected={search.e}
          viewId={search.v}
          query={search.q ?? ''}
          only={search.t}
          draft={search.set}
        />
      )}
    </>
  );
}

function SharedBar({ home }: Readonly<{ home: string }>) {
  const { space, toast } = useConsole();
  const navigate = useNavigate();
  const router = useRouter();
  const [sure, setSure] = useState(false);
  const part = space.shared!;
  async function leave() {
    try {
      await call('DELETE', `/v1/shared/${part.id}`);
      await navigate({ to: '/s/$space', params: { space: home } });
      // The bar still lists it until the space is read again.
      await router.invalidate();
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  return (
    <div className="shared-bar">
      <span>
        {m.shared_by({ from: part.from })} ·{' '}
        {part.right === 'edit' ? m.shared_you_edit() : m.shared_you_read()}
      </span>
      {sure ? (
        <span className="acts">
          <span>{m.shared_leave_sure()}</span>
          <button className="btn sm danger" type="button" onClick={() => void leave()}>
            {m.shared_leave()}
          </button>
          <button className="btn sm ghost" type="button" onClick={() => setSure(false)}>
            {m.cancel()}
          </button>
        </span>
      ) : (
        <button className="btn sm ghost" type="button" onClick={() => setSure(true)}>
          {m.shared_leave()}
        </button>
      )}
    </div>
  );
}
