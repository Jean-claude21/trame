import { AppError, withAccount, withSystem, type Database, type Scoped } from '@trame/platform';
import { planIn, plansOn } from './application.ts';
import { causeNow } from './cause.ts';
import { LIMITS, mayThink, paidFrom, ROUTINE_MICRO, settled } from './domain.ts';

/** The month in the calendar everyone shares: the credit comes back on its first day. */
const MONTH = `date_trunc('month', now() at time zone 'utc') at time zone 'utc'`;
/** A call that never said its end (the server stopped) gives back what it kept. */
const LOST = '15 minutes';

/** What services and the AI cost together, from the first day of the month. */
const COSTS = `select price, bought, routine_id, work_id from service_uses
    where account_id = $1 and created_at >= ${MONTH}
  union all select price, bought, routine_id, work_id from ai_uses
    where account_id = $1 and day >= (${MONTH})::date`;

const sumIn = async (c: Scoped, sql: string, args: unknown[]) =>
  Number((await c.query<{ n: string }>(sql, args)).rows[0]!.n);

/** What the month has already given: what was bought is not of it. */
const usedIn = (c: Scoped, accountId: string) =>
  sumIn(c, `select coalesce(sum(price - bought), 0) as n from (${COSTS}) u`, [accountId]);
const routineIn = (c: Scoped, accountId: string, routineId: string) =>
  sumIn(c, `select coalesce(sum(price), 0) as n from (${COSTS}) u where routine_id = $2`, [
    accountId,
    routineId,
  ]);
/** A work may go over the end of a month: all it cost is counted. */
const workIn = (c: Scoped, workId: string) =>
  sumIn(
    c,
    `select coalesce((select sum(price) from service_uses where work_id = $1), 0)
       + coalesce((select sum(price) from ai_uses where work_id = $1), 0) as n`,
    [workId],
  );

/** A routine's own words: its name, and what it may cost in a month; told by who knows routines. */
type About = { name: string | null; most: number | null };
let aboutRoutine: (c: Scoped, routineId: string) => Promise<About> = async () => ({
  name: null,
  most: null,
});
export const knowRoutinesBy = (of: typeof aboutRoutine) => void (aboutRoutine = of);

/** Euros counted for one dollar of AI. */
let perDollar = 1;
export const countDollarsAt = (rate: number) => void (perDollar = rate);
/** What an amount in dollars is counted in the credit. */
export const inCredit = (dollarsMicro: number) => Math.ceil(dollarsMicro * perDollar);

/** Says no before the AI thinks: the work, the routine or the month has no more. */
export async function checkCredit(db: Database, accountId: string): Promise<void> {
  const { routine, work, behind = false } = causeNow();
  await withSystem(db, async (c) => {
    if (work && (await workIn(c, work.id)) >= work.most) throw new AppError('work_limit', 402);
    if (routine) {
      const most = (await aboutRoutine(c, routine.id)).most ?? ROUTINE_MICRO;
      if ((await routineIn(c, accountId, routine.id)) >= most)
        throw new AppError('service_limit', 402);
    }
    if (!plansOn()) return;
    const extra = await sumIn(
      c,
      'select coalesce((select extra_micro from plans where account_id = $1), 0) as n',
      [accountId],
    );
    const month = LIMITS[await planIn(c, accountId)].creditMicro;
    if (!mayThink({ month, used: await usedIn(c, accountId), extra }, behind))
      throw new AppError('service_credit', 402);
  });
}

/** Counts what the AI really cost, in the transaction that adds it to the day. */
export async function chargeIn(c: Scoped, accountId: string, dollarsMicro: number): Promise<void> {
  const price = Math.ceil(dollarsMicro * perDollar);
  if (price <= 0) return;
  const { routine, work } = causeNow();
  const name = routine ? (await aboutRoutine(c, routine.id)).name : null;
  await c.query('insert into plans (account_id) values ($1) on conflict do nothing', [accountId]);
  // The line is held: two at once each count the other.
  const extra = await sumIn(
    c,
    'select extra_micro as n from plans where account_id = $1 for update',
    [accountId],
  );
  let bought = 0;
  if (plansOn()) {
    const left = LIMITS[await planIn(c, accountId)].creditMicro - (await usedIn(c, accountId));
    bought = Math.min(extra, price - Math.min(price, Math.max(0, left)));
  }
  await c.query(
    `insert into ai_uses (account_id, routine_id, routine_name, work_id, price, bought)
     values ($1, $2, $3, $4, $5, $6)
     on conflict (account_id, day, routine_id, work_id) do update set
       price = ai_uses.price + excluded.price, bought = ai_uses.bought + excluded.bought,
       routine_name = coalesce(excluded.routine_name, ai_uses.routine_name)`,
    [accountId, routine?.id ?? null, name, work?.id ?? null, price, bought],
  );
  if (bought)
    await c.query('update plans set extra_micro = extra_micro - $2 where account_id = $1', [
      accountId,
      bought,
    ]);
}

const giveBack = (c: Scoped, accountId: string, micro: number) =>
  micro > 0
    ? c.query('update plans set extra_micro = extra_micro + $2 where account_id = $1', [
        accountId,
        micro,
      ])
    : null;

