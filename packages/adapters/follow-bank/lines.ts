import { createHash } from 'node:crypto';

/** The details of a line, and the halves of an account. */
export const WORDS = {
  fr: {
    title: 'Libellé',
    date: 'Date',
    amount: 'Montant',
    category: 'Catégorie',
    sort: 'Nature',
    account: 'Compte',
    note: 'Détail',
  },
  en: {
    title: 'Name',
    date: 'Date',
    amount: 'Amount',
    category: 'Category',
    sort: 'Kind',
    account: 'Account',
    note: 'Detail',
  },
};
export const PARTS = {
  fr: { out: 'ce qui sort', in: 'ce qui entre', cash: 'les espèces retirées' },
  en: { out: 'what goes out', in: 'what comes in', cash: 'cash taken out' },
};
/** What a line of an account is, and the name it goes by: fixed rules, without AI (spec 135). */
export const SORTS = {
  fr: [
    { id: 'spent', name: 'Dépense', side: -1 as const },
    { id: 'between', name: 'Entre mes comptes' },
    { id: 'cash', name: 'Espèces retirées', side: -1 as const },
    { id: 'received', name: 'Argent reçu', side: 1 as const },
    { id: 'back', name: 'Remboursement', side: 1 as const },
  ],
  en: [
    { id: 'spent', name: 'Spent', side: -1 as const },
    { id: 'between', name: 'Between my accounts' },
    { id: 'cash', name: 'Cash taken out', side: -1 as const },
    { id: 'received', name: 'Money received', side: 1 as const },
    { id: 'back', name: 'Given back', side: 1 as const },
  ],
};
/** To begin with, in a new list: the person changes them as any other field. */
export const CATEGORIES = {
  fr: [
    'Courses',
    'Restaurants',
    'Logement',
    'Transport',
    'Santé',
    'Loisirs',
    'Achats',
    'Abonnements',
    'Voyages',
    'Impôts et frais',
    'Revenus',
    'Autre',
  ],
  en: [
    'Groceries',
    'Eating out',
    'Home',
    'Transport',
    'Health',
    'Leisure',
    'Shopping',
    'Subscriptions',
    'Travel',
    'Taxes and fees',
    'Income',
    'Other',
  ],
};

export const print = (text: string) =>
  createHash('sha256').update(text).digest('base64url').slice(0, 22);
export const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** An identifier made for machines: no person reads anything in it. */
const CODE = /[\w-]*(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{13,}|(?=[a-z]*\d)[a-z0-9]{16,})/gi;
const without = (title: string) => tidy(title.replace(CODE, ' ')).replace(/[\s:;,·*#/-]+$/, '');
/** The name without its codes; the codes alone when there is nothing else. */
export const clear = (title: string) => without(title) || title;
/** A name holds at least one word; what is left around a code often does not. */
export const readable = (title: string) =>
  title !== '' &&
  (without(title) === title.replace(/[\s:;,·*#/-]+$/, '') || /\p{L}{4,}/u.test(without(title)));

/** The same for two lines that go to the same place: neither codes nor figures count. */
export function likeOf(out: boolean, title: string, amount: number): string {
  const words = fold(without(title))
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !/\d/.test(w))
    .join(' ');
  // Without any word, only the same sum can be told for the same.
  return print(`${out ? 'out' : 'in'} ${words || amount}`);
}

/** Merchants that are cash machines or cash desks (ISO 18245). */
const CASH_PLACES = ['6010', '6011'];
const CASH_WORDS =
  /\b(retrait (dab|gab|especes|d especes|au distributeur)|(cash|atm) withdrawal|withdrawal at|cash at)\b/;
export const isCash = (
  merchant: string | null | undefined,
  code: { code?: string | null; sub_code?: string | null } | null | undefined,
  texts: string[],
): boolean =>
  CASH_PLACES.includes(merchant ?? '') ||
  // ISO 20022: cash withdrawal.
  [code?.code, code?.sub_code].some((c) => /(^|-)CWDL$/.test(c ?? '')) ||
  texts.some((t) => CASH_WORDS.test(fold(t).replace(/[^a-z0-9]+/g, ' ')));

export function sortOf(line: {
  out: boolean;
  between: boolean;
  merchant: string | null;
  cash: boolean;
}): string {
  if (line.between) return 'between';
  if (line.out) return line.cash ? 'cash' : 'spent';
  // A merchant gives back: it counts against what was spent, never as an income.
  return line.merchant && !line.cash ? 'back' : 'received';
}
