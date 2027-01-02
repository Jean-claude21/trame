import { useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { call } from '@/shared/data/api.ts';
import { failure } from '@/shared/data/context.tsx';
import * as m from '@/paraglide/messages.js';
import type { Need } from './data.ts';

/** What people asked for and nothing could do (spec 102): how many, never who. */
export function NeedsTab({ needs }: Readonly<{ needs: Need[] }>) {
  const router = useRouter();
  const [busy, setBusy] = useState('');
  const [said, setSaid] = useState('');
  async function met(need: string) {
    setBusy(need);
    try {
      const { told } = await call<{ told: number }>('POST', '/v1/admin/needs/met', { need });
      setSaid(m.adm_need_told({ count: told }));
      await router.invalidate();
    } catch (error) {
      setSaid(failure(error));
    }
    setBusy('');
  }
  return (
    <>
      <p className="muted adm-lead">{m.adm_needs_lead()}</p>
      <p className="muted adm-lead" role="status">
        {said}
      </p>
      {needs.length ? (
        <section className="blk">
          {needs.map(({ need, people }) => (
            <div className="it" key={need}>
              <span className="body">
                <b>{need}</b>
                <small>{m.adm_need_people({ count: people })}</small>
              </span>
              <button
                className="btn sm"
                type="button"
                disabled={Boolean(busy)}
                aria-busy={busy === need}
                onClick={() => void met(need)}
              >
                {m.adm_need_met()}
              </button>
            </div>
          ))}
        </section>
      ) : (
        <p className="muted">{m.adm_needs_none()}</p>
      )}
    </>
  );
}
