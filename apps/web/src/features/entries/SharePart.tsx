import { useState, type FormEvent } from 'react';
import { Icon } from '@trame/design';
import { sharedWith, shareOf } from '@trame/contracts';
import type { Entry, Field, Type, Value } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { formatAmount, formatNumber, longDay } from '@/shared/words/format.ts';
import { iso } from '@/shared/words/time.ts';
import * as m from '@/paraglide/messages.js';

type Choice = Extract<Field, { kind: 'choice' }>;
type SplitField = Choice & { split: NonNullable<Choice['split']> };
export const splitOf = (fields: Field[]) =>
  (fields.find((f) => f.kind === 'choice' && f.split) as SplitField | undefined) ?? null;

/** Who an amount is shared with (spec 140): theirs alone, or in equal parts with someone. */
export function SharePart({
  entry,
  type,
  field,
  writes,
  onDone,
}: Readonly<{
  entry: Entry;
  type: Type;
  field: SplitField;
  writes: boolean;
  onDone: () => void;
}>) {
  const { submit } = useConsole();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const { of, settled } = field.split;
  const names = sharedWith(entry.values[field.key]);
  const held = entry.values[of];
  const each = shareOf(held, names.length);
  const over = settled ? entry.values[settled] : undefined;
  const people = [...new Set([...field.options, ...names])];
  if (!writes && !names.length) return null;

  const op = (values: Record<string, Value | null>) => ({
    op: 'entry.update',
    entry: entry.id,
    values,
  });
  async function write(ops: unknown[], words: string) {
    const change = await submit({ ops }, words);
    if (change) onDone();
    return change;
  }
  const choose = (who: string | null) =>
    write(
      [
        op({
          [field.key]: who && field.multiple ? [who] : who,
          ...(settled && over ? { [settled]: null } : {}),
        }),
      ],
      who ? m.share_with_done({ name: who }) : m.share_mine_done(),
    );
  async function meet(e: FormEvent) {
    e.preventDefault();
    const who = name.trim();
    if (!who) return;
    const known = people.find((p) => p.toLowerCase() === who.toLowerCase());
    const fields = type.fields.map((f) =>
      f.key === field.key ? { ...field, options: [...field.options, who] } : f,
    );
    const done = known
      ? await choose(known)
      : await write(
          [{ op: 'type.update', type: type.id, values: { fields } }, op({ [field.key]: field.multiple ? [who] : who })], // prettier-ignore
          m.share_with_done({ name: who }),
        );
    if (!done) return;
    setNaming(false);
    setName('');
  }
  const sum =
    held && typeof held === 'object' && 'currency' in held
      ? formatAmount({ amount: each.toFixed(2), currency: String(held.currency) })
      : formatNumber(each);
  return (
    <section className="half">
      <h3>{m.share_part()}</h3>
      <div className="who" role="group" aria-label={m.share_part()}>
        <button
          type="button"
          disabled={!writes}
          aria-pressed={!names.length}
          onClick={() => names.length && void choose(null)}
        >
          {m.share_mine()}
        </button>
        {people.map((p) => (
          <button
            key={p}
            type="button"
            disabled={!writes}
            aria-pressed={names.includes(p)}
            onClick={() => !(names.length === 1 && names[0] === p) && void choose(p)}
          >
            {m.share_with({ name: p })}
          </button>
        ))}
        {writes && !naming ? (
          <button type="button" onClick={() => setNaming(true)}>
            <Icon name="i-plus" />
            {people.length ? <span className="sr">{m.share_someone()}</span> : m.share_someone()}
          </button>
        ) : null}
      </div>
      {naming ? (
        <form className="meet" onSubmit={meet}>
          <input
            className="finp"
            autoFocus
            maxLength={60}
            value={name}
            aria-label={m.share_name()}
            placeholder={m.share_name()}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), setNaming(false))}
          />
          <button className="btn" type="submit" disabled={!name.trim()}>
            {m.share_do()}
          </button>
        </form>
      ) : null}
      {names.length ? (
        <p className="muted">
          {m.share_each({ sum })}
          {typeof over === 'string' ? `, ${m.share_settled_on({ day: longDay(over) })}` : ''}
          {writes && settled ? (
            <button
              type="button"
              className="btn sm ghost"
              onClick={() =>
                void write(
                  [op({ [settled]: over ? null : iso(new Date()) })],
                  over ? m.toast_entry_saved() : m.owed_done(),
                )
              }
            >
              {over ? m.share_not_settled() : m.owed_do()}
            </button>
          ) : null}
        </p>
      ) : null}
    </section>
  );
}
