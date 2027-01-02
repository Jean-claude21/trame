import { doneOption } from '@trame/contracts';
import * as m from '@/paraglide/messages.js';
import { type FieldDraft, isAmount, optionsOf, rulesProblem, kindField } from './draft.ts';
import { COMPUTED_KINDS } from './KindSelect.tsx';

/** What an entry may hold here (spec 035): offered by kind, never for what Trame computes. */
export function RuleSettings({
  draft,
  onChange,
  existing,
}: Readonly<{
  draft: FieldDraft;
  onChange: (patch: Partial<FieldDraft>) => void;
  existing: boolean;
}>) {
  const { kind } = draft;
  if (COMPUTED_KINDS.includes(kind)) return null;
  const check = (key: 'required' | 'unique' | 'multiple', label: string) => (
    <label className="check">
      <input
        type="checkbox"
        checked={draft[key]}
        onChange={(e) => onChange({ [key]: e.target.checked })}
      />
      {label}
    </label>
  );
  const input = (key: 'start' | 'atLeast' | 'atMost' | 'currency', label: string) => (
    <label className="shown-item">
      <span>{label}</span>
      <input
        className={isAmount(kind) ? 'finp num' : 'finp'}
        inputMode={isAmount(kind) && key !== 'currency' ? 'decimal' : undefined}
        maxLength={key === 'currency' ? 3 : 200}
        value={draft[key]}
        onChange={(e) =>
          onChange({ [key]: key === 'currency' ? e.target.value.toUpperCase() : e.target.value })
        }
      />
    </label>
  );
  const starts: { value: string; name: string }[] =
    kind === 'choice'
      ? optionsOf(draft).map((o) => ({ value: o, name: o }))
      : kind === 'checkbox'
        ? [{ value: 'yes', name: m.value_yes() }]
        : kind === 'date'
          ? [{ value: 'today', name: m.rule_start_today() }]
          : kind === 'person'
            ? [{ value: 'me', name: m.rule_start_me() }]
            : [];
  const problem = rulesProblem(draft);
  return (
    <div className="shown" role="group" aria-label={m.rules_group()}>
      <span className="shown-h">{m.rules_group()}</span>
      {kind === 'checkbox' ? null : check('required', m.rule_required())}
      {kind === 'text' && !draft.long ? check('unique', m.rule_unique()) : null}
      {!existing && ['choice', 'link', 'file', 'person'].includes(kind)
        ? check('multiple', m.rule_multiple())
        : null}
      {kind === 'money' ? input('currency', m.rule_currency()) : null}
      {(kind === 'text' && !draft.long) || isAmount(kind) ? input('start', m.rule_start()) : null}
      {starts.length ? (
        <label className="shown-item">
          <span>{m.rule_start()}</span>
          <select
            className="finp"
            value={starts.some((s) => s.value === draft.start) ? draft.start : ''}
            onChange={(e) => onChange({ start: e.target.value })}
          >
            <option value="">{m.rule_start_none()}</option>
            {starts.map((s) => (
              <option key={s.value} value={s.value}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {kind === 'choice' && !draft.multiple && optionsOf(draft).length > 1 ? (
        <label className="shown-item">
          <span>{m.field_done()}</span>
          <select
            className="finp"
            value={doneOption(kindField(draft, 'k')) ?? '-'}
            onChange={(e) => onChange({ done: e.target.value })}
          >
            <option value="-">{m.field_done_none()}</option>
            {optionsOf(draft).map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {isAmount(kind) ? input('atLeast', m.rule_at_least()) : null}
      {isAmount(kind) ? input('atMost', m.rule_at_most()) : null}
      {problem ? (
        <small className="ferr" role="alert">
          {problem}
        </small>
      ) : null}
    </div>
  );
}
