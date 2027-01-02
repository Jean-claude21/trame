/** What an action takes, and what one value typed is sent as (spec 092). */
export interface Schema {
  type?: string | string[];
  description?: string;
  enum?: unknown[];
  default?: unknown;
  items?: { type?: string; properties?: Record<string, unknown> };
}

export const typesOf = (s: Schema) => (Array.isArray(s.type) ? s.type : [s.type]);
export const isDeep = (s: Schema) =>
  typesOf(s).some((t) => t === 'object' || t === 'array') || !s.type;
/** Where a file goes in what an action takes: a list whose rows hold bytes and a name. */
export function filePlace(schema: Schema) {
  const keys = Object.keys(schema.items?.properties ?? {});
  const content = keys.find((k) => /content|data|base64|bytes/i.test(k) && !/type/i.test(k));
  const name = keys.find((k) => /name/i.test(k));
  return content && name ? { content, name, type: keys.find((k) => /mime|type/i.test(k)) } : null;
}

/** What one value typed is sent as; `undefined` when left empty, an error when it cannot be read. */
export function sentAs(schema: Schema, typed: string): { value?: unknown; wrong?: true } {
  if (!typed.trim()) return {};
  const types = typesOf(schema);
  if (types.includes('boolean')) return { value: typed === 'true' };
  if (types.includes('number') || types.includes('integer')) {
    const n = Number(typed.replace(',', '.'));
    return Number.isNaN(n) ? { value: typed } : { value: n };
  }
  if (types.includes('string')) return { value: typed };
  try {
    return { value: JSON.parse(typed) as unknown };
  } catch {
    // A list of words may be typed as words.
    if (types.includes('array') && schema.items?.type === 'string')
      return { value: typed.split(/[,\n]+/).flatMap((w) => w.trim() || []) };
    return schema.type ? { wrong: true } : { value: typed };
  }
}
