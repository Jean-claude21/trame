import { useEffect, useState } from 'react';
import { BRANDS, Icon } from '@trame/design';
import * as m from '@/paraglide/messages.js';
import { call } from '@/shared/data/api.ts';
import { said } from './Clashes.tsx';
import { failure, useConsole } from '@/shared/data/context.tsx';
import type { Same, Told } from './follows.ts';
import { formatMoney } from '@/shared/words/format.ts';

const sayAll = (told: Told, without?: string) =>
  told
    .filter((v) => v.value !== null && v.value !== '' && v.value !== without)
    .map((v) =>
      v.unit && typeof v.value === 'number'
        ? formatMoney({ amount: String(v.value), currency: v.unit })
        : said(v.value),
    )
    .join(' · ');

/** « The same one? »: what came, what is here, and one gesture; it is never asked again (spec 130). */
export function WaitingSame({ same, onSaid }: Readonly<{ same: Same; onSaid: () => void }>) {
  const { toast, refresh } = useConsole();
  const [busy, setBusy] = useState(false);
  const one = same.entries.length === 1;
  async function say(answer: string) {
    setBusy(true);
    try {
      await call('POST', `/v1/me/follows/${same.follow}/same`, { item: same.item, answer });
      toast(answer === 'new' ? m.same_said_new() : m.same_said());
      await refresh();
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
      onSaid();
    }
  }
  return (
    <div className="dc same">
      <span className="av">
        <Icon name={BRANDS[same.source]?.icon ?? 'i-plug'} />
      </span>
      <div className="body">
        <b>{m.same_title()}</b>
        <small>
          {same.tool} : {sayAll(same.there)}
        </small>
        {same.entries.map((e) => (
          <small key={e.id}>
            {m.same_here()} : {[e.title, sayAll(e.values, e.title)].filter(Boolean).join(' · ')}
          </small>
        ))}
      </div>
      <div className="acts">
        {same.entries.map((e) => (
          <button
            key={e.id}
            className={`btn sm${one ? ' pri' : ''}`}
            type="button"
            disabled={busy}
            onClick={() => void say(e.id)}
          >
            {one ? m.same_yes() : m.same_this({ title: e.title })}
          </button>
        ))}
        <button
          className="btn sm ghost"
          type="button"
          disabled={busy}
          onClick={() => void say('new')}
        >
          {m.same_none()}
        </button>
      </div>
    </div>
  );
}

/** All of them, beside what is followed. */
export function Sames({ onSaid }: Readonly<{ onSaid: () => void }>) {
  const [sames, setSames] = useState<Same[]>([]);
  useEffect(() => {
    call<{ sames: Same[] }>('GET', '/v1/me/follows/sames').then(
      (r) => setSames(r.sames),
      () => undefined,
    );
  }, []);
  if (!sames.length) return null;
  return (
    <section className="sames" aria-label={m.same_title()}>
      <p className="muted">{m.same_lead()}</p>
      {sames.map((s) => (
        <WaitingSame key={`${s.follow} ${s.item}`} same={s} onSaid={onSaid} />
      ))}
    </section>
  );
}
