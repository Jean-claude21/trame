import type { Field, Value } from './api.ts';
import { useConsole } from './context.tsx';
import { formatValue, isNumeric } from './format.ts';

const isAmount = (v: unknown): v is { amount: string } =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && 'amount' in v;

/** Where a short text opens, by its format; only web addresses that are http or https. */
function hrefOf(format: string | undefined, text: string): string | null {
  if (format === 'email') return `mailto:${text}`;
  if (format === 'phone') return `tel:${text.replace(/[^\d+]/g, '')}`;
  if (format === 'url') {
    const url = /^https?:\/\//i.test(text) ? text : `https://${text}`;
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * One value as the field's display settings say (spec 029), in a table cell or a sheet: addresses
 * to open, a bar, a coloured sign, coloured options. The stored value is never changed.
 */
export function ValueView({ field, value }: Readonly<{ field: Field; value: Value | undefined }>) {
  const text = formatValue(field, value, useConsole().structure.people);
  if (field.kind === 'text' && !field.long && typeof value === 'string') {
    const href = hrefOf(field.format, value);
    if (href)
      return (
        <a
          className="val-link"
          href={href}
          onClick={(e) => e.stopPropagation()}
          {...(field.format === 'url' ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        >
          {value}
        </a>
      );
  }
  if (field.kind === 'choice' && field.colors && value !== undefined) {
    const list = Array.isArray(value) ? (value as string[]) : [String(value)];
    return (
      <span className="val-opts">
        {list.map((o) => (
          <span key={o} className={`vopt c-${field.colors?.[o] ?? 'gray'}`}>
            {o}
          </span>
        ))}
      </span>
    );
  }
  const style = 'style' in field ? field.style : undefined;
  if (style === 'bar' && typeof value === 'number') {
    const max = ('max' in field && field.max) || 100;
    const share = Math.max(0, Math.min(1, value / max));
    return (
      <span className="val-bar" title={text}>
        <span className="bar" aria-hidden="true">
          <i style={{ width: `${share * 100}%` }} />
        </span>
        <span className="num">{text}</span>
      </span>
    );
  }
  const signed = 'signed' in field && field.signed;
  if (signed && isAmount(value)) {
    const n = Number(value.amount);
    return <span className={`num ${n < 0 ? 'neg' : n > 0 ? 'pos' : ''}`}>{text}</span>;
  }
  // Dates written out in words read as text, not as figures.
  const words = 'display' in field && (field.display === 'long' || field.display === 'relative');
  return <span className={isNumeric(field) && !words ? 'num' : ''}>{text}</span>;
}
