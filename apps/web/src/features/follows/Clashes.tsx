import { useState } from 'react';
import { errorText } from '@/account/errors.ts';
import * as m from '@/paraglide/messages.js';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { settleClash, type Clash, type ClashValue } from './follows.ts';
import { formatDate, formatTime } from '@/shared/words/format.ts';

const DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?/;
export function said(value: ClashValue): string {
  if (value === null || value === '' || (Array.isArray(value) && !value.length))
    return m.follows_empty();
  if (typeof value === 'boolean') return value ? m.value_yes() : m.value_no();
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'string' && DATE.test(value))
    return value
      .split('/')
      .map((d) =>
        d.length > 10 && !d.endsWith('T00:00')
          ? `${formatDate(d.slice(0, 10))} ${formatTime(d)}`
          : formatDate(d.slice(0, 10)),
      )
      .join(' – ');
  return String(value);
}

/** The details changed on both sides: both versions, and one gesture to keep one (spec 110). */
export function Clashes({
  clashes,
  titled,
  onSettled,
}: Readonly<{ clashes: Clash[]; titled: boolean; onSettled: () => void }>) {
  const { toast, refresh } = useConsole();
  const [busy, setBusy] = useState<string | null>(null);
  if (!clashes.length) return null;
  async function keep(c: Clash, side: 'here' | 'there') {
    setBusy(`${c.entry} ${c.detail}`);
    try {
      await settleClash(c, side);
      toast(m.follows_settled());
      await refresh();
    } catch (error) {
      toast(failure(error) || errorText('sync_settled'), { refused: true });
    } finally {
      setBusy(null);
      onSettled();
    }
  }
  return (
    <section className="clashes" aria-label={m.follows_settle()}>
      <h3>{m.follows_settle()}</h3>
      <p>{m.follows_settle_lead()}</p>
      <ul>
        {clashes.map((c) => (
          <li key={`${c.entry} ${c.detail}`}>
            <b>{titled ? `${c.title} · ${c.label}` : c.label}</b>
            <div className="clash">
              {(['here', 'there'] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void keep(c, side)}
                >
                  <small>
                    {side === 'here' ? m.follows_here() : m.follows_there({ tool: c.tool })}
                  </small>
                  <span>{said(c[side])}</span>
                  <em>{m.follows_keep()}</em>
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
