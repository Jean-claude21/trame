import type { ReactNode } from 'react';
import type { OptionColor, Kind } from '@/shared/data/shapes.ts';
import * as m from '@/paraglide/messages.js';
import { OptionLooks } from '@/shared/ui/ListLook.tsx';
import { type FieldDraft, optionsOf } from './draft.ts';

export const OPTION_COLORS: OptionColor[] = ['gray', 'blue', 'green', 'orange', 'red', 'violet'];

const DECIMALS = ['', '0', '1', '2', '3', '4'];

/** How the values show, per kind: never the stored value. Nothing for kinds without a choice. */
export function ShownSettings({
  draft,
  onChange,
  result,
}: Readonly<{
  draft: FieldDraft;
  onChange: (patch: Partial<FieldDraft>) => void;
  /** For a rollup, the kind of its result once known: only its settings are offered. */
  result?: Kind | undefined;
}>) {
  // A rollup shows as what it gives; a formula's result is only known once computed.
  const k = result ?? draft.kind;
  const computed = k === 'rollup' || k === 'formula';
  const parts: ReactNode[] = [];
  const select = <T extends string>(
    key: keyof FieldDraft,
    label: string,
    values: readonly T[],
    name: (v: T) => string,
  ) => (
    <label className="shown-item" key={key}>
      <span>{label}</span>
      <select
        className="finp"
        value={draft[key] as string}
        onChange={(e) => onChange({ [key]: e.target.value } as Partial<FieldDraft>)}
      >
        {values.map((v) => (
          <option key={v} value={v}>
            {name(v)}
          </option>
        ))}
      </select>
    </label>
  );
  if (k === 'text' && !draft.long)
    parts.push(
      select(
        'format',
        m.shown_format(),
        ['plain', 'email', 'phone', 'url', 'place'] as const,
        (v) =>
          ({
            plain: m.shown_format_plain,
            email: m.shown_format_email,
            phone: m.shown_format_phone,
            url: m.shown_format_url,
            place: m.shown_format_place,
          })[v](),
      ),
    );
  if (k === 'number' || k === 'money' || computed)
    parts.push(
      select('decimals', m.shown_decimals(), k === 'money' ? ['', '0', '2'] : DECIMALS, (v) =>
        v === '' ? m.shown_auto() : v,
      ),
    );
  if (k === 'number' || computed) {
    parts.push(
      select('style', m.shown_style(), ['plain', 'percent', 'bar'] as const, (v) =>
        ({ plain: m.shown_style_plain, percent: m.shown_style_percent, bar: m.shown_style_bar })[
          v
        ](),
      ),
    );
    if (draft.style === 'bar')
      parts.push(
        <label className="shown-item" key="max">
          <span>{m.shown_max()}</span>
          <input
            className="finp num"
            inputMode="decimal"
            value={draft.max}
            placeholder="100"
            onChange={(e) => onChange({ max: e.target.value.replace(/[^\d.]/g, '') })}
          />
        </label>,
      );
  }
  if (k === 'number')
    parts.push(
      <label className="shown-item" key="unit">
        <span>{m.shown_unit()}</span>
        <input
          className="finp"
          maxLength={12}
          value={draft.unit}
          placeholder={m.shown_unit_hint()}
          onChange={(e) => onChange({ unit: e.target.value })}
        />
      </label>,
    );
  if (k === 'money' || computed)
    parts.push(
      <label className="check" key="signed">
        <input
          type="checkbox"
          checked={draft.signed}
          onChange={(e) => onChange({ signed: e.target.checked })}
        />
        {m.shown_signed()}
      </label>,
    );
  if (k === 'date' || computed)
    parts.push(
      select('display', m.shown_display(), ['short', 'long', 'relative'] as const, (v) =>
        ({
          short: m.shown_display_short,
          long: m.shown_display_long,
          relative: m.shown_display_relative,
        })[v](),
      ),
    );
  if (k === 'choice') {
    const options = optionsOf(draft);
    if (options.length)
      parts.push(
        <OptionLooks
          key="looks"
          options={options}
          done={draft.done === '-' ? null : draft.done || undefined}
        >
          <span className="shown-colors">
            {options.map((o) => (
              <label key={o} className={`vopt c-${draft.colors[o] ?? 'gray'}`}>
                {o}
                <select
                  aria-label={m.shown_color_of({ option: o })}
                  value={draft.colors[o] ?? 'gray'}
                  onChange={(e) =>
                    onChange({ colors: { ...draft.colors, [o]: e.target.value as OptionColor } })
                  }
                >
                  {OPTION_COLORS.map((c) => (
                    <option key={c} value={c}>
                      {COLOR_NAME[c]()}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </span>
        </OptionLooks>,
      );
  }
  if (!parts.length) return null;
  return (
    <div className="shown" role="group" aria-label={m.shown_title()}>
      <span className="shown-h">{m.shown_title()}</span>
      {parts}
    </div>
  );
}

const COLOR_NAME: Record<OptionColor, () => string> = {
  gray: m.color_gray,
  blue: m.color_blue,
  green: m.color_green,
  orange: m.color_orange,
  red: m.color_red,
  violet: m.color_violet,
};
