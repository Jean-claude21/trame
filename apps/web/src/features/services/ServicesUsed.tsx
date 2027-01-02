import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { euros } from '@/shared/words/credit.ts';
import { actionTitle } from './house.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { usePlan, type MyPlan } from '@/shared/data/plan.ts';

/** From here the month's end is said before it comes. */
const NEAR = 0.8;

/** On the home page, when little of the month is left: what stops first is said (spec 105). */
export function CreditNearEnd() {
  const { mine } = usePlan();
  const { space } = useConsole();
  const credit = mine?.services;
  if (!credit || credit.month === null || credit.bought || credit.used < credit.month * NEAR)
    return null;
  return (
    <p className="ai-near credit-near" role="status">
      <Icon name="i-alert" />
      <span>
        {credit.used >= credit.month
          ? m.credit_over()
          : m.credit_near({ left: euros(credit.month - credit.used) })}
      </span>
      <Link to="/s/$space/settings" params={{ space: space.id }} search={{ tab: 'plan' }}>
        {m.credit_see()}
      </Link>
    </p>
  );
}

/** Settings › Plan: what Trame's AI and services used this month, and for what (spec 105). */
export function ServicesUsed({ credit }: Readonly<{ credit: MyPlan['services'] }>) {
  const { month, used, bought, by } = credit;
  const now = new Date();
  const back = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const near = month !== null && !bought && used >= month * NEAR;
  return (
    <section className="ai-day svc-use">
      <p>
        <b>{m.plan_services()}</b>
        <span>
          {month === null
            ? m.plan_services_free_use({ used: euros(used) })
            : m.plan_services_used({ used: euros(used), month: euros(month) })}
        </span>
      </p>
      {month === null ? null : (
        <progress max={month} value={Math.min(used, month)} aria-label={m.plan_services()} />
      )}
      {month === null ? null : (
        <small>
          {bought ? `${m.plan_services_bought({ bought: euros(bought) })} ` : ''}
          {m.plan_services_back({
            month: back.toLocaleDateString(getLocale(), { month: 'long', timeZone: 'UTC' }),
          })}
        </small>
      )}
      {by.length ? (
        <ul className="plan-l">
          {by.map((b) => (
            <li key={`${b.routine} ${b.service}`}>
              <span>
                {b.name ??
                  (b.service === 'ai'
                    ? b.routine
                      ? m.credit_routine_gone()
                      : m.credit_chat()
                    : b.routine
                      ? actionTitle({ preset: 'trame' }, { name: b.service, title: b.service })
                      : `${m.plan_services_direct()} · ${actionTitle({ preset: 'trame' }, { name: b.service, title: b.service })}`)}
              </span>
              <span className="muted">
                {b.service === 'ai' ? m.credit_by_ai() : m.plan_services_runs({ count: b.runs })}
              </span>
              <span>{euros(b.price)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <small>{m.plan_services_none()}</small>
      )}
      {near ? (
        <small role="status">
          {used >= month ? m.credit_over() : m.credit_near({ left: euros(month - used) })}
        </small>
      ) : null}
      <small>{m.plan_services_line()}</small>
    </section>
  );
}
