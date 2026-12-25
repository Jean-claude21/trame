import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { chariowStore } from './index.ts';

const asked: { url: string; body: unknown }[] = [];
let answer: Response;
const store = chariowStore<'month' | 'year' | 'minutes'>({
  apiKey: 'key',
  secrets: ['whsec_old', 'whsec_new'],
  products: { month: 'prd_1', minutes: 'prd_2' },
  fetch: (async (url: string, init: RequestInit) => {
    asked.push({ url, body: JSON.parse(String(init.body)) });
    return answer;
  }) as typeof fetch,
});
const sign = (body: string, secret: string) =>
  `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
const read = (event: unknown, secret = 'whsec_new') => {
  const body = JSON.stringify(event);
  return store.read(body, (name) =>
    name === 'x-chariow-signature' ? sign(body, secret) : undefined,
  );
};
const paid = {
  event: 'successful.sale',
  sale: {
    id: 'sal_1',
    status: 'completed',
    amount: { value: 7, currency: 'EUR' },
    custom_metadata: { order: 'o1' },
  },
  product: { id: 'prd_1' },
  customer: { email: 'ada@example.com' },
};

describe('the store (spec 064)', () => {
  it('sells only what it has a product for', () => {
    expect(store.offers).toEqual(['month', 'minutes']);
  });

  it('opens a checkout that carries the order, and says so when it cannot', async () => {
    const input = {
      order: 'o1',
      offer: 'month' as const,
      email: 'ada@example.com',
      firstName: 'Ada',
      lastName: 'L',
      phone: '0612345678',
      country: 'FR',
      back: 'https://trame.test/back',
    };
    answer = Response.json({
      data: { step: 'payment', payment: { checkout_url: 'https://pay.test' } },
    });
    expect(await store.checkout(input)).toBe('https://pay.test');
    expect(asked[0]).toEqual({
      url: 'https://api.chariow.com/v1/checkout',
      body: {
        product_id: 'prd_1',
        email: 'ada@example.com',
        first_name: 'Ada',
        last_name: 'L',
        phone: { number: '0612345678', country_code: 'FR' },
        redirect_url: 'https://trame.test/back',
        custom_metadata: { order: 'o1' },
      },
    });
    // Seen on the real store, 25/12/2026.
    answer = Response.json(
      { message: 'Invalid phone number. Check the number and country code.', errors: [] },
      { status: 400 },
    );
    expect(await store.checkout(input)).toEqual({ refused: 'phone' });
    answer = Response.json({ data: { step: 'already_purchased', payment: null } });
    await expect(store.checkout(input)).rejects.toThrow('already_purchased');
  });

  it('reads a paid sale signed with either secret, and nothing else', () => {
    const sale = {
      id: 'sal_1',
      offer: 'month',
      order: 'o1',
      email: 'ada@example.com',
      amount: '7',
      currency: 'EUR',
    };
    expect(read(paid)).toEqual(sale);
    expect(read(paid, 'whsec_old')).toEqual(sale);
    expect(read(paid, 'whsec_else')).toBe('forged');
    expect(store.read(JSON.stringify(paid), () => undefined)).toBe('forged');
    expect(read({ ...paid, event: 'failed.sale' })).toBeNull();
    expect(read({ ...paid, product: { id: 'prd_other' } })).toBeNull();
    expect(read({ ...paid, sale: { ...paid.sale, status: 'pending' } })).toBeNull();
  });
});
