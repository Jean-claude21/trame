import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BRANDS, Icon } from '@trame/design';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { ApiError, call } from './api.ts';
import { failure, useConsole } from './context.tsx';

interface Maker {
  id: string;
  name: string;
  keys: string;
  models: { id: string; name: string; input: number; output: number }[];
}
interface OwnAi {
  trame: boolean;
  makers: Maker[];
  mine: {
    maker: string;
    model: string;
    ends: string;
    limit: number;
    spent: number;
    broken: string | null;
  } | null;
}
const FIRST_LIMIT = 2;

const dollars = (n: number): string =>
  n > 0 && n < 0.01
    ? `< ${dollars(0.01)}`
    : n.toLocaleString(getLocale(), { style: 'currency', currency: 'USD' });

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
        {about.makers.map((maker) => {
          const used = mine?.maker === maker.id ? mine : null;
          const model = maker.models.find((x) => x.id === used?.model)?.name ?? used?.model;
          return (
            <div key={maker.id} className="srv-row">
              <div className="crow">
                <span className="lg">
                  <Icon name={BRANDS[maker.id]?.icon ?? 'i-bot'} />
                </span>
                <div className="body">
                  <div className="ttl">
                    <b>{maker.name}</b>
                    {used && !used.broken ? <On /> : null}
                  </div>
                  <p>
                    {used
                      ? m.own_ai_spent({
                          model: model ?? '',
                          ends: used.ends,
                          spent: dollars(used.spent),
                          limit: dollars(used.limit),
                        })
                      : m.own_ai_about({ name: maker.name })}
                  </p>
                  {used?.broken ? (
                    <p className="err" role="alert">
                      {failure(new ApiError(used.broken, 409))}
                    </p>
                  ) : null}
                  {open === maker.id ? (
                    <KeyForm
                      maker={maker}
                      used={used}
                      onDone={(now) => {
                        setAbout(now);
                        setOpen(null);
                        toast(m.own_ai_saved({ name: maker.name }));
                      }}
                      onClose={() => setOpen(null)}
                    />
                  ) : null}
                </div>
                {open === maker.id ? null : (
                  <div className="crow-acts">
                    <button className="btn sm" type="button" onClick={() => setOpen(maker.id)}>
                      {used ? m.own_ai_set() : m.own_ai_use()}
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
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

function KeyForm({
  maker,
  used,
  onDone,
  onClose,
}: Readonly<{
  maker: Maker;
  used: OwnAi['mine'];
  onDone: (now: OwnAi) => void;
  onClose: () => void;
}>) {
  const [key, setKey] = useState('');
  const [shown, setShown] = useState(false);
  const [model, setModel] = useState(
    maker.models.find((x) => x.id === used?.model)?.id ?? maker.models[0]!.id,
  );
  const [limit, setLimit] = useState(String(used?.limit ?? FIRST_LIMIT));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const price = maker.models.find((x) => x.id === model);
  const id = `own-ai-${maker.id}`;

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onDone(
        await call<OwnAi>('PUT', '/v1/me/ai', {
          maker: maker.id,
          model,
          limit: Number(limit),
          ...(key.trim() ? { key: key.trim() } : {}),
        }),
      );
    } catch (failed) {
      setError(failure(failed));
      setBusy(false);
    }
  }
  return (
    <form className="form own-ai-f" onSubmit={(e) => void save(e)}>
      <div className="field">
        <label htmlFor={`${id}-key`}>{m.own_ai_key({ name: maker.name })}</label>
        <div className="inp">
          <input
            id={`${id}-key`}
            type={shown ? 'text' : 'password'}
            autoComplete="off"
            spellCheck={false}
            required={!used}
            autoFocus
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
          <button
            type="button"
            className="iconbtn"
            aria-label={shown ? m.own_ai_key_hide() : m.own_ai_key_show()}
            aria-pressed={shown}
            onClick={() => setShown(!shown)}
          >
            <Icon name={shown ? 'i-eyeoff' : 'i-eye'} />
          </button>
        </div>
        <small className="muted">
          {used ? m.own_ai_key_kept({ ends: used.ends }) : m.own_ai_key_sealed()}{' '}
          <a href={maker.keys} target="_blank" rel="noreferrer">
            {m.own_ai_key_get()}
          </a>
        </small>
      </div>
      <label className="field">
        <span>{m.own_ai_model()}</span>
        <select className="finp" value={model} onChange={(e) => setModel(e.target.value)}>
          {maker.models.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        {price ? (
          <small className="muted">
            {m.own_ai_model_price({ input: dollars(price.input), output: dollars(price.output) })}
          </small>
        ) : null}
      </label>
      <label className="field">
        <span>{m.own_ai_limit()}</span>
        <input
          className="finp"
          type="number"
          inputMode="decimal"
          min="0.1"
          max="100"
          step="0.1"
          required
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
        />
        <small className="muted">{m.own_ai_limit_hint()}</small>
      </label>
      {error ? (
        <p className="err" role="alert">
          {error}
        </p>
      ) : null}
      <div className="own-ai-acts">
        <button className="btn pri" type="submit" disabled={busy}>
          {busy ? m.own_ai_checking() : m.own_ai_check()}
        </button>
        <button className="btn ghost" type="button" disabled={busy} onClick={onClose}>
          {m.cancel()}
        </button>
      </div>
    </form>
  );
}
