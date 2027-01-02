import { type FormulaProblem, parseFormula, formulasProblem } from '@trame/contracts';
import type { Structure, Field, Kind } from '@/shared/data/shapes.ts';
import { TypeOptions } from '@/shared/ui/TypeOptions.tsx';
import * as m from '@/paraglide/messages.js';
import { type FieldDraft, alone } from './draft.ts';
import { ShownSettings } from './ShownSettings.tsx';
import { RuleSettings } from './RuleSettings.tsx';
import { RollupSettings } from './RollupSettings.tsx';

/** A formula's problem in words, as the server would refuse it (one engine, spec 029). */
export function formulaProblemText(problem: FormulaProblem): string {
  switch (problem.code) {
    case 'formula_syntax':
      return m.formula_err_syntax({ at: problem.at + 1 });
    case 'formula_unknown_field':
      return m.formula_err_unknown_field({ name: problem.name });
    case 'formula_unknown_function':
      return m.formula_err_unknown_function({ name: problem.name });
    case 'formula_arity':
      return m.formula_err_arity({ name: problem.name });
    default:
      return m.formula_err_cycle({ name: problem.name });
  }
}

/** The kind a rollup gives: a count is a number, else the kind of the field it reads. */
function rollupResult(draft: FieldDraft, structure: Structure, fields: Field[]): Kind | undefined {
  if (alone(draft.op)) return 'number';
  const [way, a = '', b = ''] = draft.source.split(':');
  const link = way === 'fwd' ? a : b;
  const source =
    way !== 'fwd'
      ? structure.types.find((t) => t.id === a)
      : structure.types.find(
          (t) =>
            t.id ===
            (
              fields.find((f) => f.key === link && f.kind === 'link') as
                { target?: string } | undefined
            )?.target,
        );
  return source?.fields.find((f) => f.key === draft.of)?.kind;
}

/** What a kind asks for besides its name, then how its values show (spec 029). */
export function FieldSettings({
  draft,
  structure,
  onChange,
  existing = false,
  fields = [],
  self,
}: Readonly<{
  draft: FieldDraft;
  structure: Structure;
  onChange: (patch: Partial<FieldDraft>) => void;
  /** A field that exists keeps the collection it points to. */
  existing?: boolean;
  /** The other fields of the collection, for rollups and formulas; none in a new collection. */
  fields?: Field[];
  /** The collection's id, to find the links pointing to it. */
  self?: string;
}>) {
  return (
    <>
      <KindSettings
        draft={draft}
        structure={structure}
        onChange={onChange}
        existing={existing}
        fields={fields}
        {...(self ? { self } : {})}
      />
      <ShownSettings
        draft={draft}
        onChange={onChange}
        result={draft.kind === 'rollup' ? rollupResult(draft, structure, fields) : undefined}
      />
      <RuleSettings draft={draft} onChange={onChange} existing={existing} />
    </>
  );
}

function KindSettings({
  draft,
  structure,
  onChange,
  existing,
  fields,
  self,
}: Readonly<{
  draft: FieldDraft;
  structure: Structure;
  onChange: (patch: Partial<FieldDraft>) => void;
  existing: boolean;
  fields: Field[];
  self?: string;
}>) {
  const check = (key: 'deadline' | 'time' | 'end' | 'long', label: string) => (
    <label className="check" key={key}>
      <input
        type="checkbox"
        checked={draft[key]}
        onChange={(e) => onChange({ [key]: e.target.checked })}
      />
      {label}
    </label>
  );
  switch (draft.kind) {
    case 'choice':
      return (
        <input
          className="finp"
          value={draft.options}
          placeholder={m.field_options()}
          aria-label={m.field_options()}
          onChange={(e) => onChange({ options: e.target.value })}
        />
      );
    case 'date':
      return (
        <span className="checks">
          {check('deadline', m.field_deadline())}
          {check('time', m.field_time())}
          {check('end', m.field_end())}
        </span>
      );
    case 'text':
      return check('long', m.field_long());
    case 'link':
      return existing ? null : (
        <select
          className="finp"
          aria-label={m.field_target()}
          value={draft.target}
          onChange={(e) => onChange({ target: e.target.value })}
        >
          <option value="">{m.field_target()}</option>
          <TypeOptions structure={structure} types={structure.types} />
        </select>
      );
    case 'rollup':
      return (
        <RollupSettings
          draft={draft}
          structure={structure}
          onChange={onChange}
          fields={fields}
          {...(self ? { self } : {})}
        />
      );
    case 'formula':
      return <FormulaSettings draft={draft} onChange={onChange} fields={fields} />;
    default:
      return null;
  }
}

/** A formula: the expression, the fields to insert by a tap, and what is wrong, live. */
function FormulaSettings({
  draft,
  onChange,
  fields,
}: Readonly<{
  draft: FieldDraft;
  onChange: (patch: Partial<FieldDraft>) => void;
  fields: Field[];
}>) {
  const usable = fields.filter(
    (f) =>
      f.kind !== 'file' &&
      f.kind !== 'link' &&
      f.kind !== 'person' &&
      !(f.kind === 'text' && f.long),
  );
  const problem = draft.expr.trim()
    ? (() => {
        const parsed = parseFormula(draft.expr);
        if ('problem' in parsed) return parsed.problem;
        const all = [
          ...usable.map((f) => ({
            key: f.key,
            kind: f.kind,
            ...('expr' in f ? { expr: f.expr } : {}),
          })),
          { key: '__draft', kind: 'formula', expr: draft.expr },
        ];
        return formulasProblem(all);
      })()
    : null;
  return (
    <span className="formula-edit">
      <input
        className={`finp mono${problem ? ' bad' : ''}`}
        value={draft.expr}
        placeholder={m.formula_placeholder()}
        aria-label={m.kind_formula()}
        aria-invalid={Boolean(problem)}
        spellCheck={false}
        onChange={(e) => onChange({ expr: e.target.value })}
      />
      <span className="chips" aria-label={m.formula_fields()}>
        {usable.map((f) => (
          <button
            key={f.key}
            type="button"
            className="chip"
            title={f.key}
            onClick={() =>
              onChange({ expr: `${draft.expr}${/[^\s(]$/.test(draft.expr) ? ' ' : ''}${f.key}` })
            }
          >
            {f.label}
          </button>
        ))}
      </span>
      <small className={problem ? 'ferr' : 'muted fhint'} role={problem ? 'alert' : undefined}>
        {problem ? formulaProblemText(problem) : m.formula_help()}
      </small>
    </span>
  );
}
