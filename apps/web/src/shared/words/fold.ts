/** One piece of text as the server folds it: lower case, no accents, œ/æ/ß spelled out. */
export const unaccented = (text: string): string =>
  text
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/ø/g, 'o')
    .replace(/[’‘]/g, "'")
    .normalize('NFD')
    .replace(/\p{M}/gu, '');

/** A name to compare with another: unaccented, one space between words, none around. */
export const fold = (text: string) => unaccented(text).replace(/\s+/g, ' ').trim();

/** The words of a search, eight at most. */
export const words = (query: string) => unaccented(query).split(/\s+/).filter(Boolean).slice(0, 8);
