import { DomUtils, parseDocument } from 'htmlparser2';

export interface Found {
  title: string;
  value: number | null;
  currency: string | null;
  text: string;
}

const SIGNS: Record<string, string> = { '€': 'EUR', $: 'USD', '£': 'GBP', '¥': 'JPY', CFA: 'XOF' };
const MONEY = /(€|\$|£|¥|F\s?CFA|\b(?:EUR|USD|GBP|CHF|CAD|XOF|XAF|MAD)\b)/;
const NUMBER = /-?\d(?:[\d\u00a0\u202f .,'’]*\d)?/;

/** A number as people write it: « 1 299,90 », « 1,299.90 », « 1.299 ». */
export function numberIn(text: string): number | null {
  const said = NUMBER.exec(text)?.[0].replace(/[\s\u00a0\u202f'’]/g, '');
  if (!said) return null;
  const last = Math.max(said.lastIndexOf(','), said.lastIndexOf('.'));
  const mark = said[last];
  const after = said.length - last - 1;
  const many = mark ? said.split(mark).length > 2 : false;
  // A lone mark before three digits separates thousands; anything else is the decimals'.
  const both = said.includes(',') && said.includes('.');
  const decimals = last > 0 && !many && (both || after !== 3);
  const n = Number(
    decimals
      ? `${said.slice(0, last).replace(/[.,]/g, '')}.${said.slice(last + 1)}`
      : said.replace(/[.,]/g, ''),
  );
  return Number.isFinite(n) ? n : null;
}

const currencyIn = (text: string): string | null => {
  const said = MONEY.exec(text)?.[1]
    ?.replace(/\s/g, '')
    .replace(/^F(?=CFA)/, '');
  return said ? (SIGNS[said] ?? said) : null;
};

type Json = Record<string, unknown>;
/** Every object of the page's own data, whatever it is nested in. */
function* objects(value: unknown, depth = 0): Generator<Json> {
  if (depth > 12 || !value || typeof value !== 'object') return;
  if (!Array.isArray(value)) yield value as Json;
  for (const inner of Object.values(value)) yield* objects(inner, depth + 1);
}

/** What the page says of its price in its own data: exact, where the text may show several. */
function fromData(scripts: string[]): Omit<Found, 'title'> | null {
  for (const script of scripts) {
    let data: unknown;
    try {
      data = JSON.parse(script);
    } catch {
      continue;
    }
    for (const node of objects(data)) {
      const price = node.price ?? node.lowPrice;
      if (typeof price !== 'string' && typeof price !== 'number') continue;
      // Data is written the machine's way: a point for the decimals.
      const value = /^\d+(\.\d+)?$/.test(String(price)) ? Number(price) : numberIn(String(price));
      if (value === null) continue;
      const currency = typeof node.priceCurrency === 'string' ? node.priceCurrency : null;
      return { value, currency, text: [price, currency].filter(Boolean).join(' ') };
    }
  }
  return null;
}

const PRICE = /^(price|prix|tarif|cost|coût|cout)$/i;
const tidy = (text: string) => text.replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** The value asked for on a page: its price, or what stands beside the words given. */
export function valueOn(html: string, what: string): Found | null {
  const doc = parseDocument(html);
  const all = DomUtils.findAll(() => true, doc.children);
  const meta = (...names: string[]) => {
    for (const name of names) {
      const at = all.find((e) =>
        [e.attribs.property, e.attribs.name, e.attribs.itemprop].includes(name),
      );
      const said = at && tidy(at.attribs.content ?? DomUtils.textContent(at));
      if (said) return said;
    }
    return null;
  };
  const heading = all.find((e) => e.name === 'title');
  const title = (meta('og:title') ?? (heading ? tidy(DomUtils.textContent(heading)) : '')).slice(
    0,
    200,
  );

  const scripts = all
    .filter((e) => e.name === 'script' && /ld\+json/i.test(e.attribs.type ?? ''))
    .map((e) => DomUtils.textContent(e));
  // Texts as they are read, one line for each block that holds some.
  const lines: string[] = [];
  const walk = (nodes: typeof doc.children, line: string[]): void => {
    for (const node of nodes) {
      if (node.type === 'text') line.push(node.data);
      else if ('children' in node) {
        const name = 'name' in node ? String(node.name) : '';
        if (/^(script|style|noscript|template|svg|head)$/.test(name)) continue;
        if (/^(a|b|i|em|strong|span|small|sup|sub|u|s|font|bdi|data|time)$/.test(name))
          walk(node.children as typeof doc.children, line);
        else {
          const own: string[] = [];
          walk(node.children as typeof doc.children, own);
          const text = tidy(own.join(''));
          if (text) lines.push(text);
        }
      }
    }
  };
  const rest: string[] = [];
  walk(doc.children, rest);
  if (tidy(rest.join(''))) lines.push(tidy(rest.join('')));

  if (PRICE.test(what.trim()) || !what.trim()) {
    const data = fromData(scripts);
    if (data) return { title, ...data };
    const said = meta('product:price:amount', 'og:price:amount', 'price');
    const value = said ? numberIn(said) : null;
    if (said && value !== null)
      return {
        title,
        value,
        currency:
          meta('product:price:currency', 'og:price:currency', 'priceCurrency') ?? currencyIn(said),
        text: said.slice(0, 200),
      };
    const line = lines.find((l) => MONEY.test(l) && NUMBER.test(l));
    const priced =
      line &&
      (new RegExp(`${NUMBER.source}\\s?${MONEY.source}`).exec(line) ??
        new RegExp(`${MONEY.source}\\s?${NUMBER.source}`).exec(line));
    return priced
      ? { title, value: numberIn(priced[0]), currency: currencyIn(priced[0]), text: priced[0] }
      : null;
  }
  const wanted = fold(tidy(what));
  for (const [i, line] of lines.entries()) {
    const at = fold(line).indexOf(wanted);
    if (at < 0) continue;
    // Folding may change the length of a line: what follows the words is taken in the folded one then.
    const same = fold(line).length === line.length;
    const after = tidy((same ? line : fold(line)).slice(at + wanted.length)).replace(
      /^[:=\s–-]+/,
      '',
    );
    const text = (after || lines[i + 1] || '').slice(0, 200);
    if (!text) continue;
    const near = text.slice(0, 80);
    return { title, value: numberIn(near), currency: currencyIn(near), text };
  }
  return null;
}
