import { useState } from 'react';
import { Icon } from '@trame/design';
import type { Entry, Field } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { EntryForm } from './EntryForm.tsx';
import { formatValue, isNumeric } from '@/shared/words/format.ts';
import * as m from '@/paraglide/messages.js';

/**
 * Values read or deduced, each with where it comes from (spec 026): the person says it is right, in
 * one Change that keeps the source, or corrects it, which makes it their own word.
 */
export function Unsure({
  entry,
  fields,
  writes,
  onDone,
}: Readonly<{ entry: Entry; fields: Field[]; writes: boolean; onDone: () => void }>) {
  const { structure, submit } = useConsole();
  const [fixing, setFixing] = useState<string | null>(null);
  async function confirm(keys: string[]) {
    const change = await submit(
      { ops: [{ op: 'entry.confirm', entry: entry.id, keys }] },
      m.toast_confirmed({ count: keys.length }),
    );
    if (change) onDone();
  }
  async function fix(patch: Record<string, unknown>) {
    if (!Object.keys(patch).length) return setFixing(null);
    const change = await submit(
      { ops: [{ op: 'entry.update', entry: entry.id, values: patch }] },
      m.toast_corrected(),
    );
    if (change) {
      setFixing(null);
      onDone();
    }
  }
  return (
    <div className="unsure">
      <div className="sh-sec">
        <Icon name="i-eye" />
        {m.unsure_title({ count: fields.length })}
        <span className="sp" />
        {writes && fields.length > 1 ? (
          <button
            className="btn sm ghost"
            type="button"
            onClick={() => void confirm(fields.map((f) => f.key))}
          >
            {m.unsure_all()}
          </button>
        ) : null}
      </div>
      {fields.map((f) => {
        const how = entry.provenance[f.key]!;
        return fixing === f.key ? (
          <EntryForm
            key={f.key}
            fields={[f]}
            initial={entry.values}
            submitLabel={m.unsure_fix_save()}
            onSubmit={fix}
            onCancel={() => setFixing(null)}
          />
        ) : (
          <div key={f.key} className="unsure-it">
            <div className="body">
              <span className="lbl">{f.label}</span>
              <b className={isNumeric(f) ? 'num' : ''}>
                {formatValue(f, entry.values[f.key], structure.people)}
              </b>
              <small>
                {how.how === 'read'
                  ? how.from
                    ? m.prov_read_from({ source: how.from })
                    : m.prov_read()
                  : m.prov_deduced()}
                {how.quote ? ` · « ${how.quote} »` : ''}
              </small>
            </div>
            {writes ? (
              <div className="acts">
                <button className="btn sm" type="button" onClick={() => void confirm([f.key])}>
                  <Icon name="i-check" />
                  {m.unsure_ok()}
                </button>
                <button className="btn sm ghost" type="button" onClick={() => setFixing(f.key)}>
                  <Icon name="i-pen" />
                  {m.unsure_fix()}
                </button>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
