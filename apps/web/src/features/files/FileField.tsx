import { useState, type FormEvent } from 'react';
import { Icon } from '@trame/design';
import type { Entry, Field } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { FileBox, useDrop } from './FilesView.tsx';
import { typeById } from '@/shared/words/format.ts';
import * as m from '@/paraglide/messages.js';

type FileRef = { file: string; role: string };
const refsOf = (value: unknown): FileRef[] =>
  (Array.isArray(value) ? value : []).map((r: unknown) =>
    typeof r === 'string' ? { file: r, role: '' } : (r as FileRef),
  );

/**
 * A file field of a record (mockup « Ajouter le fichier » / « Choisir dans Trame »). A drop files
 * the original and links it in one Change; removing a link leaves the file in Trame and the Drive.
 */
export function FileField({
  field,
  entry,
  writes,
  onChanged,
  bare,
}: Readonly<{
  field: Field;
  entry: Entry;
  writes: boolean;
  onChanged: () => void;
  /** Under a title that already names it. */
  bare?: boolean;
}>) {
  const { files, structure, submit, toast } = useConsole();
  const [picking, setPicking] = useState(false);
  const [chosen, setChosen] = useState('');
  const [role, setRole] = useState('');
  const multiple = field.kind === 'file' && field.multiple;
  const refs = refsOf(entry.values[field.key]);
  const candidates = files.filter((f) => !refs.some((r) => r.file === f.id));
  const kept = (next: unknown[]) => (multiple ? [...refs, ...next] : next);
  async function write(ops: unknown[], done: string) {
    const change = await submit({ ops }, done);
    if (change) onChanged();
    return change;
  }
  const drop = useDrop({
    app: typeById(structure, entry.typeId)?.appId ?? undefined,
    onUpload: (upload, name) =>
      void write(
        [
          { op: 'file.add', upload },
          {
            op: 'entry.update',
            entry: entry.id,
            values: { [field.key]: kept([{ fileOp: 0, role: '' }]) },
          },
        ],
        m.toast_file_added({ name }),
      ),
    onDuplicate: (file, name) => {
      toast(m.toast_file_known({ name }));
      if (refs.some((r) => r.file === file)) return;
      void write(
        [
          {
            op: 'entry.update',
            entry: entry.id,
            values: { [field.key]: kept([{ file, role: '' }]) },
          },
        ],
        m.toast_entry_saved(),
      );
    },
  });
  async function link(event: FormEvent) {
    event.preventDefault();
    const target = chosen || candidates[0]?.id;
    if (!target) return;
    const change = await write(
      [
        {
          op: 'entry.update',
          entry: entry.id,
          values: { [field.key]: kept([{ file: target, role: role.trim() }]) },
        },
      ],
      m.toast_entry_saved(),
    );
    if (change) {
      setPicking(false);
      setRole('');
      setChosen('');
    }
  }
  const unlink = (file: string) =>
    void write(
      [
        {
          op: 'entry.update',
          entry: entry.id,
          values: { [field.key]: refs.filter((r) => r.file !== file) },
        },
      ],
      m.toast_entry_saved(),
    );

  return (
    <div>
      {bare ? null : (
        <div className="sh-sec">
          {field.label}
          {multiple ? <span className="muted"> · {m.files_several()}</span> : null}
        </div>
      )}
      {refs.map((r) => {
        const file = files.find((f) => f.id === r.file);
        return file ? (
          <FileBox
            key={r.file}
            file={file}
            role={r.role}
            {...(writes ? { onRemove: () => unlink(r.file) } : {})}
          />
        ) : null;
      })}
      {!refs.length && !writes ? <p className="muted">—</p> : null}
      {writes && picking ? (
        <form className="form linkf" onSubmit={link}>
          <label className="field">
            <span>{m.files_in_trame()}</span>
            <select
              className="finp"
              required
              value={chosen || candidates[0]?.id}
              onChange={(e) => setChosen(e.target.value)}
            >
              {candidates.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{m.files_role()}</span>
            <input
              className="finp"
              value={role}
              maxLength={60}
              placeholder={m.files_role_example()}
              onChange={(e) => setRole(e.target.value)}
            />
          </label>
          <div className="acts">
            <button className="btn sm pri" type="submit">
              {m.files_link()}
            </button>
            <button className="btn sm ghost" type="button" onClick={() => setPicking(false)}>
              {m.cancel()}
            </button>
          </div>
        </form>
      ) : writes && (!refs.length || multiple) ? (
        <div className="facts">
          <button className="btn sm" type="button" disabled={drop.busy} onClick={drop.pick}>
            <Icon name="i-upload" />
            {drop.busy
              ? m.files_dropping()
              : refs.length
                ? m.files_add_another()
                : m.files_add_first()}
          </button>
          {candidates.length ? (
            <button className="btn sm ghost" type="button" onClick={() => setPicking(true)}>
              <Icon name="i-link" />
              {m.files_pick()}
            </button>
          ) : null}
        </div>
      ) : null}
      {drop.picker}
    </div>
  );
}
