import { createPrivateKey, createSign } from 'node:crypto';
import {
  CATEGORIES,
  PARTS,
  SORTS,
  WORDS,
  clear,
  isCash,
  likeOf,
  print,
  readable,
  sortOf,
  tidy,
} from './lines.ts';

/**
 * Bank accounts in the words of the sync engine (`Translation` and `SignIn` of features/sync), through
 * Enable Banking. Read only: nothing here knows how to pay. What is read is never kept nor logged, and
 * a failure says its code alone.
 */
type Value = string | number | boolean | string[] | null;
type Values = Record<string, Value>;
interface Reading {
  place: string;
  cursor: string | null;
  now: number;
  since?: string | null;
  look?: true;
  asker?: Record<string, string> | undefined;
  details?: { key: string; settings?: Record<string, unknown> }[];
  said?: Map<string, { name: string | null; sort: string | null }> | undefined;
}

const API = 'https://api.enablebanking.com';
const DAY = 86_400_000;
/** The longest a bank lets in before asking again. */
const LONGEST = 180 * DAY;
/** Read again each time: a movement may be corrected, or written late. */
const BACK = 10 * DAY;
/** Shown when one only looks. */
const LOOK = 60 * DAY;
/** Banks give three months of the past at any time; more only just after the agreement. */
const PAST = 89 * DAY;
const MOST = 2000;

/** One account, under a number that stays the same when the agreement is renewed. */
interface Account {
  uid: string;
  hash: string;
  name: string;
  currency: string;
}
interface Session {
  id: string;
  bank: string;
  country: string;
  until: string;
  accounts: Account[];
  /** The fingerprints of these accounts' own numbers: a transfer between them is not an expense. */
  own: string[];
}
interface Money {
  currency: string;
  amount: string;
}
interface Movement {
  entry_reference?: string | null;
  merchant_category_code?: string | null;
  transaction_amount: Money;
  creditor?: { name?: string | null } | null;
  creditor_account?: Record<string, unknown> | null;
  debtor?: { name?: string | null } | null;
  debtor_account?: Record<string, unknown> | null;
  bank_transaction_code?: {
    description?: string | null;
    code?: string | null;
    sub_code?: string | null;
  } | null;
  credit_debit_indicator: 'CRDT' | 'DBIT';
  status: string;
  booking_date?: string | null;
  value_date?: string | null;
  transaction_date?: string | null;
  remittance_information?: string[] | null;
}

const PSU: Record<string, string> = {
  address: 'psu-ip-address',
  'user-agent': 'psu-user-agent',
  accept: 'psu-accept',
  'accept-language': 'psu-accept-language',
  'accept-encoding': 'psu-accept-encoding',
  referer: 'psu-referer',
};
/** The half each kind of line is for; money moved between one's own accounts is for none. */
const PART_OF: Record<string, string> = { spent: 'out', back: 'out', received: 'in', cash: 'cash' };
/** The balance one can spend first, then what is written. */
const BALANCES = ['ITAV', 'CLAV', 'XPCD', 'ITBD', 'CLBD', 'OTHR'];
/** An agreement over, whatever the reason: the person opens the bank again. */
const CLOSED = /SESSION/;

const bare = (text: string) => text.replace(/\s/g, '').toUpperCase();
/** Every number an account goes by: IBAN, or the bank's own. */
const numbersOf = (account: Record<string, unknown> | null | undefined): string[] =>
  Object.entries(account ?? {}).flatMap(([key, v]) =>
    key === 'iban' && typeof v === 'string'
      ? [print(bare(v))]
      : v &&
          typeof v === 'object' &&
          typeof (v as { identification?: unknown }).identification === 'string'
        ? [print(bare((v as { identification: string }).identification))]
        : [],
  );

export interface BankOptions {
  app: string;
  /** The application's private key, in PEM. */
  key: string;
  /** The address registered for the way back, without its host. */
  back: string;
  fetch?: typeof fetch;
  now?: () => number;
}

