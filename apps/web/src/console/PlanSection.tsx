import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { call } from './api.ts';
import { AiToday } from './AiToday.tsx';
import { minutesText } from './Calling.tsx';
import { failure, useConsole } from './context.tsx';
import { euros } from './credit.ts';
import { ServicesUsed } from './ServicesUsed.tsx';
import { COUNTRIES, usePlan, type MyPlan, type OfferId } from './plan.ts';
import { useTalk } from './talk.ts';

/** How long the return from the store waits for its word, by steps of three seconds. */
const WAITS = 10;
const JUST_NOW = 10 * 60_000;

const day = (iso: string) =>
  new Date(iso).toLocaleDateString(getLocale(), { day: 'numeric', month: 'long', year: 'numeric' });
export const price = (amount: number | string, currency: string) => {
  const n = Number(amount);
  // The store may write an amount or a currency its own way: shown as it came, then.
  try {
    return n.toLocaleString(getLocale(), {
      style: 'currency',
      currency,
      minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    });
  } catch {
    return `${amount} ${currency}`;
  }
};
export const OFFER_NAME: Record<OfferId, () => string> = {
  plus_month: m.plan_offer_month,
  plus_year: m.plan_offer_year,
  minutes: m.plan_offer_minutes,
  services: m.plan_offer_services,
};

/** « With Plus », where the switch of something only Plus gives would be. */
export function WithPlus() {
  const { space } = useConsole();
  return (
    <Link
      className="btn sm"
      to="/s/$space/settings"
      params={{ space: space.id }}
      search={{ tab: 'plan' }}
    >
      {m.plan_with_plus()}
    </Link>
  );
}

