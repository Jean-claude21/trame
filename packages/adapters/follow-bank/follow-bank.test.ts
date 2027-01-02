import { createVerify, generateKeyPairSync } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { bank } from './index.ts';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const NOW = Date.parse('2027-01-02T10:00:00Z');
const MINE = 'FR7630006000011234567890189';
const OTHER = 'FR7610278060000002051234567';

type Json = Record<string, unknown>;
const asked: { method: string; url: URL; body: Json | null; headers: Headers }[] = [];
let pages: { transactions: Json[]; continuation_key?: string | null }[] = [];
let refuse: { status: number; error: string } | null = null;

const account = (uid: string, hash: string, iban: string, currency = 'EUR') => ({
  uid,
  identification_hash: hash,
  currency,
  name: 'ADA',
  details: 'Courant',
  account_id: { iban },
});
const answer = (path: string, method: string): unknown => {
  if (path === '/aspsps')
    return {
      aspsps: [
        { name: 'Banque Une', country: 'FR', maximum_consent_validity: 90 * 86_400 },
        { name: 'Bank Two', country: 'DE' },
      ],
    };
  if (path === '/auth') return { url: 'https://bank.test/agree' };
  if (path === '/sessions')
    return {
      session_id: `s${asked.length}`,
      aspsp: { name: 'Banque Une', country: 'FR' },
      access: { valid_until: '2027-06-30T00:00:00Z' },
      accounts: [account('u1', 'h1', MINE), account('u2', 'h2', OTHER, 'GBP')],
    };
  if (method === 'DELETE') return { message: 'OK' };
  if (path.endsWith('/balances'))
    return {
      balances: [
        { balance_type: 'CLBD', balance_amount: { amount: '90.00', currency: 'EUR' } },
        { balance_type: 'ITAV', balance_amount: { amount: '84.10', currency: 'EUR' } },
      ],
    };
  return pages.shift() ?? { transactions: [], continuation_key: null };
};
const one = bank({
  app: 'app-1',
  key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  back: '/v1/back',
  now: () => NOW,
  fetch: (async (input: string, init: RequestInit) => {
    const url = new URL(input);
    const method = init.method!;
    const body = init.body ? (JSON.parse(init.body as string) as Json) : null;
    asked.push({ method, url, body, headers: new Headers(init.headers) });
    if (refuse)
      return Response.json({ error: refuse.error, message: MINE }, { status: refuse.status });
    return Response.json(answer(url.pathname, method));
  }) as typeof fetch,
});
const moved = (more: Json): Json => ({
  entry_reference: 'r1',
  transaction_amount: { amount: '12.70', currency: 'EUR' },
  credit_debit_indicator: 'DBIT',
  status: 'BOOK',
  booking_date: '2027-01-02',
  transaction_date: '2027-01-01',
  creditor: { name: 'EPICERIE  DU PONT' },
  remittance_information: ['Carte 1234'],
  ...more,
});

