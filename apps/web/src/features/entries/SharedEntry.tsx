import { Fragment, useState } from 'react';
import { Icon } from '@trame/design';
import { isComputed, type Entry } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { SheetHead } from '@/shared/ui/SheetHead.tsx';
import { EntryForm } from './EntryForm.tsx';
import { FileBox } from '@/features/files/index.ts';
import { titleOf, typeById } from '@/shared/words/format.ts';
import { isNamed, linkText } from '@/shared/words/table.ts';
import { LongText } from '@/features/writing/index.ts';
import { ValueView } from '@/features/fields/index.ts';
import * as m from '@/paraglide/messages.js';

const filesOf = (value: unknown): string[] =>
  (Array.isArray(value) ? value : []).map((r: unknown) =>
    typeof r === 'string' ? r : (r as { file: string }).file,
  );

/** What is shown of an entry, and its correction when the person may. */
function Values({
  entry,
  editing,
  onDone,
}: Readonly<{ entry: Entry; editing: boolean; onDone: () => void }>) {
  const { space, structure, files, submit } = useConsole();
  const part = space.shared!;
  const fields = typeById(structure, entry.typeId)?.fields ?? [];
  const names = {
    ...part.names,
    ...Object.fromEntries(structure.people.map((p) => [p.id, p.name])),
  };
  const long = fields.filter((f) => f.kind === 'text' && f.long && entry.values[f.key]);
  const papers = fields.filter((f) => f.kind === 'file');
  if (editing)
    return (
      <EntryForm
        fields={fields}
        initial={entry.values}
        submitLabel={m.save()}
        onCancel={onDone}
        onSubmit={async (values) => {
          if (!Object.keys(values).length) return onDone();
          const ops = [{ op: 'entry.update', entry: entry.id, values }];
          if (await submit({ ops }, m.toast_entry_saved())) onDone();
        }}
      />
    );
  return (
    <>
      <div className="props">
        {fields
          .filter((f) => !(f.kind === 'text' && f.long) && f.kind !== 'file')
          .map((f) => (
            <Fragment key={f.key}>
              <div className="k">{f.label}</div>
              <div className="v">
                {entry.values[f.key] === undefined && f.kind !== 'checkbox' ? (
                  <span className="muted">—</span>
                ) : isNamed(f) ? (
                  linkText(f, entry.values[f.key], names)
                ) : (
                  <ValueView field={f} value={entry.values[f.key]} />
                )}
                {isComputed(f) ? <small className="how-c">{m.how_computed()}</small> : null}
              </div>
            </Fragment>
          ))}
      </div>
      {long.map((f) => (
        <div key={f.key} className="long-block">
          <div className="sh-sec">{f.label}</div>
          <div className="longtxt">
            <LongText text={String(entry.values[f.key])} />
          </div>
        </div>
      ))}
      {papers.map((f) => {
        const held = files.filter((file) => filesOf(entry.values[f.key]).includes(file.id));
        return (
          <div key={f.key}>
            <div className="sh-sec">{f.label}</div>
            {held.length ? (
              held.map((file) => <FileBox key={file.id} file={file} />)
            ) : (
              <p className="muted">—</p>
            )}
          </div>
        );
      })}
    </>
  );
}

function EditButton({ onClick }: Readonly<{ onClick: () => void }>) {
  return (
    <button className="btn sm ghost" type="button" onClick={onClick}>
      <Icon name="i-pen" />
      {m.edit()}
    </button>
  );
}

/** The sheet of an entry of a shared part. */
export function SharedEntrySheet({ id }: Readonly<{ id: string }>) {
  const { space } = useConsole();
  const [editing, setEditing] = useState(false);
  const entry = space.shared!.entries.find((e) => e.id === id);
  if (!entry)
    return (
      <aside className="sheet on">
        <SheetHead title={m.entry_title()} />
        <div className="sh-b">
          <p className="muted">{m.shared_entry_gone()}</p>
        </div>
      </aside>
    );
  return (
    <aside className="sheet on" aria-label={titleOf(entry)}>
      <SheetHead title={titleOf(entry)}>
        {space.role === 'edit' && !editing ? <EditButton onClick={() => setEditing(true)} /> : null}
      </SheetHead>
      <div className="sh-b">
        <Values entry={entry} editing={editing} onDone={() => setEditing(false)} />
      </div>
    </aside>
  );
}

/** An entry shared on its own: the page is that entry. */
export function SharedEntryPage() {
  const { space } = useConsole();
  const [editing, setEditing] = useState(false);
  const entry = space.shared!.entries[0];
  if (!entry) return <div className="empty big">{m.shared_entry_gone()}</div>;
  return (
    <>
      <div className="ph">
        <h1>{titleOf(entry)}</h1>
        <div className="sp" />
        {space.role === 'edit' && !editing ? <EditButton onClick={() => setEditing(true)} /> : null}
      </div>
      <div className="pb">
        <section className="blk pad shared-one">
          <Values entry={entry} editing={editing} onDone={() => setEditing(false)} />
        </section>
      </div>
    </>
  );
}
