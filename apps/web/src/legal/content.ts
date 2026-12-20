/**
 * The legal pages: legal notice, terms, privacy, cookies. Plain HTML fragments written by us, never
 * from user input; fr and en hold the same pages and sections. Every fact here must exist in the
 * code or the setup (hosts, providers, cookies): a spec that keeps new data or adds a provider
 * updates these pages in the same PR.
 */
export type LegalKey = 'notice' | 'terms' | 'privacy' | 'cookies';

export interface LegalPage {
  title: string;
  lead: string;
  sections: { id: string; title: string; html: string }[];
}
export type LegalPages = Record<LegalKey, LegalPage>;

export const LEGAL_ORDER: LegalKey[] = ['notice', 'terms', 'privacy', 'cookies'];

export const LEGAL_PATHS: Record<LegalKey, string> = {
  notice: '/legal/notice',
  terms: '/legal/terms',
  privacy: '/legal/privacy',
  cookies: '/legal/cookies',
};

/** The date each page last changed. The terms' date equals TERMS_VERSION in accounts. */
export const LEGAL_DATES: Record<LegalKey, string> = {
  notice: '2026-12-20',
  terms: '2026-12-20',
  privacy: '2026-12-20',
  cookies: '2026-12-20',
};

export const LEGAL_MAIL = 'contact@kete.digital';

export function isLegalKey(value: string): value is LegalKey {
  return (LEGAL_ORDER as string[]).includes(value);
}
