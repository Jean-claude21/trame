import { AppError, withAccount, withSystem, type Database, type Scoped } from '@trame/platform';
import type { Account, Mailer } from '@trame/accounts';
import {
  CheckoutInput,
  extended,
  LIMITS,
  OFFERS,
  overMonth,
  WARN_DAYS,
  type OfferId,
  type Plan,
} from './domain.ts';
import { paidMail, periodMail } from './mail.ts';
import type { Sale, Store } from './ports.ts';

// ---------------------------------------------------------------- the limits, asked by other features

let selling = false;
/** Turns the limits on: only an installation that sells Plus has any. */
export const sellPlans = (on: boolean) => void (selling = on);
export const plansOn = () => selling;

const HAS_PLUS = `(a.role = 'admin' or coalesce(p.paid_until > now(), false))`;

export async function planIn(c: Scoped, accountId: string): Promise<Plan> {
  const row = await c.query<{ plus: boolean }>(
    `select ${HAS_PLUS} as plus from accounts a left join plans p on p.account_id = a.id
     where a.id = $1`,
    [accountId],
  );
  return row.rows[0]?.plus ? 'plus' : 'free';
}
/** A space has the best plan of its owners. */
async function spacePlanIn(c: Scoped, spaceId: string): Promise<Plan> {
  const row = await c.query<{ plus: boolean | null }>(
    `select bool_or(${HAS_PLUS}) as plus from members m join accounts a on a.id = m.account_id
     left join plans p on p.account_id = a.id where m.space_id = $1 and m.role = 'owner'`,
    [spaceId],
  );
  return row.rows[0]?.plus ? 'plus' : 'free';
}

/** After apps were made in the caller's transaction: is there still room for them? */
export async function checkAppsIn(c: Scoped, spaceId: string) {
  if (!selling) return;
  const max = LIMITS[await spacePlanIn(c, spaceId)].apps;
  if (max === null) return;
  const n = await c.query('select 1 from apps where space_id = $1', [spaceId]);
  if (n.rowCount! > max) throw new AppError('plan_apps', 402, { max });
}
/** Before one more space. The account's row is held, so two at once count each other. */
export async function checkSpacesIn(c: Scoped, accountId: string) {
  if (!selling) return;
  await c.query('select 1 from accounts where id = $1 for update', [accountId]);
  const max = LIMITS[await planIn(c, accountId)].spaces;
  const n = await c.query(
    `select 1 from spaces s join members m on m.space_id = s.id and m.account_id = $1
     where s.created_by = $1`,
    [accountId],
  );
  if (n.rowCount! >= max) throw new AppError('plan_spaces', 402, { max });
}
/** Before one more invitation: people and invitations still open count together. */
export async function checkPeopleIn(c: Scoped, spaceId: string) {
  if (!selling) return;
  await c.query('select 1 from spaces where id = $1 for update', [spaceId]);
  const max = LIMITS[await spacePlanIn(c, spaceId)].people;
  const n = await c.query<{ n: string }>(
    `select (select count(*) from members where space_id = $1)
       + (select count(*) from invitations where space_id = $1 and accepted_at is null
            and declined_at is null and expires_at > now()) as n`,
    [spaceId],
  );
  if (Number(n.rows[0]!.n) >= max) throw new AppError('plan_people', 402, { max });
}
/** What only Plus gives. */
export async function needPlusIn(c: Scoped, accountId: string) {
  if (selling && (await planIn(c, accountId)) !== 'plus') throw new AppError('plan_plus', 402);
}

/** Seconds of calls the person may have this month, given what they used of it. */
export async function callSeconds(
  db: Database,
  accountId: string,
  used: number,
): Promise<number | null> {
  if (!selling) return null;
  const { plan, extraSeconds } = await planOf(db, accountId);
  // The month's own first; those bought come after, whatever was already used of them.
  return Math.max(LIMITS[plan].callSeconds, used) + extraSeconds;
}
/** A call that went over the month's minutes takes from those bought. */
export async function callSpent(db: Database, accountId: string, before: number, seconds: number) {
  if (!selling) return;
  await withSystem(db, async (c) => {
    const over = overMonth(LIMITS[await planIn(c, accountId)].callSeconds, before, seconds);
    if (over > 0)
      await c.query(
        'update plans set extra_seconds = greatest(0, extra_seconds - $2) where account_id = $1',
        [accountId, Math.round(over)],
      );
  });
}

// ---------------------------------------------------------------- the person's own plan

