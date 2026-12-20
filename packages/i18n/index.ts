/** French is the base language; English is complete. Texts live in messages/{locale}.json. */
export const LOCALES = ['fr', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const BASE_LOCALE: Locale = 'fr';
