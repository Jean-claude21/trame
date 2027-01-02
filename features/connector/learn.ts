import { AppError } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { changeRule, dropRule, learnRule, listRules, ruleLines, skillNamed } from '@trame/skills';
import type { ConnectorDeps } from './person.ts';

const text = (...lines: string[]) => ({
  content: [{ type: 'text' as const, text: lines.join('\n') }],
});
const fail = (why: string) => ({ ...text(why), isError: true });

/** The gesture habit, when it is about how a work is done: a rule on a skill (spec 108). */
export async function learnt(
  deps: ConnectorDeps,
  account: Account,
  space: { id: string },
  args: Record<string, unknown>,
  may: boolean,
) {
  const { db } = deps;
  if (typeof args.rule === 'string') {
    if (!/^[0-9a-f-]{36}$/.test(args.rule)) return fail('rule is an id, given with the skill.');
    if (!may) return fail('This access only reads.');
    if (args.forget === true) {
      await dropRule(db, account, space.id, args.rule);
      return text('Forgotten: it is no longer followed.');
    }
    const rule = await changeRule(db, account, space.id, args.rule, {
      ...(typeof args.learn === 'string' ? { text: args.learn } : {}),
      ...(typeof args.about === 'string' ? { about: args.about } : {}),
      ...(typeof args.active === 'boolean' ? { active: args.active } : {}),
      ...(args.back === true ? { back: true } : {}),
    });
    return text(`${rule.active ? 'Followed from now on' : 'Turned off'}: ${rule.text}`);
  }
  const skill = await skillNamed(db, account, space.id, String(args.skill));
  if (args.learn === undefined) {
    const rules = ruleLines(await listRules(db, account, space.id, skill.key));
    return text(...(rules.length ? rules : [`Nothing was corrected yet on ${skill.name}.`]));
  }
  if (!may) return fail('This access only reads.');
  try {
    const { rule, known, unlike, tried } = await learnRule(deps, account, space.id, {
      skill: skill.key,
      text: args.learn,
      ...(typeof args.about === 'string' ? { about: args.about } : {}),
      ...(args.shared === true ? { shared: true } : {}),
      ...(typeof args.instead === 'string' ? { instead: args.instead } : {}),
    });
    return text(
      known
        ? `Known already (rule ${rule.id}): ${rule.text}. You did not follow it: say sorry in a few words, without excuses, and that it holds.`
        : `Remembered on the skill ${skill.name} (rule ${rule.id})${rule.about ? `, only for ${rule.about}` : ''}: ${rule.text}. Say it in a few words, and that it can be changed on the page of the skill.`,
      ...(unlike
        ? [
            `${unlike} of their last ${tried} works did otherwise: say it, the next ones will follow the rule.`,
          ]
        : []),
    );
  } catch (error) {
    if (error instanceof AppError && error.code === 'rule_against')
      return fail(
        `Not kept: it goes against a rule they gave before (rule ${String(error.details?.rule)}): « ${String(error.details?.text)} ». Ask which one holds, or whether one is for a case only; then learn again with instead, or with about.`,
      );
    throw error;
  }
}
