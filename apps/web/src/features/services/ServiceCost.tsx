import { useEffect, useState } from 'react';
import { limitFor, runsAMonth } from '@trame/contracts';
import type { Routine, RoutineInput, RoutineWhat } from '@/shared/data/routineShapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { costOf, euros, isHouse, limitHolds, typedNumber } from '@/shared/words/credit.ts';
import { usePlan } from '@/shared/data/plan.ts';
import { useTools } from '@/shared/data/tools.ts';
import * as m from '@/paraglide/messages.js';

type ServiceWhat = Extract<RoutineWhat, { kind: 'bring' | 'act' }>;
/** The price of one run; 0 for a service of the person's own, which Trame counts nothing for. */
function useCost(what: ServiceWhat | null): number {
  const list = useTools();
  const tool = list?.tools.find((t) => t.id === what?.tool);
  return tool && isHouse(tool) ? costOf(tool.actions.find((a) => a.name === what?.action)) : 0;
}

/** Before it is set (spec 093): what it should cost in a month, what is left, and its limit. */
export function CostAhead({
  what,
  when,
  limit,
  onLimit,
}: Readonly<{
  what: ServiceWhat;
  when: RoutineInput['when'];
  /** As typed; null: the one offered. */
  limit: string | null;
  onLimit: (typed: string | null, euros: number) => void;
}>) {
  const one = useCost(what);
  const { mine } = usePlan();
  const month = one * runsAMonth(when);
  const offered = limitFor(month);
  const shown = limit ?? typedNumber(offered);
  const said = Number(shown.replace(',', '.'));
  useEffect(() => {
    if (one && limit === null) onLimit(null, offered);
  }, [one, limit, offered, onLimit]);
  if (!one) return null;
  const credit = mine?.services;
  const left =
    credit && credit.month !== null
      ? Math.max(0, credit.month - credit.used) + credit.bought
      : null;
  const short = left !== null && left < month;
  return (
    <section className="cost">
      <p>
        <b>{m.cost_month({ price: euros(month) })}</b>
        <small className="muted">
          {m.cost_detail({ count: runsAMonth(when), price: euros(one) })}
          {left === null ? '' : ` ${m.cost_left({ left: euros(left) })}`}
        </small>
      </p>
      <label className="field">
        <span>{m.cost_limit()}</span>
        <input
          className="finp"
          inputMode="decimal"
          required
          value={shown}
          aria-invalid={!limitHolds(said)}
          onChange={(e) => onLimit(e.target.value, Number(e.target.value.replace(',', '.')))}
        />
        <small className="muted">{m.cost_limit_hint()}</small>
      </label>
      {short ? <p className="err-line">{m.cost_short()}</p> : null}
    </section>
  );
}

/** On its line: what it cost this month, and its limit, which can be changed there. */
export function CostSoFar({
  routine,
  mine,
  onSave,
}: Readonly<{
  routine: Routine & { what: ServiceWhat };
  mine: boolean;
  onSave: (what: RoutineWhat) => Promise<unknown>;
}>) {
  const { revision } = useConsole();
  const one = useCost(routine.what);
  const { mine: plan, reload } = usePlan();
  useEffect(() => void reload(), [revision, routine.lastRunAt, reload]);
  const [typed, setTyped] = useState<string | null>(null);
  if (!one || !mine || !plan) return null;
  const used = plan.services.by
    .filter((b) => b.routine === routine.id)
    .reduce((n, b) => n + b.price, 0);
  const { monthly } = routine.what;
  const next = Number((typed ?? '').replace(',', '.'));
  return (
    <div className="cost-l">
      <small>
        {monthly
          ? m.cost_so_far_of({ used: euros(used), limit: euros(monthly * 1e6) })
          : m.cost_so_far({ used: euros(used) })}
      </small>
      {typed === null ? (
        <button
          className="btn sm ghost"
          type="button"
          onClick={() => setTyped(monthly ? typedNumber(monthly) : '')}
        >
          {monthly ? m.cost_change() : m.cost_set()}
        </button>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onSave({ ...routine.what, monthly: next }).then(() => setTyped(null));
          }}
        >
          <input
            className="finp"
            inputMode="decimal"
            autoFocus
            aria-label={m.cost_limit()}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          <button className="btn sm" type="submit" disabled={!limitHolds(next)}>
            {m.save()}
          </button>
          <button className="btn sm ghost" type="button" onClick={() => setTyped(null)}>
            {m.cancel()}
          </button>
        </form>
      )}
    </div>
  );
}