/** Settings › Plan: what the person has, what Plus adds, and paying for a period (spec 064). */
export function PlanSection({ paid }: Readonly<{ paid?: string }>) {
  const { mine, reload } = usePlan();
  const talk = useTalk();
  const [buying, setBuying] = useState<OfferId | null>(null);
  const [yearly, setYearly] = useState(false);
  const [waiting, setWaiting] = useState(Boolean(paid));

  // Back from the store: its word may come a few seconds after the person.
  useEffect(() => {
    if (!paid) return;
    let left = WAITS;
    let timer: ReturnType<typeof setTimeout>;
    const look = async () => {
      const plan = await reload();
      const last = plan?.purchases[0];
      const here = last?.offer === paid && Date.now() - new Date(last.paidAt).getTime() < JUST_NOW;
      if (here || !--left) setWaiting(false);
      else timer = setTimeout(() => void look(), 3000);
    };
    void look();
    return () => clearTimeout(timer);
  }, [paid, reload]);

  if (!mine) return <p className="muted">{m.screen_loading()}</p>;
  if (!mine.on)
    return (
      <>
        <p className="muted">{m.plan_off()}</p>
        <AiToday />
        <ServicesUsed credit={mine.services} />
      </>
    );
  const offer = (id: OfferId) => mine.offers.find((o) => o.id === id);
  const month = offer('plus_month');
  const year = offer('plus_year');
  const minutes = offer('minutes');
  const services = offer('services');
  const chosen = yearly && year ? year : month;
  const plus = mine.plan === 'plus';
  const arrived = paid && !waiting && mine.purchases[0]?.offer === paid;

  return (
    <div className="plan">
      {paid ? (
        <p className="plan-back" role="status">
          <Icon name={arrived ? 'i-check' : 'i-hist'} />
          {waiting ? m.plan_waiting() : arrived ? m.plan_arrived() : m.plan_late()}
        </p>
      ) : null}
      <section className="plan-now">
        <div>
          <h3>{plus ? m.plan_plus() : m.plan_free()}</h3>
          <p>
            {plus
              ? mine.until
                ? m.plan_until({ day: day(mine.until) })
                : m.plan_offered()
              : mine.until
                ? m.plan_ended({ day: day(mine.until) })
                : m.plan_free_line()}
          </p>
        </div>
        <p className="plan-calls">
          <Icon name="i-call" />
          {minutesText(talk.calls)}
        </p>
      </section>

      <AiToday />
      <ServicesUsed credit={mine.services} />
      <table className="plan-t">
        <thead>
          <tr>
            <td />
            <th scope="col">{m.plan_free()}</th>
            <th scope="col">{m.plan_plus()}</th>
          </tr>
        </thead>
        <tbody>
          {[
            [m.plan_row_assistant(), true, true],
            [m.plan_row_apps(), '3', m.plan_no_limit()],
            [m.plan_row_calls(), m.plan_minutes({ n: 10 }), m.plan_minutes({ n: 60 })],
            [m.plan_row_services(), euros(200_000), euros(1_000_000)],
            [m.plan_row_spaces(), '1', '3'],
            [m.plan_row_people(), m.plan_join_only(), '5'],
            [m.plan_row_tidy(), false, true],
            [m.plan_row_copy(), false, true],
          ].map(([label, free, more]) => (
            <tr key={String(label)}>
              <th scope="row">{label}</th>
              {[free, more].map((v, i) => (
                <td key={i}>
                  {typeof v === 'boolean' ? (
                    <span className={v ? 'plan-yes' : 'muted'}>
                      {v ? <Icon name="i-check" /> : '–'}
                      <span className="sr">{v ? m.tool_right_yes() : m.tool_right_no()}</span>
                    </span>
                  ) : (
                    v
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {chosen && (!plus || mine.until) ? (
        <section className="plan-buy">
          {year ? (
            <div className="seg" role="group" aria-label={m.plan_period()}>
              <button
                className={yearly ? '' : 'on'}
                type="button"
                aria-pressed={!yearly}
                onClick={() => setYearly(false)}
              >
                {m.plan_month()}
              </button>
              <button
                className={yearly ? 'on' : ''}
                type="button"
                aria-pressed={yearly}
                onClick={() => setYearly(true)}
              >
                {m.plan_year()}
              </button>
            </div>
          ) : null}
          <p className="plan-price">
            <b>{price(chosen.price, mine.currency)}</b>{' '}
            {chosen.id === 'plus_year' ? m.plan_a_year() : m.plan_a_month()}
          </p>
          <button className="btn pri" type="button" onClick={() => setBuying(chosen.id)}>
            {plus ? m.plan_extend() : m.plan_take()}
          </button>
          <small>{m.plan_fine()}</small>
        </section>
      ) : null}
      {minutes ? (
        <section className="plan-more">
          <div>
            <b>{m.plan_more()}</b>
            <small>{m.plan_more_line({ price: price(minutes.price, mine.currency) })}</small>
          </div>
          <button className="btn sm" type="button" onClick={() => setBuying('minutes')}>
            {m.plan_add()}
          </button>
        </section>
      ) : null}

      {services ? (
        <section className="plan-more">
          <div>
            <b>{m.plan_services_more()}</b>
            <small>
              {m.plan_services_more_line({ price: price(services.price, mine.currency) })}
            </small>
          </div>
          <button className="btn sm" type="button" onClick={() => setBuying('services')}>
            {m.plan_add()}
          </button>
        </section>
      ) : null}

      {mine.purchases.length ? (
        <section>
          <h3>{m.plan_purchases()}</h3>
          <ul className="plan-l">
            {mine.purchases.map((p) => (
              <li key={p.id}>
                <span>{OFFER_NAME[p.offer]()}</span>
                <span className="muted">{day(p.paidAt)}</span>
                <span>{price(p.amount, p.currency)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {buying ? <Buy offer={buying} mine={mine} onClose={() => setBuying(null)} /> : null}
    </div>
  );
}

/** What the store needs to open its page of payment. Nothing of it is kept here. */
function Buy({
  offer,
  mine,
  onClose,
}: Readonly<{ offer: OfferId; mine: MyPlan; onClose: () => void }>) {
  const { viewer, space } = useConsole();
  const [first = '', ...rest] = (viewer.name ?? '').split(' ');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const countries = useMemo(() => {
    const names = new Intl.DisplayNames([getLocale()], { type: 'region' });
    return COUNTRIES.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) =>
      a.name.localeCompare(b.name, getLocale()),
    );
  }, []);
  const guess = navigator.languages.map((l) => l.split('-')[1]).find((c) => COUNTRIES.includes(c!));
  const cost = mine.offers.find((o) => o.id === offer)!.price;

  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    addEventListener('keydown', close);
    return () => removeEventListener('keydown', close);
  }, [onClose]);

  async function go(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { url } = await call<{ url: string }>('POST', '/v1/me/plan/checkout', {
        ...Object.fromEntries(new FormData(event.currentTarget)),
        offer,
        space: space.id,
      });
      location.assign(url);
    } catch (e) {
      setError(failure(e));
      setBusy(false);
    }
  }
  return (
    <>
      <div className="scrim on" onClick={onClose} />
      <form
        className="modal on form"
        role="dialog"
        aria-modal="true"
        aria-labelledby="buy-title"
        onSubmit={go}
      >
        <h3 id="buy-title">
          {OFFER_NAME[offer]()}, {price(cost, mine.currency)}
        </h3>
        <p className="muted">{m.plan_buy_lead()}</p>
        <div className="plan-two">
          <label className="field">
            <span>{m.plan_first()}</span>
            <input
              className="finp"
              name="firstName"
              defaultValue={first}
              autoComplete="given-name"
              maxLength={60}
              required
              autoFocus
            />
          </label>
          <label className="field">
            <span>{m.plan_last()}</span>
            <input
              className="finp"
              name="lastName"
              defaultValue={rest.join(' ')}
              autoComplete="family-name"
              maxLength={60}
              required
            />
          </label>
        </div>
        <label className="field">
          <span>{m.plan_country()}</span>
          <select
            className="finp"
            name="country"
            defaultValue={guess ?? ''}
            autoComplete="country"
            required
          >
            <option value="" disabled />
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{m.plan_phone()}</span>
          <input
            className="finp"
            name="phone"
            type="tel"
            autoComplete="tel-national"
            minLength={6}
            maxLength={20}
            required
          />
          <small className="muted">{m.plan_phone_hint()}</small>
        </label>
        {error ? (
          <p className="err" role="alert">
            {error}
          </p>
        ) : null}
        <div className="acts">
          <button className="btn pri" type="submit" disabled={busy} aria-busy={busy}>
            {m.plan_pay()}
          </button>
          <button className="btn ghost" type="button" onClick={onClose}>
            {m.cancel()}
          </button>
        </div>
      </form>
    </>
  );
}
