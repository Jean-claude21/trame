/** Which days a routine wakes on (spec 037): the server's clock and the console's agenda agree. */
export type DayRule =
  | { kind: 'daily' | 'deadline' }
  /** Monday is day 0. */
  | { kind: 'weekly'; day: number }
  /** A day of the month, the last one when the month is shorter; some months only, or all. */
  | { kind: 'monthly'; day: number; months?: number[] | undefined };

/** Whether a routine wakes on a calendar day (`YYYY-MM-DD`). */
export function wakesOn(rule: DayRule, day: string): boolean {
  const date = new Date(`${day}T00:00:00Z`);
  switch (rule.kind) {
    case 'weekly':
      return (date.getUTCDay() + 6) % 7 === rule.day;
    case 'monthly': {
      const month = date.getUTCMonth() + 1;
      if (rule.months?.length && !rule.months.includes(month)) return false;
      const last = new Date(Date.UTC(date.getUTCFullYear(), month, 0)).getUTCDate();
      return date.getUTCDate() === Math.min(rule.day, last);
    }
    default:
      return true;
  }
}
