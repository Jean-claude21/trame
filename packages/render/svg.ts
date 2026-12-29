/** On the screen, light or dark; a file is always light. */
export type Look = 'light' | 'dark';
export interface Svg {
  svg: string;
  width: number;
  height: number;
}

/** A short name for a text, the same each time. */
export function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

const TAGS = new Set(
  'svg g path rect circle ellipse line polyline polygon text tspan defs marker title desc linearGradient radialGradient stop clipPath mask pattern filter feDropShadow feGaussianBlur feOffset feMerge feMergeNode feFlood feComposite style'.split(
    ' ',
  ),
);
/** Whether a drawing only draws: nothing fetched, nothing to follow, nothing that runs. */
export function safeSvg(svg: string): boolean {
  for (const [tag, name] of svg.matchAll(/<([a-zA-Z][\w:-]*)[^>]*>/g)) {
    if (!TAGS.has(name!)) return false;
    if (/\s(on\w+|href|xlink:href|src)\s*=/i.test(tag)) return false;
    if (/url\(\s*(?!["']?#|&quot;#|&#39;#)/i.test(tag)) return false;
  }
  return ![...svg.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].some(([, css]) =>
    /@import|url\(\s*(?!["']?#)/i.test(css!),
  );
}

/** Reads one CSS call from its name's place: what is between its brackets, and where it ends. */
function call(text: string, at: number): { inside: string; end: number } {
  let depth = 0;
  for (let i = text.indexOf('(', at); i < text.length; i++) {
    if (text[i] === '(') depth++;
    if (text[i] === ')' && --depth === 0)
      return { inside: text.slice(text.indexOf('(', at) + 1, i), end: i + 1 };
  }
  return { inside: '', end: text.length };
}

/**
 * The same drawing for what knows no CSS (a PDF, a Word file): every variable written as its value,
 * colours one would have to compute as the ink of the page, shadows left out.
 */
export function plainSvg({ svg, width, height }: Svg, ink = '#1f1f1c', font = 'Roboto'): string {
  const end = svg.indexOf('>') + 1;
  const vars = new Map<string, string>();
  const style = (/style="([^"]*)"/.exec(svg.slice(0, end))?.[1] ?? '').replace(/&quot;/g, "'");
  for (const [, name, value] of style.matchAll(/(--[\w-]+)\s*:\s*([^;]*)/g))
    vars.set(name!, value!);
  const solve = (text: string, deep = 0): string => {
    let out = '';
    let i = 0;
    for (let at = text.indexOf('var('); at >= 0 && deep < 12; at = text.indexOf('var(', i)) {
      const { inside, end: next } = call(text, at);
      const comma = inside.indexOf(',');
      const name = (comma < 0 ? inside : inside.slice(0, comma)).trim();
      const value = vars.get(name) ?? (comma < 0 ? '' : inside.slice(comma + 1).trim());
      out += text.slice(i, at) + solve(value, deep + 1);
      i = next;
    }
    return out + text.slice(i);
  };
  const plain = svg
    .slice(end)
    .replace(/\sfilter="[^"]*"/g, '')
    .replace(/="([^"]*var\([^"]*)"/g, (_, value: string) => `="${solve(value)}"`)
    .replace(/="(color|color-mix|hsl|rgb|oklch)\((?:[^"]*\b(?:from|in)\b)[^"]*"/g, `="${ink}"`)
    .replace(/font-family="[^"]*"/g, '');
  const size = solve('var(--_fs,14px)');
  return `<svg xmlns="http://www.w3.org/2000/svg" ${/viewBox="[^"]*"/.exec(svg)?.[0] ?? `viewBox="0 0 ${width} ${height}"`} width="${width}" height="${height}" font-family="${font}" font-size="${size}">${plain}`;
}
