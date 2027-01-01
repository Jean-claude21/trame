import { AppError, type Scoped } from '@trame/platform';
import { tableProblem, Where as Conditions, type TableField } from '@trame/contracts';
import { aboutRead, Step, wrongStep } from '@trame/works';
import { dated, MAIL_FIELDS, WHEN_FIELDS, type RoutineWhat, type RoutineWhen } from './domain.ts';

type Rule = Extract<RoutineWhat, { kind: 'rule' }>;

/** The collection a rule looks at: the one whose entries wake it, or the one read at its hour. */
export const typeOfRule = (when: RoutineWhen, what: Rule): string | null =>
  when.kind === 'event'
    ? when.on === 'entry' || when.on === 'press'
      ? (when.type ?? null)
      : null
    : (what.of ?? null);

/** What the conditions of a rule may read: the fields of its collection with the days, or a mail's. */
export async function fieldsOfRule(
  c: Scoped,
  spaceId: string,
  when: RoutineWhen,
  what: Rule,
): Promise<TableField[]> {
  if (when.kind === 'event' && when.on === 'mail') return MAIL_FIELDS;
  const type = typeOfRule(when, what);
  if (!type) return [];
  const found = await c.query<{ fields: TableField[] }>(
    'select fields from types where id = $1 and space_id = $2',
    [type, spaceId],
  );
  if (!found.rows[0]) throw new AppError('type_not_found', 404);
  const { fields } = found.rows[0];
  return [...fields, ...WHEN_FIELDS.filter((w) => !fields.some((f) => f.key === w.key))];
}

/** Every part of a rule, checked before it is kept: each refusal says what would be right. */
export async function checkRule(
  c: Scoped,
  spaceId: string,
  personId: string,
  when: RoutineWhen,
  what: Rule,
): Promise<void> {
  const wrong = (path: string, expected?: unknown) =>
    new AppError('invalid_routine', 400, { path, ...(expected ? { expected } : {}) });
  if (when.kind === 'deadline' || when.kind === 'moments') throw wrong('when');
  const fields = await fieldsOfRule(c, spaceId, when, what);
  if (when.kind === 'event') {
    if ((when.on === 'entry' || when.on === 'press') && !when.type) throw wrong('when.type');
    if (when.on === 'routine') {
      const other = await c.query(
        'select 1 from routines where id = $1 and space_id = $2 and account_id = $3',
        [when.routine ?? null, spaceId, personId],
      );
      if (!other.rowCount) throw new AppError('routine_not_found', 404);
    }
  }
  const { where, judged } = what.if;
  const keys = fields.map((f) => f.key);
  if (where) {
    const today = new Date().toISOString().slice(0, 10);
    const problem = tableProblem(fields, { where: dated(where, today) });
    if (!Conditions.safeParse(where).success || problem)
      throw wrong(`what.if.where.${problem?.field ?? ''}`, keys);
  }
  // Nothing in particular woke it: there is nothing to judge.
  // A button is shown or not: the person judges.
  if (judged && (when.kind === 'event' ? when.on === 'press' : !what.of))
    throw wrong('what.if.judged');
  const steps = Step.array().min(1).max(20).safeParse(what.steps);
  if (!steps.success) throw wrong(`what.steps.${steps.error.issues[0]?.path.join('.') ?? ''}`);
  const bad = wrongStep(steps.data, true);
  if (bad) throw wrong(`what.steps.${bad.step}`, bad.why);
  if (!keys.length) return;
  const known = ['id', 'title', 'link', ...keys];
  const lost = aboutRead(steps.data).find((part) => !known.includes(part));
  if (lost) throw wrong(`what.steps {0.${lost}}`, known);
}
