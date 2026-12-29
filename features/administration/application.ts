import type { Account } from '@trame/accounts';
import { giveIn, stopIn } from '@trame/plans';
import { AppError, recordJournal, withSystem, type Database } from '@trame/platform';
import { likely, PEOPLE_MAX, PlanAct } from './domain.ts';

const MONTH = `date_trunc('month', now() at time zone 'utc')::date`;

export interface Overview {
  people: { total: number; fresh: number; active: number; plus: number };
  /** Millionths of a dollar, and seconds of calls. */
  spent: { today: number; month: number; callSeconds: number };
  /** Trame's own services this month (spec 093), in millionths of a euro: paid, then counted to people. */
  serviced: { runs: number; cost: number; counted: number };
  /** By currency, this month. */
  sold: { currency: string; total: number; sales: number }[];
  sales: {
    id: string;
    email: string | null;
    offer: string;
    amount: string;
    currency: string;
    paidAt: Date;
  }[];
}

export async function overview(db: Database): Promise<Overview> {
  return withSystem(db, async (c) => {
    const people = await c.query<Overview['people']>(
      `select count(*)::int as total,
         count(*) filter (where a.created_at > now() - interval '7 days')::int as fresh,
         (select count(distinct account_id)::int from changes
            where created_at > now() - interval '7 days') as active,
         count(*) filter (where p.paid_until > now())::int as plus
       from accounts a left join plans p on p.account_id = a.id`,
    );
    const spent = await c.query<Overview['spent']>(
      `select coalesce(sum(cost) filter (where day = (now() at time zone 'utc')::date), 0)::float8 as today,
         coalesce(sum(cost), 0)::float8 as month,
         coalesce(sum(call_seconds), 0)::int as "callSeconds"
       from assistant_days where day >= ${MONTH}`,
    );
    const serviced = await c.query<Overview['serviced']>(
      `select count(*) filter (where state = 'done')::int as runs,
         coalesce(sum(cost), 0)::float8 as cost, coalesce(sum(price), 0)::float8 as counted
       from service_uses
       where created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'`,
    );
    // An amount is kept as the store wrote it: one that is not a number is listed, not added.
    const sold = await c.query<Overview['sold'][number]>(
      `select currency, count(*)::int as sales,
         sum(case when amount ~ '^[0-9]+([.][0-9]+)?$' then amount::numeric else 0 end)::float8 as total
       from plan_orders where paid_at >= ${MONTH} group by currency order by currency`,
    );
    const sales = await c.query<Overview['sales'][number]>(
      `select o.id, a.email, o.offer, o.amount, o.currency, o.paid_at as "paidAt"
       from plan_orders o left join accounts a on a.id = o.account_id
       where o.paid_at is not null order by o.paid_at desc limit 10`,
    );
    return {
      people: people.rows[0]!,
      spent: spent.rows[0]!,
      serviced: serviced.rows[0]!,
      sold: sold.rows,
      sales: sales.rows,
    };
  });
}

export interface Person {
  id: string;
  email: string;
  name: string | null;
  role: 'member' | 'admin';
  createdAt: Date;
  signedInAt: Date | null;
  /** Spaces they are in, and changes of the last thirty days: how much, never what. */
  spaces: number;
  changes: number;
  paidUntil: Date | null;
  extraSeconds: number;
  /** Services bought and not used yet, in millionths of a euro. */
  extraMicro: number;
  callSeconds: number;
  cost: number;
  /** Minutes after signing up of a first change, reminder and assistant; null: not yet (spec 078). */
  steps: { kept: number | null; reminder: number | null; assistant: number | null };
}

/** Whole minutes between signing up and the first of these. */
const after = (kinds: string) =>
  `floor(extract(epoch from min(j.at) filter (where j.kind in (${kinds})) - a.created_at) / 60)::int`;

export async function people(db: Database, q = ''): Promise<{ total: number; people: Person[] }> {
  return withSystem(db, async (c) => {
    const where = `lower(a.email) like $1 or lower(coalesce(a.name, '')) like $1`;
    const [total, rows] = [
      await c.query<{ n: number }>(`select count(*)::int as n from accounts a where ${where}`, [
        likely(q),
      ]),
      await c.query<Person>(
        `with page as (
           select a.id, a.email, a.name, a.role, a.created_at from accounts a
           where ${where} order by a.created_at desc, a.id limit ${PEOPLE_MAX}
         )
         select a.id, a.email, a.name, a.role, a.created_at as "createdAt",
           (select max(j.at) from journal j where j.account_id = a.id
              and j.kind in ('account.signed_in', 'account.created')) as "signedInAt",
           (select count(*)::int from members m where m.account_id = a.id) as spaces,
           coalesce(ch.n, 0) as changes,
           p.paid_until as "paidUntil", coalesce(p.extra_seconds, 0) as "extraSeconds",
           coalesce(p.extra_micro, 0)::float8 as "extraMicro",
           coalesce(d.seconds, 0) as "callSeconds", coalesce(d.cost, 0) as cost,
           json_build_object('kept', f.kept, 'reminder', f.reminder, 'assistant', f.assistant) as steps
         from page a
         left join plans p on p.account_id = a.id
         left join (select account_id, count(*)::int as n from changes
           where created_at > now() - interval '30 days' and account_id in (select id from page)
           group by account_id) ch on ch.account_id = a.id
         left join (select account_id, sum(call_seconds)::int as seconds, sum(cost)::float8 as cost
           from assistant_days where day >= ${MONTH} and account_id in (select id from page)
           group by account_id) d on d.account_id = a.id
         left join lateral (select
             ${after("'change.applied', 'change.accepted'")} as kept,
             ${after("'routines.created'")} as reminder,
             ${after("'assistant.connected'")} as assistant
           from journal j where j.account_id = a.id and j.kind in
             ('change.applied', 'change.accepted', 'routines.created', 'assistant.connected')) f on true
         order by a.created_at desc, a.id`,
        [likely(q)],
      ),
    ];
    return { total: total.rows[0]!.n, people: rows.rows };
  });
}

/** Offers a period, minutes or services, or stops a period; the journal says who did it. */
export async function changePlan(
  db: Database,
  admin: Account,
  id: string,
  input: unknown,
): Promise<void> {
  const parsed = PlanAct.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_plan_act', 400);
  const act = parsed.data;
  await withSystem(db, async (c) => {
    const known = await c.query('select 1 from accounts where id::text = $1', [id]);
    if (!known.rowCount) throw new AppError('account_not_found', 404);
    if (act.act === 'stop') await stopIn(c, id);
    else
      await giveIn(
        c,
        id,
        act.act === 'offer'
          ? { months: act.months }
          : act.act === 'services'
            ? { micro: act.euros * 1_000_000 }
            : { seconds: act.minutes * 60 },
      );
    const { act: kind, ...data } = act;
    await recordJournal(c, {
      accountId: id,
      actor: admin.email,
      kind: `admin.plan_${kind}`,
      data,
    });
  });
}
