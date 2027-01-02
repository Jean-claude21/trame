import { useCallback, useEffect, useState } from 'react';
import { call } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { ShareRows } from './ShareRows.tsx';
import type { ShareRow } from './shares.ts';
import * as m from '@/paraglide/messages.js';

/** Everything the space shows to people outside it, in one place, to stop any of it. */
export function SharesSection() {
  const { space } = useConsole();
  const [rows, setRows] = useState<ShareRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const list = useCallback(async () => {
    try {
      setRows((await call<{ shares: ShareRow[] }>('GET', `/v1/spaces/${space.id}/shares`)).shares);
      setError(null);
    } catch (e) {
      setError(failure(e));
    }
  }, [space.id]);
  useEffect(() => void list(), [list]);
  return (
    <>
      <div className="sec-h">
        <h3>{m.shares_title()}</h3>
        {rows?.length ? <span className="n">{rows.length}</span> : null}
      </div>
      <section className={rows?.length ? 'blk' : 'blk pad'} aria-busy={!rows && !error}>
        {error ? (
          <p className="err">{error}</p>
        ) : rows?.length ? (
          <ShareRows rows={rows} named onChanged={list} />
        ) : (
          <p className="muted">{rows ? m.shares_none() : m.share_reading()}</p>
        )}
      </section>
    </>
  );
}
