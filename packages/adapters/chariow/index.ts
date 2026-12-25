import { createHmac, timingSafeEqual } from 'node:crypto';

const API = 'https://api.chariow.com/v1';

export interface ChariowOptions<Offer extends string> {
  apiKey: string;
  /** The Pulse's own signing secrets (`whsec_…`): two while one replaces the other. */
  secrets: string[];
  /** The store's product for each offer (`prd_…`), of type « licence »: the only one bought again. */
  products: Partial<Record<Offer, string>>;
  fetch?: typeof fetch;
}

interface Pulse {
  event?: string;
  sale?: {
    id?: string;
    status?: string;
    amount?: { value?: number | string; currency?: string };
    custom_metadata?: Record<string, unknown> | null;
  };
  product?: { id?: string };
  customer?: { email?: string };
}

/** Whether `x-chariow-signature` is the HMAC-SHA256 of these exact bytes with one of the secrets. */
export function genuine(body: string, header: string | undefined, secrets: string[]): boolean {
  const given = (header ?? '').trim().toLowerCase();
  if (!/^sha256=[0-9a-f]{64}$/.test(given)) return false;
  return secrets.some((secret) => {
    const mine = `sha256=${createHmac('sha256', secret).update(body, 'utf8').digest('hex')}`;
    return timingSafeEqual(Buffer.from(mine), Buffer.from(given));
  });
}

/** Chariow: a checkout per purchase, and a signed Pulse (`successful.sale`) when it is paid. */
export function chariowStore<Offer extends string>(options: ChariowOptions<Offer>) {
  const { apiKey, secrets, products } = options;
  const http = options.fetch ?? fetch;
  const offers = (Object.keys(products) as Offer[]).filter((offer) => products[offer]);
  return {
    offers,
    async checkout(input: {
      order: string;
      offer: Offer;
      email: string;
      firstName: string;
      lastName: string;
      phone: string;
      country: string;
      back: string;
    }): Promise<string | { refused: 'phone' }> {
      const response = await http(`${API}/checkout`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${apiKey}`,
          accept: 'application/json',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          product_id: products[input.offer],
          email: input.email,
          first_name: input.firstName,
          last_name: input.lastName,
          phone: { number: input.phone, country_code: input.country },
          redirect_url: input.back,
          custom_metadata: { order: input.order },
        }),
        signal: AbortSignal.timeout(15_000),
      });
      const body = (await response.json().catch(() => ({}))) as {
        message?: string;
        data?: { step?: string; payment?: { checkout_url?: string } };
      };
      const url = body.data?.payment?.checkout_url;
      // The one refusal the buyer can correct: `Invalid phone number. Check the number and country code.`
      if (response.status === 400 && /phone/i.test(body.message ?? '')) return { refused: 'phone' };
      if (!response.ok || !url)
        throw new Error(
          `Chariow checkout ${response.status} ${body.data?.step ?? ''}: ${body.message ?? ''}`,
        );
      return url;
    },
    read(body: string, header: (name: string) => string | undefined) {
      if (!genuine(body, header('x-chariow-signature'), secrets)) return 'forged' as const;
      let pulse: Pulse;
      try {
        pulse = JSON.parse(body) as Pulse;
      } catch {
        return null;
      }
      const { sale, product, customer } = pulse;
      const offer = offers.find((o) => products[o] === product?.id);
      // The store may sell other things: what is not one of ours is not for us.
      if (pulse.event !== 'successful.sale' || !offer || !sale?.id) return null;
      if (sale.status && sale.status !== 'completed') return null;
      const order = sale.custom_metadata?.order;
      return {
        id: sale.id,
        offer,
        order: typeof order === 'string' ? order : null,
        email: customer?.email ?? '',
        amount: String(sale.amount?.value ?? ''),
        currency: sale.amount?.currency ?? '',
      };
    },
  };
}
