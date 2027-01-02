import type { IconName } from '@trame/design';
import type { Kind } from '@/shared/data/shapes.ts';
import * as m from '@/paraglide/messages.js';
import type { FieldDraft } from './draft.ts';

export const KIND_NAME: Record<Kind, () => string> = {
  text: m.kind_text,
  date: m.kind_date,
  money: m.kind_money,
  number: m.kind_number,
  choice: m.kind_choice,
  checkbox: m.kind_checkbox,
  file: m.kind_file,
  link: m.kind_link,
  person: m.kind_person,
  rollup: m.kind_rollup,
  formula: m.kind_formula,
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
  person: 'i-users',
  rollup: 'i-merge',
  formula: 'i-pen',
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
  'person',
];

/** Texts that open, offered by their own name beside the kinds (spec 087). */
const TEXTS = { 'text:url': m.shown_format_url, 'text:place': m.shown_format_place } as const;

/** The kinds a new field may have, in a list to choose from. */
export function KindSelect({
  draft,
  computed = false,
  onChange,
}: Readonly<{
  draft: FieldDraft;
  /** With those Trame computes. */
  computed?: boolean;
  onChange: (patch: Partial<FieldDraft>) => void;
}>) {
  const opens = `text:${draft.format}`;
  return (
    <select
      className="finp"
      aria-label={m.field_kind()}
      value={draft.kind === 'text' && !draft.long && opens in TEXTS ? opens : draft.kind}
      onChange={(e) => {
        const [kind, format = 'plain'] = e.target.value.split(':');
        onChange({
          kind: kind as Kind,
          format: format as FieldDraft['format'],
          ...(format === 'plain' ? {} : { long: false }),
        });
      }}
    >
      {[...NEW_KINDS, ...(computed ? COMPUTED_KINDS : [])].flatMap((k) => [
        <option key={k} value={k}>
          {KIND_NAME[k]()}
        </option>,
        ...(k === 'text'
          ? Object.entries(TEXTS).map(([value, name]) => (
              <option key={value} value={value}>
                {name()}
              </option>
            ))
          : []),
      ])}
    </select>
  );
}

/** Kinds computed by Trame (spec 029): offered where the collection exists, in its structure. */
export const COMPUTED_KINDS: Kind[] = ['rollup', 'formula'];
