import { useEffect, useRef, useState } from 'react';
import type { Entry, Field } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { FieldInput, toPatch } from './FieldInput.tsx';
import * as m from '@/paraglide/messages.js';

/** Kinds chosen with one gesture: the choice itself is the save. */
const instant = (f: Field) =>
  ['choice', 'link', 'person'].includes(f.kind) && !('multiple' in f && f.multiple);

/** The input laid over a cell. It stays open, with what was typed, when the write is refused. */
export function CellEditor({
  entry,
  field,
  onClose,
}: Readonly<{ entry: Entry; field: Field; onClose: (refocus: boolean) => void }>) {
  const { submit } = useConsole();
  const [value, setValue] = useState<unknown>(entry.values[field.key]);
  const box = useRef<HTMLDivElement>(null);
  const sending = useRef(false);
  useEffect(() => {
    const input = box.current?.querySelector<HTMLElement>('input, select, textarea');
    input?.focus();
    if (input instanceof HTMLInputElement && input.type === 'text') input.select();
  }, []);
  async function save(next: unknown, refocus: boolean) {
    if (sending.current) return;
    const patch = toPatch([field], { [field.key]: next }, entry.values);
    if (!Object.keys(patch).length) return onClose(refocus);
    sending.current = true;
    const change = await submit(
      { ops: [{ op: 'entry.update', entry: entry.id, values: patch }] },
      m.toast_entry_saved(),
    );
    sending.current = false;
    if (change) onClose(refocus);
    else box.current?.querySelector<HTMLElement>('input, select, textarea')?.focus();
  }
  return (
    <div
      ref={box}
      className="cell-ed"
      role="group"
      aria-label={field.label}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          sending.current = true;
          onClose(true);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          void save(value, true);
        }
      }}
      onBlur={(e) => {
        if (!box.current?.contains(e.relatedTarget)) void save(value, false);
      }}
    >
      <FieldInput
        plain
        field={field}
        value={value}
        onChange={(v) => {
          setValue(v);
          if (instant(field)) void save(v, true);
        }}
      />
    </div>
  );
}
