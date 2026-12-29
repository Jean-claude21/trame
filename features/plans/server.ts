import { Hono } from 'hono';
import { requireSession, type AccountEnv } from '@trame/accounts';
import {
  openCheckout,
  payLocally,
  planOf,
  plansOn,
  purchasesOf,
  settle,
  type PlansDeps,
} from './application.ts';
import { servicesUsed } from './credit.ts';
import { CURRENCY, OFFERS } from './domain.ts';
import { LOCAL_PAY } from './local-store.ts';

export interface PlansRoutesOptions extends PlansDeps {
  /** Something a person must look at: a sale for nobody, an event that is not the store's. */
  onOdd: (message: string, details?: Record<string, unknown>) => void;
}

export function plansRoutes(options: PlansRoutesOptions): Hono<AccountEnv> {
  const { db, store, onOdd, publicUrl } = options;
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });

  app.get('/v1/me/plan', member, async (c) => {
    const { id } = c.get('account');
    const [mine, purchases, services] = await Promise.all([
      planOf(db, id),
      purchasesOf(db, id),
      servicesUsed(db, id),
    ]);
    return c.json({
      on: plansOn(),
      ...mine,
      currency: CURRENCY,
      offers: (store?.offers ?? []).map((offer) => ({ id: offer, price: OFFERS[offer].price })),
      purchases,
      services,
    });
  });

  app.post('/v1/me/plan/checkout', member, async (c) =>
    c.json(await openCheckout(options, c.get('account'), await c.req.json().catch(() => ({})))),
  );

  // The store's own events. The signature covers the exact bytes: they are read before anything else.
  app.post('/v1/store/events', async (c) => {
    if (!store) return c.json({ error: 'store_unavailable' }, 404);
    const sale = store.read(await c.req.text(), (name) => c.req.header(name));
    if (sale === 'forged') {
      onOdd('a store event without a good signature');
      return c.json({ error: 'forged' }, 401);
    }
    if (!sale) return c.json({ settled: null });
    const settled = await settle(options, sale);
    if (settled === 'nobody') onOdd('a sale for no account', { sale: sale.id });
    return c.json({ settled });
  });

  if (store?.local)
    app.get(LOCAL_PAY, async (c) => {
      await payLocally(options, c.req.query('order') ?? '');
      const back = c.req.query('back') ?? '';
      return c.redirect(back.startsWith(`${publicUrl}/`) ? back : publicUrl);
    });

  return app;
}
