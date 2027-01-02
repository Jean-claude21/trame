import { Icon } from '@trame/design';
import { useState } from 'react';
import * as m from '@/paraglide/messages.js';
import { call } from '@/shared/data/api.ts';
import { useConsole, failure } from '@/shared/data/context.tsx';

/** Copies the invitation's link, to send wherever one talks (spec 077). It opens for that address only. */

export function CopyLink({ path, main }: Readonly<{ path: string; main?: boolean }>) {
  const { toast } = useConsole();
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState('');
  async function copy() {
    setBusy(true);
    try {
      const made = link || (await call<{ link: string }>('POST', path)).link;
      setLink(made);
      await navigator.clipboard.writeText(made);
      toast(m.invite_copied());
    } catch (error) {
      // The browser may refuse the clipboard: the link then shows, to be taken by hand.
      if (!(error instanceof DOMException)) toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className={main ? 'btn sm pri' : 'btn sm'}
        type="button"
        disabled={busy}
        onClick={() => void copy()}
      >
        <Icon name="i-copy" />
        {m.invite_copy()}
      </button>
      {link ? (
        <input
          className="finp inv-link"
          readOnly
          value={link}
          aria-label={m.invite_link()}
          onFocus={(e) => e.target.select()}
        />
      ) : null}
    </>
  );
}
