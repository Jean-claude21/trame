import { useCallback, useEffect, useState } from 'react';
import { BRANDS, Icon } from '@trame/design';
import * as m from '@/paraglide/messages.js';
import { ApiError, call } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { amount, OwnAiForm, type Maker, type OwnAi } from './OwnAiForm.tsx';

const GROUPS: { kind: Maker['kind']; name: () => string; about: () => string }[] = [
  { kind: 'maker', name: m.own_ai_makers, about: m.own_ai_makers_about },
  { kind: 'router', name: m.own_ai_routers, about: m.own_ai_routers_about },
  { kind: 'open', name: m.own_ai_open, about: m.own_ai_open_about },
];

/** Settings › My AI: who answers in Trame, its own AI or the person's with their key (spec 089). */
export function OwnAiSection() {
  const { toast } = useConsole();
  const [about, setAbout] = useState<OwnAi | null>();
  const [open, setOpen] = useState<string | null>(null);
  const read = useCallback(
    () => call<OwnAi>('GET', '/v1/me/ai').then(setAbout, () => setAbout(null)),
    [],
  );
  useEffect(() => void read(), [read]);

  if (about === undefined) return <p className="muted">{m.screen_loading()}</p>;
  if (!about?.makers.length) return <p className="muted">{m.own_ai_off()}</p>;
  const { mine } = about;

  async function back() {
    try {
      await call('DELETE', '/v1/me/ai');
      setOpen(null);
      await read();
      toast(m.own_ai_gone());
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  const row = (maker: Maker) => {
    const used = mine?.maker === maker.id ? mine : null;
    const name = used?.service?.name || maker.name || m.own_ai_other();
    return (
      <div key={maker.id} className="srv-row">
        <div className="crow">
          <span className="lg">
            <Icon name={BRANDS[maker.id]?.icon ?? 'i-bot'} />
          </span>
          <div className="body">
            <div className="ttl">
              <b>{name}</b>
              {used && !used.broken ? <On /> : null}
            </div>
            <p>
              {used
                ? m.own_ai_spent({
                    model: used.name,
                    ends: used.ends,
                    spent: amount(used.spent, maker.money),
                    limit: amount(used.limit, maker.money),
                  })
                : maker.kind === 'open'
                  ? m.own_ai_other_about()
                  : maker.money === 'XOF'
                    ? m.own_ai_about_xof({ name: maker.name })
                    : m.own_ai_about({ name: maker.name })}
            </p>
            {used?.broken ? (
              <p className="err" role="alert">
                {failure(new ApiError(used.broken, 409))}
              </p>
            ) : null}
            {open === maker.id ? (
              <OwnAiForm
                maker={maker}
                used={used}
                onDone={(now) => {
                  setAbout(now);
                  setOpen(null);
                  toast(
                    m.own_ai_saved({
                      name: now.mine?.service?.name || maker.name,
                    }),
                  );
                }}
                onClose={() => setOpen(null)}
              />
            ) : null}
          </div>
          {open === maker.id ? null : (
            <div className="crow-acts">
              <button className="btn sm" type="button" onClick={() => setOpen(maker.id)}>
                {used ? m.own_ai_set() : maker.kind === 'open' ? m.add() : m.own_ai_use()}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };
  return (
    <div className="srv own-ai">
      <p className="muted">{m.own_ai_lead()}</p>
      <div className="blk">
        {about.trame ? (
          <div className="srv-row">
            <div className="crow">
              <span className="lg">
                <Icon name="m-trame" />
              </span>
              <div className="body">
                <div className="ttl">
                  <b>{m.own_ai_trame()}</b>
                  {mine ? null : <On />}
                </div>
                <p>{m.own_ai_trame_about()}</p>
              </div>
              {mine ? (
                <div className="crow-acts">
                  <button className="btn sm" type="button" onClick={() => void back()}>
                    {m.own_ai_back()}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
      {GROUPS.map(({ kind, name, about: what }) => {
        const makers = about.makers.filter((x) => x.kind === kind);
        return makers.length ? (
          <section key={kind}>
            <div className="sec-h">
              <h3>{name()}</h3>
            </div>
            <p className="muted own-ai-what">{what()}</p>
            <div className="blk">{makers.map(row)}</div>
          </section>
        ) : null;
      })}
      <p className="muted fnote">{m.own_ai_calls()}</p>
    </div>
  );
}

const On = () => (
  <span className="state ok">
    <i />
    {m.own_ai_on()}
  </span>
);
