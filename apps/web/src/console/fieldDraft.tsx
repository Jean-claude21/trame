import type { IconName } from '@trame/design';
import type { Field, Kind, Structure } from './api.ts';
import * as m from '@/paraglide/messages.js';

/**
 * A field being written, before it exists: the same draft and the same settings in « Nouvelle app
 * ou collection » and in the structure editor (spec 022), so every kind is offered in both.
 */
export interface FieldDraft {
  label: string;
  kind: Kind;
  /** Choice: options, separated by commas. */
  options: string;
  /** Date: a deadline, with its hour, with an end. */
  deadline: boolean;
  time: boolean;
  end: boolean;
  /** Text: a long text, read as Markdown. */
  long: boolean;
  /** Link: the collection it points to. */
  target: string;
}

export const EMPTY_DRAFT: FieldDraft = {
  label: '',
  kind: 'text',
  options: '',
  deadline: false,
  time: false,
  end: false,
  long: false,
  target: '',
};

export const KIND_NAME: Record<Kind, () => string> = {
  text: m.kind_text,
  date: m.kind_date,
  money: m.kind_money,
  number: m.kind_number,
  choice: m.kind_choice,
  checkbox: m.kind_checkbox,
  file: m.kind_file,
  link: m.kind_link,
};

export const KIND_ICON: Record<Kind, IconName> = {
  text: 'i-note',
  date: 'i-cal',
  money: 'i-wallet',
  number: 'i-note',
  choice: 'i-group',
  checkbox: 'i-check',
  file: 'i-file',
  link: 'i-link',
};

/** Every kind a field can be created with. */
export const NEW_KINDS: Kind[] = [
  'text',
  'date',
  'money',
  'number',
  'choice',
  'checkbox',
  'file',
  'link',
];

const optionsOf = (draft: FieldDraft) => [
  ...new Set(
    draft.options
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
  ),
];

/** Whether the draft says enough to become a field. */
export const draftReady = (draft: FieldDraft) =>
  Boolean(draft.label.trim()) &&
  (draft.kind !== 'choice' || optionsOf(draft).length > 0) &&
  (draft.kind !== 'link' || Boolean(draft.target));

/** The field a draft describes, under a key already chosen. */
export function buildField(draft: FieldDraft, key: string): Field {
  const label = draft.label.trim();
  switch (draft.kind) {
    case 'choice':
      return { key, label, kind: 'choice', options: optionsOf(draft), multiple: false };
    case 'date':
      return {
        key,
        label,
        kind: 'date',
        deadline: draft.deadline,
        time: draft.time,
        end: draft.end,
      };
    case 'money':
      return { key, label, kind: 'money', currency: 'EUR' };
    case 'number':
      return { key, label, kind: 'number' };
    case 'checkbox':
      return { key, label, kind: 'checkbox' };
    case 'file':
      return { key, label, kind: 'file', multiple: true };
    case 'link':
      return { key, label, kind: 'link', target: draft.target, multiple: false };
    default:
      return { key, label, kind: 'text', long: draft.long, unique: false };
  }
}

/** The draft of a field that exists, to change its name and its settings. */
export function draftOf(field: Field): FieldDraft {
  return {
    ...EMPTY_DRAFT,
    label: field.label,
    kind: field.kind,
    options: field.kind === 'choice' ? field.options.join(', ') : '',
    deadline: field.kind === 'date' && field.deadline,
    time: field.kind === 'date' && Boolean(field.time),
    end: field.kind === 'date' && Boolean(field.end),
    long: field.kind === 'text' && field.long,
    target: field.kind === 'link' ? field.target : '',
  };
}

/** A field changed by a draft: its key, kind and other settings stay. */
export function changedField(field: Field, draft: FieldDraft): Field {
  const next = buildField({ ...draft, kind: field.kind }, field.key);
  if (field.kind === 'link') return { ...field, label: next.label };
  return { ...field, ...next } as Field;
}

/** What a kind asks for besides its name; nothing for the others. */
export function FieldSettings({
  draft,
  structure,
  onChange,
  existing = false,
}: Readonly<{
  draft: FieldDraft;
  structure: Structure;
  onChange: (patch: Partial<FieldDraft>) => void;
  /** A field that exists keeps the collection it points to. */
  existing?: boolean;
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
          {structure.types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      );
    default:
      return null;
  }
}
