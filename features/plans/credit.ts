import { AppError, withAccount, withSystem, type Database, type Scoped } from '@trame/platform';
import { planIn, plansOn } from './application.ts';
import { LIMITS, paidFrom, settled } from './domain.ts';

/** The month in the calendar everyone shares: the credit comes back on its first day. */
const MONTH = `date_trunc('month', now() at time zone 'utc') at time zone 'utc'`;
/** A call that never said its end (the server stopped) gives back what it kept. */
const LOST = '15 minutes';

/** What the month has already given: what was bought is not of it. */
const usedIn = async (c: Scoped, accountId: string) =>
  Number(
    (
      await c.query<{ n: string }>(
        `select coalesce(sum(price - bought), 0) as n from service_uses
         where account_id = $1 and created_at >= ${MONTH}`,
        [accountId],
      )
    ).rows[0]!.n,
  );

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
      const { accountId, routineId = null, routineName = null, monthly } = ask;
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
        if (monthly !== undefined && routineId) {
          const spent = await c.query<{ n: string }>(
            `select coalesce(sum(price), 0) as n from service_uses
             where account_id = $1 and routine_id = $2 and created_at >= ${MONTH}`,
            [accountId, routineId],
          );
          if (Number(spent.rows[0]!.n) + price > monthly) throw new AppError('service_limit', 402);
        }
        const month = LIMITS[await planIn(c, accountId)].servicesMicro;
        const from = plansOn()
          ? paidFrom(price, month - (await usedIn(c, accountId)), extra + back)
          : { bought: 0 };
        if (!from) throw new AppError('service_credit', 402);
        await giveBack(c, accountId, back);
        await c.query(
          `insert into service_uses (call, account_id, routine_id, service, price, bought, known,
             routine_name)
           values ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [ask.call, accountId, routineId, ask.service, price, from.bought, ask.known, routineName],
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
  /** By routine, then what was asked directly (no routine), the dearest first. */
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
    const month = plansOn() ? LIMITS[await planIn(c, accountId)].servicesMicro : null;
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
      `select routine_id as routine, service, count(*)::int as runs, sum(price) as price,
         (array_agg(routine_name order by created_at desc))[1] as name
       from service_uses where account_id = $1 and created_at >= ${MONTH} and state <> 'failed'
       group by routine_id, service order by sum(price) desc, count(*) desc limit 100`,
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
