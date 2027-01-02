import { useState } from 'react';
import { BRANDS, Icon } from '@trame/design';
import { addUp } from '@trame/contracts';
import { useKnown } from '@/shared/data/known.ts';
import { sourceName } from '@/shared/data/sources.ts';
import type { Entry, Type } from '@/shared/data/shapes.ts';
import { formatAmount } from '@/shared/words/format.ts';
import * as m from '@/paraglide/messages.js';

/** The options of a choice, one touch each (spec 141): only those that hold something. */
export function useChips(type: Type, entries: Entry[], key: string | undefined) {
  const [chosen, setChosen] = useState<string | null>(null);
  const field = type.fields.find((f) => f.key === key);
  if (field?.kind !== 'choice') return { kept: entries, chips: null };
  const has = (e: Entry, option: string) => {
    const held: unknown = e.values[field.key];
    return Array.isArray(held) ? held.includes(option) : held === option;
  };
  const options = field.options.filter((o) => entries.some((e) => has(e, o)));
  const now = chosen !== null && options.includes(chosen) ? chosen : null;
  const kept = now === null ? entries : entries.filter((e) => has(e, now));
  const money = type.fields.find((f) => f.kind === 'money');
  const held: unknown[] = money ? kept.map((e) => e.values[money.key]).filter(Boolean) : [];
  const currencies = new Set(held.map((v) => (v as { currency?: string }).currency));
  const [currency] = currencies;
  const chips = options.length ? (
    <div className="chips-in">
      <div className="fil" role="group" aria-label={field.label}>
        {[null, ...options].map((o) => (
          <button key={o ?? ''} type="button" aria-pressed={o === now} onClick={() => setChosen(o)}>
            {o ?? m.chips_all()}
          </button>
        ))}
      </div>
      <p className="lede" role="status">
        {m.entries_count({ count: kept.length })}
        {currency && currencies.size === 1 ? (
          <>
            , <b>{formatAmount({ amount: addUp(held, null).sum.toFixed(2), currency })}</b>
          </>
        ) : null}
      </p>
    </div>
  ) : null;
  return { kept, chips };
}

/** Where each entry comes from: the tool that knows it, the file it holds, or the person's own hand. */
export function useOrigins(type: Type, on: boolean) {
  const known = useKnown(type.id, on);
  if (!on) return undefined;
  const ids = new Set(known?.entries);
  const files = type.fields.find((f) => f.kind === 'file');
  return {
    label: m.came_title(),
    of: (e: Entry) => {
      const file = files && e.values[files.key];
      const from = [
        known && ids.has(e.id)
          ? { icon: BRANDS[known.tool]?.icon ?? ('i-plug' as const), name: sourceName(known.tool) }
          : { icon: 'i-pen' as const, name: m.origin_noted() },
        ...(files && Array.isArray(file) && file.length
          ? [{ icon: 'i-photo' as const, name: files.label }]
          : []),
      ];
      return (
        <span className="pr">
          {from.map((f) => (
            <Icon key={f.name} name={f.icon} />
          ))}
          <span>
            {from.map((f, i) => (i ? f.name.toLowerCase() : f.name)).join(` ${m.and()} `)}
          </span>
        </span>
      );
    },
  };
}