export interface MyPlan {
  plan: Plan;
  /** The end of the period paid, over or not; null when nothing was paid, or for an administrator. */
  until: Date | null;
  extraSeconds: number;
}
export async function planOf(db: Database, accountId: string): Promise<MyPlan> {
  return withAccount(db, accountId, async (c) => {
    const plan = await planIn(c, accountId);
    const row = (
      await c.query<{ until: Date | null; extraSeconds: number }>(
        'select paid_until as until, extra_seconds as "extraSeconds" from plans where account_id = $1',
        [accountId],
      )
    ).rows[0];
    return { plan, until: row?.until ?? null, extraSeconds: row?.extraSeconds ?? 0 };
  });
}

export interface Purchase {
  id: string;
  offer: OfferId;
  amount: string;
  currency: string;
  paidAt: Date;
}
export const purchasesOf = async (db: Database, accountId: string): Promise<Purchase[]> =>
  (
    await withAccount(db, accountId, (c) =>
      c.query<Purchase>(
        `select id, offer, amount, currency, paid_at as "paidAt" from plan_orders
         where account_id = $1 and paid_at is not null order by paid_at desc limit 24`,
        [accountId],
      ),
    )
  ).rows;

// ---------------------------------------------------------------- buying

export interface PlansDeps {
  /** Told of what the operator should see. */
  onOdd?: (message: string, details?: Record<string, unknown>) => void;
  db: Database;
  store: Store | null;
  mailer: Mailer;
  publicUrl: string;
}

/** Opens the store's page for one offer; nothing changes until the store says it is paid. */
export async function openCheckout(deps: PlansDeps, account: Account, input: unknown) {
  const { db, store, publicUrl } = deps;
  const parsed = CheckoutInput.safeParse(input);
  if (!parsed.success)
    throw new AppError('invalid_checkout', 400, {
      path: parsed.error.issues[0]?.path.map(String).join('.') ?? '',
    });
  const { space, ...person } = parsed.data;
  if (!store?.offers.includes(person.offer)) throw new AppError('store_unavailable', 409);
  const order = await withSystem(db, async (c) => {
    // One left open for a month will not be paid any more.
    await c.query(
      `delete from plan_orders where account_id = $1 and paid_at is null
         and created_at < now() - interval '30 days'`,
      [account.id],
    );
    return (
      await c.query<{ id: string }>(
        'insert into plan_orders (account_id, offer) values ($1, $2) returning id',
        [account.id, person.offer],
      )
    ).rows[0]!.id;
  });
  const back = `${publicUrl}/s/${space}/settings?tab=plan&paid=${person.offer}`;
  const opened = await store
    .checkout({ ...person, order, email: account.email, back })
    .catch((error: unknown) => {
      deps.onOdd?.('the store opened no payment', { error: String(error) });
      throw new AppError('store_unreachable', 502);
    });
  if (typeof opened !== 'string') throw new AppError('phone_refused', 400);
  return { url: opened };
}

/** Adds a period, minutes or services, paid or offered; answers the end of the period. */
export async function giveIn(
  c: Scoped,
  accountId: string,
  { months = 0, seconds = 0, micro = 0 }: { months?: number; seconds?: number; micro?: number },
  now = new Date(),
): Promise<Date | null> {
  await c.query('insert into plans (account_id) values ($1) on conflict do nothing', [accountId]);
  const { until } = (
    await c.query<{ until: Date | null }>(
      'select paid_until as until from plans where account_id = $1 for update',
      [accountId],
    )
  ).rows[0]!;
  const next = months ? extended(until, months, now) : until;
  await c.query(
    `update plans set paid_until = $2, extra_seconds = extra_seconds + $3,
       extra_micro = extra_micro + $4 where account_id = $1`,
    [accountId, next, seconds, micro],
  );
  return next;
}

/** Ends a period now (a refund, a mistake). Nothing the person made is touched. */
export const stopIn = async (c: Scoped, accountId: string, now = new Date()) =>
  void (await c.query(
    `update plans set paid_until = $2, ended_for = $2 where account_id = $1 and paid_until > $2`,
    [accountId, now],
  ));

/** What a sale led to: 'known' was already counted, 'nobody' has no account here. */
export type Settled = 'paid' | 'known' | 'nobody';

