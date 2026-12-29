/** Markdown signs that open a line: title, quote, list, check box. */
const OPENING = /^\s*(?:(?:#{1,6}|>|[-*+]|\d+[.)])\s+)*(?:\[[ xX]\]\s+)?/;

/** The first line of a text that says something, without its Markdown signs. */
export function firstWords(text: string): string {
  for (const line of text.split('\n')) {
    const said = line
      .replace(OPENING, '')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/(\*\*|~~|`)(.+?)\1/g, '$2')
      .replace(/(^|[^\w*])\*([^*\s](?:[^*]*[^*\s])?)\*(?![\w*])/g, '$1$2')
      .trim();
    if (/[\p{L}\p{N}]/u.test(said)) return said;
  }
  return text.trim();
}

/** What an entry is called everywhere: its title, else the first words of its first text. */
export function entryName(values: Record<string, unknown>, max = 80): string {
  if (typeof values.title === 'string' && values.title) return values.title;
  const text = Object.values(values).find((v): v is string => typeof v === 'string' && v !== '');
  if (!text) return '';
  const said = firstWords(text);
  return said.length > max ? `${said.slice(0, max)}…` : said;
}
