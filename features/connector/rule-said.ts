import type { RoutineWhat } from '@trame/routines';

/** A rule that would begin at every entry or mail says so itself: a forgotten condition is refused (spec 127). */
export function ruleGap(
  holder: { what: Record<string, unknown> },
  what: Extract<RoutineWhat, { kind: 'rule' }>,
  on: string | undefined,
): string | null {
  if (on !== 'entry' && on !== 'mail') return null;
  const { where, judged, every } = what.if;
  if (where?.rules.length || judged || every) return null;
  const thing = on === 'mail' ? 'EVERY mail they receive' : 'EVERY entry added or changed';
  return `Refused: this rule has no condition, it would begin at ${thing}. Put what they said in if.where (${on === 'mail' ? 'fields from, name, subject, summary, date, waits' : 'the fields of the collection'}) or if.judged, and send it again. Only if they really asked for every one: if {every:true}. You sent if: ${JSON.stringify(holder.what.if ?? null)}.`;
}

/** How far it goes alone is the person's word: without it, a rule asks before anything leaves (spec 127). */
export function levelHeld(
  holder: { what: Record<string, unknown> },
  before: string,
): string | null {
  const { asked, ...what } = holder.what;
  const level = what.level ?? 'ask';
  const words = typeof asked === 'string' ? asked.trim() : '';
  if (level === 'ask' || level === before || words.length > 3) {
    holder.what = what;
    return null;
  }
  holder.what = { ...what, level: 'ask' };
  return `Its level is « ask », not « ${String(level)} »: another one needs asked, their own words that say so. Tell them it asks before anything leaves.`;
}