/** Counts a sale, once: for the order it answers, otherwise for the account with that address. */
export async function settle(
  deps: Pick<PlansDeps, 'db' | 'mailer' | 'publicUrl'>,
  sale: Sale,
  now = new Date(),
): Promise<Settled> {
  const { db, mailer, publicUrl } = deps;
  const done = await withSystem(db, async (c) => {
    // The same sale told twice at once: the second waits here, then finds it counted.
    await c.query('select pg_advisory_xact_lock(hashtext($1))', [`sale:${sale.id}`]);
    if ((await c.query('select 1 from plan_orders where sale = $1', [sale.id])).rowCount)
      return 'known' as const;
    const order = sale.order
      ? (
          await c.query<{ id: string; account_id: string | null }>(
            `select id, account_id from plan_orders
             where id::text = $1 and offer = $2 and paid_at is null for update`,
            [sale.order, sale.offer],
          )
        ).rows[0]
      : undefined;
    const accountId =
      order?.account_id ??
      (
        await c.query<{ id: string }>('select id from accounts where lower(email) = lower($1)', [
          sale.email,
        ])
      ).rows[0]?.id ??
      null;
    if (order)
      await c.query(
        `update plan_orders set sale = $2, amount = $3, currency = $4, paid_at = $5, account_id = $6
         where id = $1`,
        [order.id, sale.id, sale.amount, sale.currency, now, accountId],
      );
    else
      await c.query(
        `insert into plan_orders (account_id, offer, sale, amount, currency, paid_at)
         values ($1, $2, $3, $4, $5, $6)`,
        [accountId, sale.offer, sale.id, sale.amount, sale.currency, now],
      );
    if (!accountId) return 'nobody' as const;
    const next = await giveIn(c, accountId, OFFERS[sale.offer], now);
    const person = (
      await c.query<{ email: string; locale: 'fr' | 'en' }>(
        'select email, locale from accounts where id = $1',
        [accountId],
      )
    ).rows[0]!;
    return { ...person, until: next };
  });
  if (typeof done === 'string') return done;
  // It is paid and counted: a message that does not leave changes nothing of it.
  await mailer
    .send(
      paidMail({
        to: done.email,
        locale: done.locale,
        offer: sale.offer,
        until: done.until,
        publicUrl,
      }),
    )
    .catch(() => undefined);
  return 'paid';
}

/** The stand-in's payment: the order is paid as the store would say it. */
export async function payLocally(deps: PlansDeps, order: string) {
  const found = await withSystem(deps.db, (c) =>
    c.query<{ offer: OfferId; email: string }>(
      `select o.offer, a.email from plan_orders o join accounts a on a.id = o.account_id
       where o.id::text = $1`,
      [order],
    ),
  );
  const row = found.rows[0];
  if (!row) throw new AppError('not_found', 404);
  return settle(deps, {
    id: `local-${order}`,
    order,
    offer: row.offer,
    email: row.email,
    amount: String(OFFERS[row.offer].price),
    currency: 'EUR',
  });
}

// ---------------------------------------------------------------- the end of a period

/** Writes to who is near the end, and to whose period just ended; each once. */
export async function tellEnds(
  deps: Pick<PlansDeps, 'db' | 'mailer' | 'publicUrl'>,
  now = new Date(),
): Promise<number> {
  const { db, mailer, publicUrl } = deps;
  let told = 0;
  for (const [column, from, to] of [
    ['warned_for', 0, WARN_DAYS],
    ['ended_for', -WARN_DAYS, 0],
  ] as const) {
    const rows = await withSystem(db, (c) =>
      c.query<{ email: string; locale: 'fr' | 'en'; until: Date }>(
        `update plans p set ${column} = p.paid_until from accounts a
         where a.id = p.account_id and a.role <> 'admin' and p.${column} is distinct from p.paid_until
           and p.paid_until > $1::timestamptz + make_interval(days => $2)
           and p.paid_until <= $1::timestamptz + make_interval(days => $3)
         returning a.email, a.locale, p.paid_until as until`,
        [now, from, to],
      ),
    );
    for (const row of rows.rows) {
      await mailer
        .send(
          periodMail({
            to: row.email,
            locale: row.locale,
            until: row.until,
            over: column === 'ended_for',
            publicUrl,
          }),
        )
        .catch(() => undefined);
      told += 1;
    }
  }
  return told;
}

/** The hour of the day (UTC) when ends are looked at: on the hour, like the routines. */
const HOUR = 9;
export function startPlanClock(
  deps: Pick<PlansDeps, 'db' | 'mailer' | 'publicUrl'>,
  onError: (error: unknown) => void,
): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const plan = () => {
    const at = new Date();
    at.setUTCHours(HOUR, 0, 0, 0);
    if (at.getTime() <= Date.now()) at.setUTCDate(at.getUTCDate() + 1);
    timer = setTimeout(() => {
      void tellEnds(deps).catch(onError);
      plan();
    }, at.getTime() - Date.now());
    timer.unref();
  };
  plan();
  return () => clearTimeout(timer);
}
