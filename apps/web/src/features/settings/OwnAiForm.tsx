import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { Icon } from '@trame/design';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { call } from '@/shared/data/api.ts';
import { failure } from '@/shared/data/context.tsx';

export type Money = 'USD' | 'XOF';
export interface Maker {
  id: string;
  name: string;
  keys: string | null;
  /** A maker's own models, a router to many makers, or any service the person names. */
  kind: 'maker' | 'router' | 'open';
  money: Money;
  limits: { min: number; max: number; first: number };
}
export interface Model {
  id: string;
  name: string;
  by?: string;
  input: number;
  output: number;
  sees?: boolean;
}
interface Service {
  name: string;
  address: string;
  input: number;
  output: number;
}
export interface Mine {
  maker: string;
  model: string;
  name: string;
  service: Service | null;
  ends: string;
  limit: number;
  spent: number;
  broken: string | null;
}
export interface OwnAi {
  trame: boolean;
  makers: Maker[];
  mine: Mine | null;
}
/** From this many models, they are looked for rather than unrolled. */
const MANY = 8;

export function amount(n: number, money: Money): string {
  const least = money === 'USD' ? 0.01 : 1;
  if (n > 0 && n < least) return `< ${amount(least, money)}`;
  return n.toLocaleString(getLocale(), {
    style: 'currency',
    currency: money,
    ...(money === 'XOF' ? { maximumFractionDigits: 0 } : {}),
  });
}
const priceOf = (model: { input: number; output: number }, money: Money) =>
  m.own_ai_model_price({ input: amount(model.input, money), output: amount(model.output, money) });

/** The key, the model and the limit of one maker; it is tried for real before it is kept. */
export function OwnAiForm({
  maker,
  used,
  onDone,
  onClose,
}: Readonly<{
  maker: Maker;
  used: Mine | null;
  onDone: (now: OwnAi) => void;
  onClose: () => void;
}>) {
  const id = useId();
  const open = maker.kind === 'open';
  const [key, setKey] = useState('');
  const [shown, setShown] = useState(false);
  const [models, setModels] = useState<Model[] | null>(open ? [] : null);
  const [model, setModel] = useState(used?.model ?? '');
  const [service, setService] = useState({
    name: used?.service?.name ?? '',
    address: used?.service?.address ?? '',
    input: String(used?.service?.input ?? ''),
    output: String(used?.service?.output ?? ''),
  });
  const [limit, setLimit] = useState(String(used?.limit ?? maker.limits.first));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) return;
    let here = true;
    call<{ models: Model[] }>('GET', `/v1/me/ai/${maker.id}/models`).then(
      (found) => {
        if (!here) return;
        setModels(found.models);
        setModel((now) =>
          found.models.some((x) => x.id === now) ? now : (found.models[0]?.id ?? ''),
        );
      },
      (failed) => {
        if (here) setError(failure(failed));
      },
    );
    return () => {
      here = false;
    };
  }, [maker.id, open]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onDone(
        await call<OwnAi>('PUT', '/v1/me/ai', {
          maker: maker.id,
          model: model.trim(),
          limit: Number(limit),
          ...(key.trim() ? { key: key.trim() } : {}),
          ...(open
            ? {
                service: {
                  name: service.name.trim(),
                  address: service.address.trim(),
                  input: Number(service.input),
                  output: Number(service.output),
                },
              }
            : {}),
        }),
      );
    } catch (failed) {
      setError(failure(failed));
      setBusy(false);
    }
  }
  const chosen = models?.find((x) => x.id === model);
  const set = (part: Partial<typeof service>) => setService({ ...service, ...part });
  const each = (part: 'input' | 'output', label: string) => (
    <label className="field">
      <span>{label}</span>
      <input
        className="finp"
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        required
        value={service[part]}
        onChange={(e) => set({ [part]: e.target.value })}
      />
    </label>
  );
  return (
    <form className="form own-ai-f" onSubmit={(e) => void save(e)}>
      {open ? (
        <>
          <label className="field">
            <span>{m.own_ai_service_name()}</span>
            <input
              className="finp"
              required
              maxLength={60}
              autoFocus
              value={service.name}
              onChange={(e) => set({ name: e.target.value })}
            />
          </label>
          <label className="field">
            <span>{m.own_ai_service_address()}</span>
            <input
              className="finp"
              type="url"
              required
              maxLength={300}
              value={service.address}
              onChange={(e) => set({ address: e.target.value })}
            />
            <small className="muted">{m.own_ai_service_hint()}</small>
          </label>
        </>
      ) : null}
      <div className="field">
        <label htmlFor={`${id}-key`}>
          {maker.name ? m.own_ai_key({ name: maker.name }) : m.own_ai_key_any()}
        </label>
        <div className="inp">
          <input
            id={`${id}-key`}
            type={shown ? 'text' : 'password'}
            autoComplete="off"
            spellCheck={false}
            required={!used}
            autoFocus={!open}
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
          {maker.keys ? (
            <a href={maker.keys} target="_blank" rel="noreferrer">
              {m.own_ai_key_get()}
            </a>
          ) : null}
        </small>
      </div>
      {open ? (
        <>
          <label className="field">
            <span>{m.own_ai_service_model()}</span>
            <input
              className="finp"
              required
              maxLength={200}
              spellCheck={false}
              value={model}
              onChange={(e) => setModel(e.target.value)}
            />
          </label>
          <div className="own-ai-two">
            {each('input', m.own_ai_service_in())}
            {each('output', m.own_ai_service_out())}
          </div>
          <small className="muted">{m.own_ai_service_price()}</small>
        </>
      ) : models === null ? (
        error ? null : (
          <p className="muted">{m.own_ai_models_wait()}</p>
        )
      ) : models.length > MANY ? (
        <ModelPicker models={models} money={maker.money} value={model} onChange={setModel} />
      ) : (
        <label className="field">
          <span>{m.own_ai_model()}</span>
          <select className="finp" value={model} onChange={(e) => setModel(e.target.value)}>
            {models.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          {chosen ? <small className="muted">{priceOf(chosen, maker.money)}</small> : null}
        </label>
      )}
      {maker.kind === 'router' && chosen && !chosen.sees ? (
        <small className="muted">{m.own_ai_model_blind()}</small>
      ) : null}
      <label className="field">
        <span>{maker.money === 'XOF' ? m.own_ai_limit_xof() : m.own_ai_limit()}</span>
        <input
          className="finp"
          type="number"
          inputMode="decimal"
          min={maker.limits.min}
          max={maker.limits.max}
          step="any"
          required
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
        />
        <small className="muted">
          {maker.money === 'XOF' ? `${m.own_ai_rodi()} ` : ''}
          {m.own_ai_limit_hint()}
        </small>
      </label>
      {error ? (
        <p className="err" role="alert">
          {error}
        </p>
      ) : null}
      <div className="own-ai-acts">
        <button className="btn pri" type="submit" disabled={busy || !model}>
          {busy ? m.own_ai_checking() : m.own_ai_check()}
        </button>
        <button className="btn ghost" type="button" disabled={busy} onClick={onClose}>
          {m.cancel()}
        </button>
      </div>
    </form>
  );
}

