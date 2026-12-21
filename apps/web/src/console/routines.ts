import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import type { RoutineInput, Structure } from './api.ts';

export const HOURS = Array.from({ length: 24 }, (_, h) => h);
export const hourText = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
export const WEEKDAY = [
  m.weekday_0,
  m.weekday_1,
  m.weekday_2,
  m.weekday_3,
  m.weekday_4,
  m.weekday_5,
  m.weekday_6,
];

/** The person's time zone, as their browser knows it. */
export const myTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris';

/** A routine as the sentence the mockup shows: « Chaque jour à 07:00, suivre « Point de la semaine » ». */
export function routineSentence(
  r: RoutineInput,
  structure: Structure,
  agentName?: (id: string) => string | undefined,
): string {
  const hour = hourText(r.when.hour);
  let when: string;
  if (r.when.kind === 'daily') when = m.routine_s_daily({ hour });
  else if (r.when.kind === 'weekly')
    when = m.routine_s_weekly({ day: WEEKDAY[r.when.day]!(), hour });
  else {
    const w = r.when;
    const type = structure.types.find((t) => t.id === w.type);
    when = m.routine_s_deadline({
      days: [...new Set(w.days)]
        .sort((a, b) => b - a)
        .map((n) =>
          n === 0
            ? m.routine_s_same_day()
            : n === 1
              ? m.routine_s_day_before()
              : m.routine_s_days_before({ n }),
        )
        .join(m.routine_s_and()),
      field: type?.fields.find((f) => f.key === w.field)?.label ?? w.field,
      type: type?.name ?? '?',
      hour,
    });
  }
  const skillName = (id?: string) =>
    structure.skills.find((s) => s.id === id)?.name ?? m.routine_s_skill_unknown();
  const what =
    r.what.kind === 'skill'
      ? m.routine_s_skill({ name: skillName(r.what.skill) })
      : r.what.kind === 'agent'
        ? m.routine_s_agent({
            name: agentName?.(r.what.agent) ?? m.routine_s_agent_unknown(),
            text: r.what.text,
          }) + (r.what.skill ? m.routine_s_with_skill({ name: skillName(r.what.skill) }) : '')
        : m.routine_s_remind({ text: r.what.text });
  return `${when}, ${what}`;
}

/** A moment as « dim. 21 déc., 07:00 ». */
export function formatMoment(iso: string): string {
  return new Date(iso).toLocaleString(getLocale() === 'fr' ? 'fr-FR' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** The next wake-up, computed in the browser for the form's preview (the server decides). */
export function previewNext(when: RoutineInput['when'], from = new Date()): Date {
  for (let ahead = 0; ahead <= 8; ahead += 1) {
    const at = new Date(from);
    at.setDate(from.getDate() + ahead);
    at.setHours(when.hour, 0, 0, 0);
    const day = (at.getDay() + 6) % 7;
    if (when.kind === 'weekly' && day !== when.day) continue;
    if (at > from) return at;
  }
  return from;
}