/**
 * Counts what calls to Trame's own services cost (the port `Meter` of the tools). `margin` turns what a
 * call cost Trame into its price, when that price is not known before.
 */
export function serviceMeter(db: Database, { margin = 1 }: { margin?: number } = {}) {
  return {
    async hold(ask: {
      call: string;
      accountId: string;
      service: string;
      routineId?: string | undefined;
      routineName?: string | undefined;
      monthly?: number | undefined;
      price: number;
      known: boolean;
    }): Promise<void> {
      const { accountId, routineId = null } = ask;
      const { work } = causeNow();
      const price = ask.known ? ask.price : Math.ceil(ask.price * margin);
      await withSystem(db, async (c) => {
        await c.query('insert into plans (account_id) values ($1) on conflict do nothing', [
          accountId,
        ]);
        // The line is held: two calls at once each count the other.
        const extra = Number(
          (
            await c.query<{ n: string }>(
              'select extra_micro as n from plans where account_id = $1 for update',
              [accountId],
            )
          ).rows[0]!.n,
        );
        const lost = await c.query<{ bought: string }>(
          `with old as (select call, bought from service_uses
             where account_id = $1 and state = 'held' and created_at < now() - interval '${LOST}')
           update service_uses u set state = 'failed', price = 0, bought = 0
           from old where u.call = old.call returning old.bought`,
          [accountId],
        );
        const back = lost.rows.reduce((n, r) => n + Number(r.bought), 0);
        const about = routineId ? await aboutRoutine(c, routineId) : null;
        const routineName = ask.routineName ?? about?.name ?? null;
        const most = ask.monthly ?? about?.most ?? ROUTINE_MICRO;
        if (work && (await workIn(c, work.id)) + price > work.most)
          throw new AppError('work_limit', 402);
        if (routineId && (await routineIn(c, accountId, routineId)) + price > most)
          throw new AppError('service_limit', 402);
        const month = LIMITS[await planIn(c, accountId)].creditMicro;
        const from = plansOn()
          ? paidFrom(price, month - (await usedIn(c, accountId)), extra + back)
          : { bought: 0 };
        if (!from) throw new AppError('service_credit', 402);
        await giveBack(c, accountId, back);
        await c.query(
          `insert into service_uses (call, account_id, routine_id, service, price, bought, known,
             routine_name, work_id)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [ask.call, accountId, routineId, ask.service, price, from.bought, ask.known, routineName, work?.id ?? null], // prettier-ignore
        );
        if (from.bought)
          await c.query('update plans set extra_micro = extra_micro - $2 where account_id = $1', [
            accountId,
            from.bought,
          ]);
      });
    },

    async settle(call: string, { worked, cost }: { worked: boolean; cost: number }): Promise<void> {
      await withSystem(db, async (c) => {
        const held = (
          await c.query<{ account: string; price: string; bought: string; known: boolean }>(
            `select account_id as account, price, bought, known from service_uses
             where call = $1 and state = 'held' for update`,
            [call],
          )
        ).rows[0];
        if (!held) return;
        const kept = { price: Number(held.price), bought: Number(held.bought) };
        const real = Math.max(0, Math.round(cost));
        const end = settled(kept, !worked ? 0 : held.known ? kept.price : Math.ceil(real * margin));
        await c.query(
          'update service_uses set state = $2, price = $3, bought = $4, cost = $5 where call = $1',
          [call, worked ? 'done' : 'failed', end.price, end.bought, real],
        );
        await giveBack(c, held.account, kept.bought - end.bought);
      });
    },
  };
}

export interface ServicesUsed {
  /** Null: this installation counts nothing against anyone. */
  month: number | null;
  used: number;
  bought: number;
  /** By routine, then what was asked directly (no routine), the dearest first. `ai`: Trame's AI. */
  by: {
    routine: string | null;
    /** The routine's words, the last time it worked. */
    name: string | null;
    service: string;
    runs: number;
    price: number;
  }[];
}
/** What the person used this month, in millionths of a euro. */
export async function servicesUsed(db: Database, accountId: string): Promise<ServicesUsed> {
  return withAccount(db, accountId, async (c) => {
    const month = plansOn() ? LIMITS[await planIn(c, accountId)].creditMicro : null;
    const used = await usedIn(c, accountId);
    const bought = await c.query<{ n: string }>(
      'select extra_micro as n from plans where account_id = $1',
      [accountId],
    );
    const by = await c.query<{
      routine: string | null;
      name: string | null;
      service: string;
      runs: number;
      price: string;
    }>(
      `select * from (
         select routine_id as routine, service, count(*)::int as runs, sum(price) as price,
           (array_agg(routine_name order by created_at desc))[1] as name
         from service_uses where account_id = $1 and created_at >= ${MONTH} and state <> 'failed'
         group by routine_id, service
         union all
         select routine_id, 'ai', count(distinct day)::int, sum(price),
           (array_agg(routine_name order by day desc))[1]
         from ai_uses where account_id = $1 and day >= (${MONTH})::date group by routine_id
       ) u order by price desc, runs desc limit 100`,
      [accountId],
    );
    return {
      month,
      used,
      bought: Number(bought.rows[0]?.n ?? 0),
      by: by.rows.map((r) => ({ ...r, price: Number(r.price) })),
    };
  });
}
