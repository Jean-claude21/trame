/** What a value must fit, whoever declares the field. */
export type FieldTaking =
  | { kind: 'date'; time?: boolean | undefined; end?: boolean | undefined }
  | { kind: 'money'; currency: string }
  | { kind: 'number'; unit?: string | undefined }
  | { kind: 'checkbox' }
  | { kind: 'choice'; options: string[]; multiple: boolean }
  | { kind: 'text' | 'file' | 'link' | 'person' | 'rollup' | 'formula' };

const plain = (raw: unknown) => (typeof raw === 'string' ? raw.trim() : '');
const folded = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** One end of a date: its day, and its hour as it was said. A zone is left out: the hour is the person's. */
function moment(text: string, time: boolean): string | undefined {
  const said =
    /^(\d{4}-\d{2}-\d{2})(?:[T ]+(\d{2}:\d{2})(?::\d{2}(?:[.,]\d+)?)?\s*(?:Z|[+-]\d{2}:?\d{2})?)?$/i.exec(
      text,
    );
  if (said) return time && said[2] ? `${said[1]}T${said[2]}` : said[1];
  const day = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4})(?:[T ]+(\d{2}:\d{2}))?$/.exec(text);
  if (!day) return undefined;
  const [first, second] = [Number(day[1]), Number(day[3])];
  // Only when one of them cannot be the month is the order known.
  if (first <= 12 && second <= 12 && first !== second) return undefined;
  const [month, date] = second > 12 ? [first, second] : [second, first];
  const two = (n: number) => String(n).padStart(2, '0');
  const whole = `${day[4]}-${two(month)}-${two(date)}`;
  return time && day[5] ? `${whole}T${day[5]}` : whole;
}

function dateMeant(
  field: { time?: boolean | undefined; end?: boolean | undefined },
  text: string,
): string | undefined {
  const time = field.time ?? false;
  const one = moment(text, time);
  if (one || !field.end) return one;
  // A span: its two ends stand on either side of the one bar that leaves both readable.
  for (let at = text.indexOf('/'); at > 0; at = text.indexOf('/', at + 1)) {
    const [start, end] = [text.slice(0, at), text.slice(at + 1)].map((t) => moment(t.trim(), time));
    if (start && end) return `${start}/${end}`;
  }
  return undefined;
}

const AMOUNT = /^([^\d.,-]*)(-?\d[\d\s.,'’]*)(.*)$/su;
/** Digits as people write them, and the words around; undefined when they have two readings. */
function digits(text: string): { digits: string; around: string } | undefined {
  const said = AMOUNT.exec(text);
  if (!said) return undefined;
  const bare = said[2]!.replace(/[\s'’]/g, '');
  const marks = bare.replace(/[^.,]/g, '');
  const last = marks.at(-1);
  const after = last ? bare.length - bare.lastIndexOf(last) - 1 : 0;
  // « 1.999 » is a thousand for some and two for others.
  if (marks.length === 1 && after === 3) return undefined;
  const grouped = marks.length > 1 && new Set(marks).size === 1;
  if (grouped && !/^-?\d{1,3}([.,]\d{3})+$/.test(bare)) return undefined;
  const clean = grouped
    ? bare.replace(/[.,]/g, '')
    : bare.replace(last === ',' ? /\./g : /,(?=.*\.)/g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(clean)
    ? { digits: clean, around: `${said[1]} ${said[3]}`.trim() }
    : undefined;
}

const COINS: Record<string, string> = { '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₹': 'INR' };
/** The currency the words around an amount name; null when they say something else. */
function coin(around: string, own: string): string | null {
  if (!around) return own;
  if (/^[A-Z]{3}$/.test(around)) return around;
  if (COINS[around]) return COINS[around];
  if (/^euros?$/i.test(around)) return 'EUR';
  // Several countries say « dollar » or « franc » : the field knows which.
  if (/^(\$|dollars?)$/i.test(around)) return /D$/.test(own) ? own : around === '$' ? 'USD' : null;
  if (/^(fr?|francs?|f ?cfa|francs? cfa)$/i.test(around))
    return /^(X[OAP]F|CHF)$/.test(own) ? own : null;
  return null;
}

/**
 * What a value written another way means for its field (spec 098): a voice says « 12 € » or gives a day
 * its hour. Only what has one possible meaning is put right; the rest stays refused, and is said.
 */
export function meant(field: FieldTaking, raw: unknown): unknown {
  const text = plain(raw);
  switch (field.kind) {
    case 'date':
      return dateMeant(field, text);
    case 'money': {
      const inside =
        raw !== null && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
      const own = inside ? inside.currency : field.currency;
      const read = digits(inside ? plain(inside.amount) : text);
      if (!read || (own !== undefined && typeof own !== 'string')) return undefined;
      const currency = coin(read.around, (own ?? field.currency).toUpperCase());
      return currency ? { amount: read.digits, currency } : undefined;
    }
    case 'number': {
      const read = digits(text);
      return read && (!read.around || folded(read.around) === folded(field.unit ?? ''))
        ? Number(read.digits)
        : undefined;
    }
    case 'checkbox':
      return /^(true|yes|oui)$/i.test(text)
        ? true
        : /^(false|no|non)$/i.test(text)
          ? false
          : undefined;
    case 'choice': {
      const list = Array.isArray(raw) ? raw : [raw];
      const picked = list.map((item) => {
        const alike = field.options.filter((o) => folded(o) === folded(plain(item)));
        return alike.length === 1 ? alike[0] : item;
      });
      return field.multiple ? picked : picked.length === 1 ? picked[0] : undefined;
    }
    default:
      return undefined;
  }
}

/** How a value is written, for whoever just got one refused. */
export function expected(field: FieldTaking): string | undefined {
  switch (field.kind) {
    case 'date': {
      const one = field.time ? 'YYYY-MM-DDTHH:MM' : 'YYYY-MM-DD';
      return field.end ? `${one} or ${one}/${one}` : one;
    }
    case 'money':
      return `12.50, or {"amount":"12.50","currency":"${field.currency}"}`;
    case 'number':
      return 'a number alone, 12.5';
    case 'checkbox':
      return 'true or false';
    case 'choice':
      return `${field.multiple ? 'a list among' : 'one of'}: ${field.options.join(', ')}`.slice(
        0,
        400,
      );
    default:
      return undefined;
  }
}
