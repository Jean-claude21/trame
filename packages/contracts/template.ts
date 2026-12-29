/**
 * A template's values filled for one day (spec 037). One engine for the form, the pipe and the
 * routines: the preview is what will be written.
 */

/** `today`, or some days before or after it, wherever a date value has a day. */
const DAY_WORD = /\btoday([+-]\d{1,3})?(?=$|T|\/)/g;
/** Words a text may hold, in French or in English. */
const TEXT_WORD = /\{(date|month|year|mois|année|annee)\}/gi;

const plus = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** « {month} » as the person reads it: « décembre 2026 ». */
function word(name: string, day: string, locale: string): string {
  const tag = locale === 'fr' ? 'fr-FR' : 'en-GB';
  const show = (options: Intl.DateTimeFormatOptions) =>
    new Date(`${day}T00:00:00Z`).toLocaleDateString(tag, { ...options, timeZone: 'UTC' });
  switch (name.toLowerCase()) {
    case 'date':
      return show({ day: '2-digit', month: '2-digit', year: 'numeric' });
    case 'month':
    case 'mois':
      return show({ month: 'long', year: 'numeric' });
    default:
      return day.slice(0, 4);
  }
}

export function fillTemplate(
  fields: { key: string; kind: string }[],
  values: Record<string, unknown>,
  { today, locale }: { today: string; locale: string },
): Record<string, unknown> {
  const kinds = new Map(fields.map((f) => [f.key, f.kind]));
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => {
      const kind = kinds.get(key);
      if (typeof value !== 'string') return [key, value];
      if (kind === 'date')
        return [key, value.replace(DAY_WORD, (_, days?: string) => plus(today, Number(days ?? 0)))];
      if (kind === 'text')
        return [key, value.replace(TEXT_WORD, (_, name: string) => word(name, today, locale))];
      return [key, value];
    }),
  );
}