/** One model among hundreds: looked for by its name or its maker, with its price beside it. */
function ModelPicker({
  models,
  money,
  value,
  onChange,
}: Readonly<{
  models: Model[];
  money: Money;
  value: string;
  onChange: (id: string) => void;
}>) {
  const id = useId();
  const [query, setQuery] = useState('');
  const groups = useMemo(() => {
    const wanted = query.toLowerCase().split(/\s+/).filter(Boolean);
    const found = new Map<string, Model[]>();
    for (const x of models) {
      const words = `${x.by ?? ''} ${x.name} ${x.id}`.toLowerCase();
      if (!wanted.every((w) => words.includes(w))) continue;
      const by = x.by ?? '';
      found.set(by, [...(found.get(by) ?? []), x]);
    }
    return [...found];
  }, [models, query]);
  const chosen = models.find((x) => x.id === value);
  const shown = groups.reduce((n, [, all]) => n + all.length, 0);

  return (
    <fieldset className="field own-ai-pick">
      <legend>{m.own_ai_model()}</legend>
      <p>
        <b>{chosen?.name ?? value}</b>{' '}
        {chosen ? <small className="muted">{priceOf(chosen, money)}</small> : null}
      </p>
      <label className="srv-find">
        <Icon name="i-search" />
        <input
          type="search"
          value={query}
          maxLength={80}
          placeholder={m.own_ai_models_find({ count: models.length })}
          aria-label={m.own_ai_models_find({ count: models.length })}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            // Enter looks, it does not send the form.
            if (e.key === 'Enter') e.preventDefault();
          }}
        />
      </label>
      <div className="own-ai-list">
        {groups.map(([by, all]) => (
          <div key={by} role="group" aria-labelledby={`${id}-${by}`}>
            <p className="own-ai-by" id={`${id}-${by}`}>
              {by}
            </p>
            {all.map((x) => (
              <label key={x.id} title={x.id}>
                <input
                  type="radio"
                  name={id}
                  checked={x.id === value}
                  onChange={() => onChange(x.id)}
                />
                <span>{x.name}</span>
                <small className="muted">
                  {amount(x.input, money)} / {amount(x.output, money)}
                </small>
              </label>
            ))}
          </div>
        ))}
        {shown ? null : <p className="muted own-ai-none">{m.own_ai_models_none()}</p>}
      </div>
      <small className="muted">{m.own_ai_models_note()}</small>
    </fieldset>
  );
}