describe('A bank as the sync engine reads it (spec 130)', () => {
  let access = '';
  let place = '';
  beforeEach(async () => {
    refuse = null;
    access = await one.signIn.finish('code', null);
    place = (await one.translation.places(access))[0]!.id;
    pages = [];
    asked.length = 0;
  });
  const read = (more: object = {}) =>
    one.translation.changes(access, { place, cursor: null, now: NOW, ...more });

  it('signs each request with the application’s key, and agrees for no longer than the bank allows', async () => {
    expect(await one.signIn.regions()).toEqual(['DE', 'FR']);
    expect(await one.signIn.choices('FR')).toEqual([{ id: 'FR:Banque Une', name: 'Banque Une' }]);
    const url = await one.signIn.begin({
      choice: 'FR:Banque Une',
      state: 's',
      back: 'https://t.test/v1/back',
      locale: 'fr',
    });
    expect(url).toBe('https://bank.test/agree');
    const sent = asked.at(-1)!;
    expect(sent.body).toMatchObject({
      redirect_url: 'https://t.test/v1/back',
      psu_type: 'personal',
      state: 's',
    });
    const until = Date.parse((sent.body!.access as { valid_until: string }).valid_until);
    expect(until).toBeLessThan(NOW + 90 * 86_400_000);
    expect(until).toBeGreaterThan(NOW + 89 * 86_400_000);
    const [head, body, sign] = sent.headers.get('authorization')!.slice(7).split('.') as [
      string,
      string,
      string,
    ];
    expect(
      createVerify('RSA-SHA256').update(`${head}.${body}`).verify(publicKey, sign, 'base64url'),
    ).toBe(true);
    expect(JSON.parse(Buffer.from(head, 'base64url').toString())).toMatchObject({ kid: 'app-1' });
  });

  it('keeps no account number, and the same account keeps its place when the bank is opened again', async () => {
    expect(access).not.toContain(MINE);
    const again = await one.signIn.finish('code', access);
    expect(one.signIn.opened(again)).toHaveLength(1);
    expect((await one.translation.places(again))[0]!.id).toBe(place);
    expect(await one.signIn.close(again, one.signIn.opened(again)[0]!.id)).toBeNull();
  });

  it('shows each account with what can be spent', async () => {
    const all = await one.translation.places(access);
    expect(all.map((p) => [p.name, p.figure])).toEqual([
      ['Banque Une · Courant EUR', { value: 84.1, unit: 'EUR' }],
      ['Banque Une · Courant GBP', { value: 84.1, unit: 'EUR' }],
    ]);
    expect(all[0]!.parts.map((p) => p.id)).toEqual([
      `${place}:out`,
      `${place}:in`,
      `${place}:cash`,
    ]);
  });

  it('reads every page, files only what is final, and gives a number to what has none', async () => {
    const bare = { entry_reference: null, creditor: { name: 'Café' } };
    pages = [
      { transactions: [moved({})], continuation_key: 'k' },
      { transactions: [], continuation_key: 'k2' },
      { transactions: [moved(bare), moved(bare), moved({ entry_reference: 'p', status: 'PDNG' })] },
    ];
    const copy = structuredClone(pages);
    const { items, cursor } = await read();
    expect(items).toHaveLength(3);
    expect(new Set(items.map((i) => i.id)).size).toBe(3);
    expect(items[0]).toMatchObject({
      id: 'r1',
      values: { title: 'EPICERIE DU PONT', date: '2027-01-01', amount: -12.7, note: 'Carte 1234' },
    });
    expect(cursor).toBe('2027-01-02');
    pages = copy;
    expect((await read()).items.map((i) => i.id)).toEqual(items.map((i) => i.id));
    pages = [{ transactions: [moved({ status: 'PDNG' })] }];
    expect((await read({ look: true })).items[0]!.values.waiting).toBe(true);
  });

  it('tells an expense from a transfer between one’s own accounts, and counts a refund against it', async () => {
    const all = [
      moved({}),
      moved({
        entry_reference: 'r2',
        creditor: { name: 'ADA' },
        creditor_account: { iban: OTHER },
      }),
      moved({
        entry_reference: 'r3',
        credit_debit_indicator: 'CRDT',
        merchant_category_code: '5411',
        debtor: { name: 'EPICERIE DU PONT' },
      }),
      moved({
        entry_reference: 'r4',
        credit_debit_indicator: 'CRDT',
        debtor: { name: 'Employeur' },
      }),
    ];
    const some = async (part: string) => {
      pages = [{ transactions: all }];
      return (await read({ place: place + part })).items
        .filter((i) => !i.gone)
        .map((i) => [i.id, i.values.amount]);
    };
    expect(await some(':out')).toEqual([
      ['r1', 12.7],
      ['r3', -12.7],
    ]);
    expect(await some(':in')).toEqual([['r4', 12.7]]);
    expect(await some('')).toHaveLength(4);
  });

  it('asks from the day the person picked, then from a little before the last read', async () => {
    const from = () => asked.at(-1)!.url.searchParams;
    await read({ since: '2026-12-15' });
    expect(from().get('date_from')).toBe('2026-12-15');
    await read({ since: '2026-12-15', cursor: '2027-01-02' });
    expect(from().get('date_from')).toBe('2026-12-23');
    await read({ since: '2025-01-01' });
    expect(from().get('strategy')).toBe('longest');
    expect((await read({ since: '2026-12-15' })).items).toEqual([]);
  });

  it('says the person is there only when they are, and what went wrong without what it read', async () => {
    await read({ asker: { address: '192.0.2.1', 'user-agent': 'x' } });
    expect(asked.at(-1)!.headers.get('psu-ip-address')).toBe('192.0.2.1');
    await read();
    expect(asked.at(-1)!.headers.get('psu-ip-address')).toBeNull();
    for (const [status, error, as] of [
      [400, 'EXPIRED_SESSION', 401],
      [429, 'ASPSP_RATE_LIMIT_EXCEEDED', 429],
      [401, 'UNAUTHORIZED', 500],
      [400, 'ASPSP_ERROR', 400],
    ] as const) {
      refuse = { status, error };
      const failed = (await read().catch((e: unknown) => e)) as Error & { status: number };
      expect(failed.status).toBe(as);
      expect(failed.message).not.toContain('FR76');
    }
  });

  const line = async (more: Json, want: object = {}) => {
    pages = [{ transactions: [moved(more)] }];
    return (await read({ look: true, ...want })).items[0];
  };
  it('135 L1: a card being checked is not shown, and what it had filled leaves', async () => {
    const zero = { transaction_amount: { amount: '0.00', currency: 'EUR' } };
    expect(await line(zero)).toBeUndefined();
    expect(await line(zero, { look: undefined })).toMatchObject({ id: 'r1', gone: true });
  });

  it('135 L2: cash is known by the merchant, the bank’s code or its words, and has its own half', async () => {
    const ways = [
      { merchant_category_code: '6011' },
      { bank_transaction_code: { code: 'PMNT-CCRD-CWDL' } },
      { bank_transaction_code: { code: 'CCRD', sub_code: 'CWDL' } },
      { creditor: null, remittance_information: ['RETRAIT D’ESPÈCES 01/01'] },
      { creditor: null, remittance_information: ['Cash withdrawal at Main St'] },
    ];
    for (const way of ways) expect((await line(way))!.sort).toBe('cash');
    expect((await line({ creditor: { name: 'Cashmere & Co' } }))!.sort).toBe('spent');
    const half = (part: string) => line(ways[0]!, { look: undefined, place: `${place}:${part}` });
    expect(await half('out')).toMatchObject({ gone: true });
    expect(await half('cash')).toMatchObject({ gone: false, values: { amount: 12.7 } });
  });

  it('135 L3 L4: a code is not a name; one word goes for all those alike, in both directions apart', async () => {
    const code = (n: number) => ({
      creditor: null,
      remittance_information: [`To EUR MB:0${n}a1b2c3-1111-4222-8333-44445555666${n}`],
    });
    const one = (await line(code(1)))!;
    const two = (await line(code(2)))!;
    expect(one).toMatchObject({ unclear: true, sort: 'spent', values: { title: 'To EUR MB' } });
    expect(two.like).toBe(one.like);
    const back = (await line({ ...code(1), credit_debit_indicator: 'CRDT' }))!;
    expect(back.like).not.toBe(one.like);
    const said = new Map([[one.like, { name: 'Vacances', sort: 'between' }]]);
    const now = (await line(code(2), { said }))!;
    expect(now).toMatchObject({
      sort: 'between',
      said: { name: 'Vacances' },
      values: { title: 'Vacances' },
    });
    expect(now.unclear).toBeUndefined();
    expect(now.id).toBe(two.id);
    for (const name of ['KFC', 'PAYPAL *AB 1234567890123456', 'M. Léo Martin', 'SNCF 12/01'])
      expect((await line({ creditor: { name } }))!.unclear).toBeUndefined();
    // Money coming in is never « spent », whatever was said.
    const wrong = new Map([[back.like, { name: null, sort: 'spent' }]]);
    expect(
      (await line({ ...code(1), credit_debit_indicator: 'CRDT' }, { said: wrong }))!.sort,
    ).toBe('received');
  });

  it('135: a shop is the same whatever the bank writes around its name', async () => {
    const a = await line({ creditor: { name: 'CARREFOUR CITY 7512 PARIS' } });
    const b = await line({ creditor: { name: 'Carrefour City 0981 Paris' } });
    expect(a!.like).toBe(b!.like);
    expect(a!.like).not.toContain('carrefour');
  });

  it('135: the whole account says what each line is, in the words of the person', async () => {
    const details = await one.translation.details(access, place, 'fr');
    expect(details.map((d) => d.key)).toContain('sort');
    expect((await line({}, { details }))!.values.sort).toBe('Dépense');
    const half = await one.translation.details(access, `${place}:out`, 'fr');
    expect(half.map((d) => d.key)).not.toContain('sort');
  });
});
