/** Tags that say a form worth keeping; without any, what is pasted stays plain text. */
const FORM = /<(h[1-6]|strong|b|em|i|a|ul|ol|table|blockquote|pre)[\s>]/i;

const tidy = (text: string) =>
  text
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/**
 * A piece of a web page as Markdown (spec 036): its titles, lists, tables, links, bold and
 * italics. The page is parsed without being run, and only its text is taken. Null when it has no form.
 */
export function pasted(html: string): string | null {
  if (!FORM.test(html)) return null;
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  return tidy(inside(body)) || null;
}

const inside = (node: Node): string => [...node.childNodes].map(read).join('');
/** Text on one line, for a title, a cell or the inside of a bold. */
const flat = (node: Node) => inside(node).replace(/\s+/g, ' ').trim();

function read(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? '').replace(/\s+/g, ' ');
  if (!(node instanceof Element)) return '';
  const wrap = (sign: string) => {
    const text = flat(node);
    return text ? `${sign}${text}${sign}` : '';
  };
  const tag = node.tagName.toLowerCase();
  switch (tag) {
    case 'script':
    case 'style':
    case 'template':
    case 'head':
      return '';
    case 'br':
      return '\n';
    case 'hr':
      return '\n\n---\n\n';
    case 'strong':
    case 'b':
      // Some editors wrap a whole page in a <b> that is not bold.
      return /font-weight:\s*(normal|400)/.test(node.getAttribute('style') ?? '')
        ? inside(node)
        : wrap('**');
    case 'em':
    case 'i':
      return wrap('*');
    case 'del':
    case 's':
      return wrap('~~');
    case 'code':
      return `\`${node.textContent ?? ''}\``;
    case 'pre':
      return `\n\n\`\`\`\n${(node.textContent ?? '').trimEnd()}\n\`\`\`\n\n`;
    case 'a': {
      const text = flat(node);
      const href = node.getAttribute('href') ?? '';
      return text && /^(https?:|mailto:)\S+$/i.test(href) ? `[${text}](${href})` : text;
    }
    case 'blockquote':
      return `\n\n${tidy(inside(node)).replace(/^/gm, '> ')}\n\n`;
    case 'ul':
    case 'ol':
      return `\n\n${list(node)}\n\n`;
    case 'table':
      return table(node);
    default:
      if (/^h[1-6]$/.test(tag)) return `\n\n${'#'.repeat(Number(tag[1]))} ${flat(node)}\n\n`;
      return ['p', 'div', 'section', 'article', 'header', 'footer', 'li', 'dd', 'dt'].includes(tag)
        ? `\n\n${inside(node)}\n\n`
        : inside(node);
  }
}

function list(node: Element): string {
  const ordered = node.tagName === 'OL';
  return [...node.children]
    .filter((c) => c.tagName === 'LI')
    .map((item, i) => {
      const sign = ordered ? `${i + 1}. ` : '- ';
      const text = tidy(inside(item)).replace(/\n{2,}/g, '\n');
      return sign + text.replace(/\n/g, `\n${' '.repeat(sign.length)}`);
    })
    .join('\n');
}

function table(node: Element): string {
  const rows = [...node.querySelectorAll('tr')].map((tr) =>
    [...tr.children].map((c) => flat(c).replaceAll('|', '\\|')),
  );
  if (!rows.length) return '';
  const width = Math.max(...rows.map((r) => r.length));
  const line = (r: string[]) =>
    `| ${Array.from({ length: width }, (_, i) => r[i] ?? '').join(' | ')} |`;
  const [head = [], ...rest] = rows;
  return `\n\n${[line(head), `|${' --- |'.repeat(width)}`, ...rest.map(line)].join('\n')}\n\n`;
}
