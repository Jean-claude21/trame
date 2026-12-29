import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { euros } from './credit.ts';
import { actionTitle } from './house.ts';
import type { MyPlan } from './plan.ts';

/** Settings › Plan: what Trame's own services used this month, and by which routine (spec 093). */
export function ServicesUsed({ credit }: Readonly<{ credit: MyPlan['services'] }>) {
  const { month, used, bought, by } = credit;
  const now = new Date();
  const back = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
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
                  (b.routine
                    ? actionTitle({ preset: 'trame' }, { name: b.service, title: b.service })
                    : `${m.plan_services_direct()} · ${actionTitle({ preset: 'trame' }, { name: b.service, title: b.service })}`)}
              </span>
              <span className="muted">{m.plan_services_runs({ count: b.runs })}</span>
              <span>{euros(b.price)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <small>{m.plan_services_none()}</small>
      )}
      <small>{m.plan_services_line()}</small>
    </section>
  );
}
