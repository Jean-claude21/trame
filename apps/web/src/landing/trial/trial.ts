import { isLang, type Lang } from '@/landing/texts.ts';
import { EXAMPLES, wordsOf, type Day } from './examples.ts';

/** What a visitor tried before having an account (spec 099). Only choices: never what to run. */
export interface Trial {
  lang: Lang;
  example: string;
  name: string;
  /** Whether they touched the sentence: its line is then kept too. */
  tried: boolean;
}

const KEY = 'trame.trial';
/** Long enough to confirm an address or come back from Google, too short to surprise anyone. */
const LASTS = 24 * 3600 * 1000;
const NAME_MAX = 40;

/** The example that goes with the visitor's words; when none does, theirs is the name. */
export function trialOf(said: string, lang: Lang): Trial {
  const text = said.trim();
  const found = EXAMPLES.find((e) => e.words?.test(text)) ?? EXAMPLES.at(-1)!;
  const own = text ? text[0]!.toUpperCase() + text.slice(1) : '';
  const short = own.length > NAME_MAX ? `${own.slice(0, NAME_MAX - 1).trimEnd()}…` : own;
  return {
    lang,
    example: found.id,
    name: found.words || !short ? found[lang].name : short,
    tried: false,
  };
}

/** Said again when it cannot be kept: a private window may refuse. */
export function keepTrial(trial: Trial, now = Date.now()): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...trial, at: now }));
    return true;
  } catch {
    return false;
  }
}
export function dropTrial(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
}
/** The kept trial, if it is still one and not too old. */
export function readTrial(now = Date.now()): Trial | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as
      (Partial<Trial> & { at?: number }) | null;
    if (!kept || typeof kept.at !== 'number' || now - kept.at > LASTS) return null;
    const { lang, example, name, tried } = kept;
    if (typeof lang !== 'string' || !isLang(lang) || typeof name !== 'string' || !name.trim())
      return null;
    if (!EXAMPLES.some((e) => e.id === example)) return null;
    return { lang, example: example!, name: name.slice(0, NAME_MAX), tried: tried === true };
  } catch {
    return null;
  }
}

const iso = (d: Date) =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
/** The day meant, on the visitor's own calendar. */
export function dayOf(day: Day, today: Date): string {
  if ('in' in day)
    return iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + day.in));
  const year = today.getFullYear();
  const thisYear = iso(new Date(year, day.month - 1, day.day));
  return thisYear >= iso(today) ? thisYear : iso(new Date(year + 1, day.month - 1, day.day));
}

/** The one Change that makes it real: the app, its collection, its views, the line, the reminder. */
export function trialOps(
  trial: Trial,
  { app, type, today, timeZone }: { app: string; type: string; today: Date; timeZone: string },
): unknown[] {
  const words = wordsOf(trial.example, trial.lang);
  const { hue, icon } = EXAMPLES.find((e) => e.id === trial.example)!;
  const days = Object.entries(words.days ?? {}).map(([key, day]) => [key, dayOf(day, today)]);
  return [
    { op: 'app.create', id: app, app: { name: trial.name, hue, icon } },
    {
      op: 'type.create',
      id: type,
      type: { name: words.collection, appId: app, fields: words.fields },
      // Two trackers may hold collections of the same name: this one is wanted as it was seen.
      decision: { keepBoth: trial.name },
    },
    ...words.views.map(({ name, kind, table, chart }) => ({
      op: 'view.create',
      view: {
        appId: app,
        name,
        kind,
        ...(table && { tables: { [type]: table } }),
        ...(chart && { layout: { chart: { type, ...chart } } }),
      },
    })),
    ...(trial.tried
      ? [{ op: 'entry.create', type, values: { ...words.values, ...Object.fromEntries(days) } }]
      : []),
    ...(trial.tried && words.remind
      ? [
          {
            op: 'routine.create',
            routine: {
              when: {
                kind: 'moments',
                type,
                field: words.remind.field,
                moments: [{ before: words.remind.weeks, unit: 'week', time: '09:00' }],
              },
              what: { kind: 'remind', text: words.remind.text },
              where: 'email',
              timeZone,
            },
          },
        ]
      : []),
  ];
}
