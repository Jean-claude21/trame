import { useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { addUp, centsIn } from '@trame/contracts';
import { call } from '@/shared/data/api.ts';
import type { Entry, Field, Type, Value } from '@/shared/data/shapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { formatAmount, formatNumber } from '@/shared/words/format.ts';
import { FileField, useDrop } from '@/features/files/index.ts';
import type { LinkedGroup } from './LinkedHere.tsx';
import * as m from '@/paraglide/messages.js';

type PartsLink = Extract<Field, { kind: 'link' }> & {
  parts: NonNullable<Extract<Field, { kind: 'link' }>['parts']>;
};
/** The list whose entries are the parts of this one's, and the link that says so (spec 140). */
export function partsOf(types: Type[], typeId: string): { list: Type; link: PartsLink } | null {
  for (const list of types)
    for (const f of list.fields)
      if (f.kind === 'link' && f.target === typeId && f.parts)
        return { list, link: f as PartsLink };
  return null;
}

/** An id that sorts by the time it was made, then by rank: the lines of a receipt keep their order. */
function orderedId(rank: number) {
  const time = Date.now().toString(16).padStart(12, '0');
  const end = crypto.randomUUID().slice(19);
  return `${time.slice(0, 8)}-${time.slice(8)}-7${rank.toString(16).padStart(3, '0')}-${end}`;
}
const said = (cents: number) => (cents / 100).toFixed(2);

/** What an amount is made of (spec 140): its receipt, line by line, and whether they add up. */
export function PartsPaper({
  entry,
  type,
  list,
  link,
  group,
  writes,
  onDone,
}: Readonly<{
  entry: Entry;
  type: Type;
  list: Type;
  link: PartsLink;
  group: LinkedGroup | undefined;
  writes: boolean;
  onDone: () => void;
}>) {
  const { space, submit, toast } = useConsole();
  const navigate = useNavigate();
  const [reading, setReading] = useState(false);
  const [adding, setAdding] = useState(false);
  const { of, total, size, from } = link.parts;
  const figure = list.fields.find((f) => f.key === of);
  const files = type.fields.find((f) => f.key === from && f.kind === 'file');
  const held = files && entry.values[files.key];
  const photo = Array.isArray(held) ? (held as unknown as { file: string }[]).at(-1) : undefined;
  const rows = [...(group?.entries ?? [])].sort((a, b) => a.id.localeCompare(b.id));
  const whole = entry.values[total];
  const currency =
    typeof whole === 'object' && 'currency' in whole ? String(whole.currency) : undefined;
  const sum = (n: number) =>
    currency ? formatAmount({ amount: n.toFixed(2), currency }) : formatNumber(n);
  const valueOf = (cents: number): Value =>
    figure?.kind === 'money'
      ? { amount: said(cents), currency: currency ?? figure.currency }
      : cents / 100;
  const made = addUp(rows.map((r) => r.values[of]), whole); // prettier-ignore

  async function write(ops: unknown[], words: string) {
    const change = await submit({ ops }, words);
    if (change) onDone();
    return change;
  }
  /** `alone`: right after the photo, nobody asked; what is not read is then not complained about. */
  async function read(file: string, alone: boolean) {
    setReading(true);
    try {
      const { parts } = await call<{ parts: { name: string; size: string; amount: number }[] }>(
        'POST',
        `/v1/spaces/${space.id}/files/${file}/parts${alone ? '?alone=1' : ''}`,
      );
      if (!parts.length) {
        if (!alone) toast(m.parts_unread(), { refused: true });
        return;
      }
      await write(
        parts.map((p, i) => ({
          op: 'entry.create',
          type: list.id,
          id: orderedId(i),
          values: {
            title: p.name,
            [of]: valueOf(Math.round(p.amount * 100)),
            ...(size && p.size ? { [size]: p.size } : {}),
            [link.key]: entry.id,
          },
        })),
        m.parts_read({ count: parts.length }),
      );
    } catch (error) {
      if (!alone) toast(failure(error), { refused: true });
    } finally {
      setReading(false);
    }
  }
  const keep = async (ops: unknown[], name: string, file?: string) => {
    if (!files) return;
    const change = await write(ops, m.toast_file_added({ name }));
    const id = file ?? change?.effects.find((e) => e.kind === 'file.added')?.id;
    if (id && !rows.length) await read(id, true);
  };
  const put = (ref: object) => ({
    op: 'entry.update',
    entry: entry.id,
    values: { [files?.key ?? '']: [ref] },
  });
  const drop = useDrop({
    app: type.appId ?? undefined,
    accept: 'image/*,application/pdf',
    onUpload: (upload, name) =>
      void keep([{ op: 'file.add', upload }, put({ fileOp: 0, role: '' })], name),
    onDuplicate: (file, name) => void keep([put({ file, role: '' })], name, file),
  });

  if (!rows.length && !writes && !photo) return null;
  return (
    <section className="receipt" aria-label={files?.label ?? list.name}>
      <h3>{files?.label ?? list.name}</h3>
      {rows.length || adding ? (
        <div className="paper">
          <table>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <button
                      type="button"
                      className="nm"
                      onClick={() =>
                        void navigate({
                          to: '.',
                          search: (p: Record<string, unknown>) => ({ ...p, e: r.id }),
                        })
                      }
                    >
                      {r.title || m.entry_untitled()}
                    </button>
                    {size && r.values[size] ? <small>{String(r.values[size])}</small> : null}
                  </td>
                  <td>
                    <Price
                      key={String(centsIn(r.values[of]))}
                      cents={centsIn(r.values[of])}
                      label={m.parts_price({ name: r.title })}
                      locked={!writes}
                      onSay={(cents) =>
                        void write(
                          [{ op: 'entry.update', entry: r.id, values: { [of]: valueOf(cents) } }],
                          m.toast_entry_saved(),
                        )
                      }
                    />
                  </td>
                  {writes ? (
                    <td>
                      <button
                        type="button"
                        className="iconbtn"
                        aria-label={m.parts_remove({ name: r.title })}
                        title={m.parts_remove({ name: r.title })}
                        onClick={() =>
                          void write([{ op: 'entry.delete', entry: r.id }], m.toast_entry_deleted())
                        }
                      >
                        <Icon name="i-x" />
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
              {rows.length ? (
                <tr className="tot">
                  <td>{m.parts_sum()}</td>
                  <td>{sum(made.sum)}</td>
                  {writes ? <td /> : null}
                </tr>
              ) : null}
            </tbody>
          </table>
          {writes ? (
            <NewPart
              onAdd={(title, cents) =>
                write(
                  [
                    {
                      op: 'entry.create',
                      type: list.id,
                      id: orderedId(0),
                      values: { title, [of]: valueOf(cents), [link.key]: entry.id },
                    },
                  ],
                  m.linked_added({ title }),
                )
              }
            />
          ) : null}
        </div>
      ) : null}
      {rows.length && made.gap !== null ? (
        <p className={`chk${made.gap ? ' no' : ''}`} role="status">
          <Icon name={made.gap ? 'i-alert' : 'i-check'} />
          <span>
            {!made.gap
              ? m.parts_whole({ count: rows.length, sum: sum(made.sum) })
              : made.gap > 0
                ? m.parts_short({ sum: sum(made.sum), gap: sum(made.gap) })
                : m.parts_over({ sum: sum(made.sum), gap: sum(-made.gap) })}
          </span>
        </p>
      ) : null}
      {reading ? (
        <p className="muted" role="status">
          {m.parts_reading()}
        </p>
      ) : writes && !rows.length ? (
        <div className="acts">
          {photo ? (
            <button className="btn" type="button" onClick={() => void read(photo.file, false)}>
              <Icon name="i-photo" />
              {m.parts_read_do()}
            </button>
          ) : files ? (
            <button className="btn" type="button" disabled={drop.busy} onClick={drop.pick}>
              <Icon name="i-camera" />
              {drop.busy ? m.files_dropping() : m.parts_photo()}
            </button>
          ) : null}
          {adding ? null : (
            <button className="btn ghost" type="button" onClick={() => setAdding(true)}>
              {m.parts_by_hand()}
            </button>
          )}
        </div>
      ) : null}
      {drop.picker}
      {files && photo ? (
        <FileField field={files} entry={entry} writes={writes} onChanged={onDone} bare />
      ) : null}
    </section>
  );
}

/** A price changed where it stands, written when left. */
function Price({
  cents,
  label,
  locked,
  onSay,
}: Readonly<{
  cents: number | null;
  label: string;
  locked: boolean;
  onSay: (cents: number) => void;
}>) {
  const shown = cents === null ? '' : formatNumber(cents / 100, { decimals: 2 });
  const [text, setText] = useState(shown);
  function leave() {
    const next = typed(text);
    if (next === null) setText(shown);
    else if (next !== cents) onSay(next);
  }
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      value={text}
      readOnly={locked}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setText(e.target.value)}
      onBlur={leave}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  );
}
/** « 3,20 », « 3.20 » or « 1 234,50 », in cents; null when it is no figure. */
function typed(text: string): number | null {
  const plain = text.replace(/[^\d,.-]/g, '').replace(/[.,](?=.*[.,])/g, '').replace(',', '.'); // prettier-ignore
  return /\d/.test(plain) ? centsIn(plain) : null;
}

function NewPart({
  onAdd,
}: Readonly<{ onAdd: (title: string, cents: number) => Promise<unknown> }>) {
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const cents = typed(price);
  async function add(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || cents === null) return;
    if (await onAdd(title.trim(), cents)) {
      setTitle('');
      setPrice('');
    }
  }
  return (
    <form className="new" onSubmit={add}>
      <input
        aria-label={m.parts_add()}
        placeholder={m.parts_add()}
        maxLength={200}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <input
        aria-label={m.parts_new_price()}
        placeholder={formatNumber(0, { decimals: 2 })}
        inputMode="decimal"
        value={price}
        onChange={(e) => setPrice(e.target.value)}
      />
      <button
        className="iconbtn"
        type="submit"
        aria-label={m.add()}
        title={m.add()}
        disabled={!title.trim() || cents === null}
      >
        <Icon name="i-plus" />
      </button>
    </form>
  );
}
