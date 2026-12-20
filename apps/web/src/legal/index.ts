import type { Locale } from '@/paraglide/runtime.js';
import { legalEn } from './content.en.ts';
import { legalFr } from './content.fr.ts';
import type { LegalPages } from './content.ts';

export * from './content.ts';
export const LEGAL: Record<Locale, LegalPages> = { fr: legalFr, en: legalEn };