export function bank(options: BankOptions) {
  const ask = options.fetch ?? fetch;
  const now = options.now ?? Date.now;
  const key = createPrivateKey(options.key);
  const b64 = (x: object) => Buffer.from(JSON.stringify(x)).toString('base64url');
  const token = () => {
    const at = Math.floor(now() / 1000);
    const head = `${b64({ typ: 'JWT', alg: 'RS256', kid: options.app })}.${b64({
      iss: 'enablebanking.com',
      aud: 'api.enablebanking.com',
      iat: at,
      exp: at + 600,
    })}`;
    return `${head}.${createSign('RSA-SHA256').update(head).sign(key).toString('base64url')}`;
  };
  async function call<T>(
    method: string,
    path: string,
    { body, asker }: { body?: object; asker?: Record<string, string> | undefined } = {},
  ): Promise<T> {
    const answer = await ask(`${API}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token()}`,
        ...(body ? { 'content-type': 'application/json' } : {}),
        // All of them or none: a part is refused.
        ...Object.fromEntries(
          Object.entries(asker?.address ? asker : {}).flatMap(([name, value]) =>
            PSU[name] ? [[PSU[name], value]] : [],
          ),
        ),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(60_000),
    });
    const said = (await answer.json().catch(() => null)) as unknown;
    if (answer.ok) return said as T;
    const code = String((said as { error?: unknown } | null)?.error ?? answer.status);
    // The bank lacks a detail of the browser: read as if nobody were there.
    if (answer.status === 422 && asker && code.startsWith('PSU_HEADER'))
      return call(method, path, body ? { body } : {});
    const status = CLOSED.test(code)
      ? 401
      : code === 'ASPSP_RATE_LIMIT_EXCEEDED'
        ? 429
        : answer.status;
    // The application's own key refused is never the person's agreement.
    throw Object.assign(new Error(`bank refused (${code})`), {
      code,
      status: answer.status === 401 && !CLOSED.test(code) ? 500 : status,
    });
  }

  interface Aspsp {
    name: string;
    country: string;
    maximum_consent_validity?: number;
  }
  let known: { at: number; all: Promise<Aspsp[]> } | null = null;
  const banks = () => {
    if (!known || now() - known.at > DAY) {
      const all = call<{ aspsps: Aspsp[] }>('GET', '/aspsps?psu_type=personal').then(
        (r) => r.aspsps,
      );
      known = { at: now(), all };
      all.catch(() => (known = null));
    }
    return known.all;
  };

  const sessions = (access: string) => JSON.parse(access) as Session[];
  const find = (access: string, place: string) => {
    const [hash = '', part] = place.split(':');
    for (const s of sessions(access))
      for (const account of s.accounts)
        if (account.hash === hash) return { session: s, account, part };
    // The account left with its bank.
    throw Object.assign(new Error('bank account gone'), { status: 404 });
  };
  const living = (s: Session) => {
    if (Date.parse(s.until) <= now())
      throw Object.assign(new Error('agreement over'), { status: 401 });
  };
  const nameOf = (s: Session, a: Account) => tidy([s.bank, a.name].filter(Boolean).join(' · '));

  const signIn = {
    back: options.back,
    regions: async () => [...new Set((await banks()).map((a) => a.country))].sort(),
    choices: async (region: string) =>
      (await banks())
        .filter((a) => a.country === region)
        .map((a) => ({ id: `${a.country}:${a.name}`, name: a.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    begin: async (want: { choice: string; state: string; back: string; locale: string }) => {
      const one = (await banks()).find((a) => `${a.country}:${a.name}` === want.choice);
      if (!one) throw Object.assign(new Error('unknown bank'), { status: 404 });
      const long = Math.min((one.maximum_consent_validity ?? LONGEST / 1000) * 1000, LONGEST);
      const { url } = await call<{ url: string }>('POST', '/auth', {
        body: {
          // A little less than the most: both clocks may differ.
          access: { valid_until: new Date(now() + long - 60_000).toISOString() },
          aspsp: { name: one.name, country: one.country },
          state: want.state,
          redirect_url: want.back,
          psu_type: 'personal',
          language: want.locale,
        },
      });
      return url;
    },
    finish: async (code: string, access: string | null) => {
      const made = await call<{
        session_id: string;
        aspsp: { name: string; country: string };
        access: { valid_until: string };
        accounts: {
          uid: string;
          identification_hash: string;
          name?: string | null;
          details?: string | null;
          product?: string | null;
          currency?: string | null;
          account_id?: Record<string, unknown> | null;
          all_account_ids?: { identification?: string }[] | null;
        }[];
      }>('POST', '/sessions', { body: { code } });
      const session: Session = {
        id: made.session_id,
        bank: made.aspsp.name,
        country: made.aspsp.country,
        until: made.access.valid_until,
        accounts: made.accounts.map((a) => ({
          uid: a.uid,
          hash: print(a.identification_hash + (a.currency ?? '')),
          name: tidy([a.details || a.product || '', a.currency ?? ''].filter(Boolean).join(' ')),
          currency: a.currency && a.currency !== 'XXX' ? a.currency : 'EUR',
        })),
        own: [
          ...new Set(
            made.accounts.flatMap((a) => [
              ...numbersOf(a.account_id),
              ...(a.all_account_ids ?? []).flatMap((i) =>
                i.identification ? [print(bare(i.identification))] : [],
              ),
            ]),
          ),
        ],
      };
      const same = new Set(session.accounts.map((a) => a.hash));
      // The same bank opened again takes the place of what it was.
      const others = (access ? sessions(access) : []).filter(
        (s) =>
          s.bank !== session.bank ||
          s.country !== session.country ||
          !s.accounts.some((a) => same.has(a.hash)),
      );
      return JSON.stringify([...others, session]);
    },
    opened: (access: string) =>
      sessions(access).map((s) => ({ id: s.id, name: s.bank, until: s.until.slice(0, 10) })),
    close: async (access: string, id: string) => {
      const left = sessions(access).filter((s) => s.id !== id);
      await call('DELETE', `/sessions/${encodeURIComponent(id)}`).catch((error: unknown) => {
        // Already over there, it is over here too.
        const status = (error as { status?: number }).status;
        if (status !== 401 && status !== 404) throw error;
      });
      return left.length ? JSON.stringify(left) : null;
    },
  };

  const translation = {
    sorts: (locale: 'fr' | 'en') => SORTS[locale],
    meets: {
      same: 'amount',
      near: { key: 'date', days: 4 },
      like: 'title',
      decides: ['amount', 'date'],
    },
    places: async (access: string, asker?: Record<string, string>, locale: 'fr' | 'en' = 'en') => {
      const open = sessions(access).filter((s) => Date.parse(s.until) > now());
      if (!open.length) throw Object.assign(new Error('agreement over'), { status: 401 });
      const all = await Promise.all(
        open.flatMap((s) =>
          s.accounts.map(async (a) => {
            const place: {
              id: string;
              name: string;
              parts: { id: string; name: string }[];
              figure?: { value: number; unit: string };
            } = {
              id: a.hash,
              name: nameOf(s, a),
              parts: (['out', 'in', 'cash'] as const).map((p) => ({
                id: `${a.hash}:${p}`,
                name: `${nameOf(s, a)}, ${PARTS[locale][p]}`,
              })),
            };
            try {
              const { balances } = await call<{
                balances: { balance_amount: Money; balance_type: string }[];
              }>('GET', `/accounts/${a.uid}/balances`, { asker });
              const rank = (t: string) => BALANCES.indexOf(t) + 1 || 99;
              const best = [...balances].sort(
                (x, y) => rank(x.balance_type) - rank(y.balance_type),
              )[0];
              return best
                ? {
                    ...place,
                    figure: {
                      value: Number(best.balance_amount.amount),
                      unit: best.balance_amount.currency,
                    },
                  }
                : place;
            } catch (error) {
              // One account that does not answer hides its figure, not the others.
              if ((error as { status?: number }).status === 401) throw error;
              return place;
            }
          }),
        ),
      );
      return all;
    },
    details: async (access: string, place: string, locale: 'fr' | 'en') => {
      const { account, part } = find(access, place);
      const w = WORDS[locale];
      return [
        { key: 'title', label: w.title, kind: 'text' as const },
        { key: 'date', label: w.date, kind: 'date' as const },
        {
          key: 'amount',
          label: w.amount,
          kind: 'money' as const,
          settings: { currency: account.currency, ...(part ? {} : { signed: true }) },
        },
        {
          key: 'category',
          label: w.category,
          kind: 'choice' as const,
          settings: { options: CATEGORIES[locale] },
          guessed: true as const,
        },
        // A half holds one kind of thing: what it is goes without saying.
        ...(part
          ? []
          : [
              {
                key: 'sort',
                label: w.sort,
                kind: 'choice' as const,
                settings: { options: SORTS[locale].map((s) => s.name) },
              },
            ]),
        { key: 'account', label: w.account, kind: 'text' as const },
        { key: 'note', label: w.note, kind: 'text' as const, settings: { long: true } },
      ];
    },
    changes: async (access: string, want: Reading) => {
      const { session, account, part } = find(access, want.place);
      living(session);
      const day = (at: number) => new Date(at).toISOString().slice(0, 10);
      const first = want.look
        ? day(want.now - LOOK)
        : want.cursor
          ? day(Date.parse(want.cursor) - BACK)
          : (want.since ?? day(want.now - PAST));
      const from = want.since && !want.look && want.since > first ? want.since : first;
      const own = new Set(sessions(access).flatMap((s) => s.own));
      const found: Movement[] = [];
      const query = new URLSearchParams({ date_from: from });
      // Far in the past, the bank gives what it can.
      if (Date.parse(from) < want.now - PAST) query.set('strategy', 'longest');
      const turn = () =>
        call<{ transactions: Movement[]; continuation_key?: string | null }>(
          'GET',
          `/accounts/${account.uid}/transactions?${query}`,
          { asker: want.asker },
        );
      for (let next: string | null | undefined, n = 0; n < 60; n++) {
        if (next) query.set('continuation_key', next);
        const page = await turn().catch((error: unknown) => {
          // This bank goes back less far than the others: it gives what it has.
          if (n || (error as { code?: string }).code !== 'WRONG_TRANSACTIONS_PERIOD') throw error;
          query.set('strategy', 'longest');
          return turn();
        });
        found.push(...page.transactions);
        next = page.continuation_key;
        if (!next || found.length >= MOST) break;
      }
      const dayOf = (t: Movement) => t.transaction_date ?? t.booking_date ?? t.value_date ?? null;
      const titleOf = (t: Movement) =>
        tidy(
          (t.credit_debit_indicator === 'DBIT' ? t.creditor?.name : t.debtor?.name) ||
            t.remittance_information?.find((r) => r.trim()) ||
            t.bank_transaction_code?.description ||
            '',
        );
      const sorts = want.details?.find((d) => d.key === 'sort')?.settings?.options as
        string[] | undefined;
      const twins = new Map<string, number>();
      const items = found.flatMap((t) => {
        const final = t.status === 'BOOK';
        const date = dayOf(t);
        if (!date || (!want.look && !final) || date < from) return [];
        const amount = Math.abs(Number(t.transaction_amount.amount));
        // A card being checked: nothing moved.
        if (!amount && want.look) return [];
        const out = t.credit_debit_indicator === 'DBIT';
        const title = titleOf(t);
        const note = tidy((t.remittance_information ?? []).join(' '));
        const between = numbersOf(out ? t.creditor_account : t.debtor_account).some((n) =>
          own.has(n),
        );
        const like = likeOf(out, title, amount);
        const said = want.said?.get(like);
        const sort =
          SORTS.en.find((s) => s.id === said?.sort && s.side !== (out ? 1 : -1))?.id ??
          sortOf({
            out,
            between,
            merchant: t.merchant_category_code ?? null,
            cash: isCash(t.merchant_category_code, t.bank_transaction_code, [title, note]),
          });
        const kept = amount > 0 && (!part || PART_OF[sort] === part);
        const shape = `${date} ${out} ${amount} ${title}`;
        const nth = (twins.get(shape) ?? 0) + 1;
        twins.set(shape, nth);
        return [
          {
            // Without a number from the bank, what it says is its number, and its rank among its twins.
            id: t.entry_reference || `~${print(`${shape} ${nth}`)}`,
            values: {
              title: said?.name ?? clear(title),
              date,
              amount: part === 'out' ? (out ? amount : -amount) : part || !out ? amount : -amount,
              ...(sorts ? { sort: sorts[SORTS.en.findIndex((s) => s.id === sort)] ?? null } : {}),
              account: nameOf(session, account),
              note: note && note !== title ? note : null,
              ...(want.look && !final ? { waiting: true } : {}),
            } as Values,
            link: null,
            // Not for here, or no longer: what it had filled leaves, unless someone worked on it.
            gone: !kept,
            like,
            sort,
            side: out ? (-1 as const) : (1 as const),
            ...(said ? { said } : {}),
            ...(said || between || readable(title) ? {} : { unclear: true as const }),
          },
        ];
      });
      items.sort((a, b) => String(b.values.date).localeCompare(String(a.values.date)));
      return { items, cursor: day(want.now), whole: false };
    },
  };
  return { signIn, translation };
}
