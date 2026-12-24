import { guidesEn } from './guides.en.ts';
import { guidesFr } from './guides.fr.ts';
import type { Lang } from './texts.ts';

/** One part of a page: words, steps in order, sentences to copy, or a table. */
export interface Part {
  title: string;
  text?: string[];
  steps?: string[];
  /** Sentences a person can copy and say to their assistant. */
  say?: string[];
  table?: string[][];
}
export interface Guide {
  title: string;
  description: string;
  lead: string;
  parts: Part[];
  /** Pages worth reading next. */
  next: GuideId[];
  /** What was read to write it, when it speaks of someone else's product. */
  sources?: [name: string, address: string][];
}
/** Their addresses, the same in both languages: /fr/<id> and /en/<id>. */
export const GUIDE_IDS = [
  'what-is-a-life-os',
  'trame-with-claude',
  'trame-with-chatgpt',
  'trame-with-other-assistants',
  'trame-or-notion',
  'help',
  'sentences',
  'shared-spaces',
  'plans',
  'your-data',
] as const;
export type GuideId = (typeof GUIDE_IDS)[number];
export const isGuide = (id: string): id is GuideId => (GUIDE_IDS as readonly string[]).includes(id);

/** The day these pages were last read against the product and their sources. */
export const GUIDES_DATE = '2026-12-24';
/** Replaced by this installation's own address. */
export const ADDRESS = '{address}';

export const GUIDES: Record<Lang, Record<GuideId, Guide>> = { fr: guidesFr, en: guidesEn };
/** Plans are explained only where they are sold. */
export const guideIds = (sells: boolean): GuideId[] =>
  GUIDE_IDS.filter((id) => sells || id !== 'plans');
