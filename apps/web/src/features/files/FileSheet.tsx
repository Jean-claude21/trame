import { useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { ApiError, call, fileUrl } from '@/shared/data/api.ts';
import { canPropose, type Entry, type FileDetail } from '@/shared/data/shapes.ts';
import { FilePreview } from './FilePreview.tsx';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { SheetHead } from '@/shared/ui/SheetHead.tsx';
import { formatDate, formatSize, titleOf, typeById, whereOf } from '@/shared/words/format.ts';
import { useDrop } from './FilesView.tsx';

import * as m from '@/paraglide/messages.js';
import { holderOfType, HolderLink } from '@/shared/words/holders.tsx';
import { isMarkdown } from '@/render/Markdown.tsx';
import { LongText, TextEditor } from '@/features/writing/index.ts';

/**
 * A file (mockup `fileSheet`): where its original is, its fingerprint, the records that use it,
 * the text Trame read, its versions. Linking, a new version and letting it go are Changes.
 */
export function FileSheet({ id }: Readonly<{ id: string }>) {
  const { space, structure, files, submit, toast } = useConsole();
  const navigate = useNavigate();
  const known = files.find((f) => f.id === id);
  const [detail, setDetail] = useState<FileDetail | null>(null);
  /** The text of a Markdown file being rewritten; null when it is only read. */
  const [writing, setWriting] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);
  const [candidates, setCandidates] = useState<Entry[] | null>(null);
  const [target, setTarget] = useState('');
  const [role, setRole] = useState('');
  const writes = canPropose(space.role);

  // The detail follows the list: a Change reloads the list, the detail is read again.
  useEffect(() => {
    void call<FileDetail>('GET', `/v1/spaces/${space.id}/files/${id}`).then(setDetail, (error) => {
      setDetail(null);
      toast(failure(error), { refused: true });
    });
  }, [space.id, id, known?.updatedAt, known?.uses, toast]);

  // A new version goes to the same folder as the original (Trame › <app>).
  const folderApp = structure.apps.find((a) => known && known.path.endsWith(` › ${a.name}`))?.id;
  const version = useDrop({
    app: folderApp,
    onUpload: async (upload, name) => {
      const change = await submit(
        { ops: [{ op: 'file.version', file: id, upload }] },
        m.toast_file_versioned({ name }),
      );
      if (change) setWriting(null);
    },
    onDuplicate: (_file, name) => {
      setWriting(null);
      toast(m.toast_file_known({ name }));
    },
  });

  if (!known) return <aside className="sheet" />;
  const file = detail?.file ?? known;
  const fileFields = (typeId: string | null) =>
    typeById(structure, typeId)?.fields.filter((f) => f.kind === 'file') ?? [];

  /** The original is read whole: the text Trame keeps for search may be shorter. */
  async function write() {
    try {
      const original = await fetch(fileUrl(space, file, true));
      if (!original.ok) throw new ApiError('file_missing', original.status);
      setWriting(await original.text());
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }

  async function openLink() {
    setLinking(true);
    if (candidates) return;
    const { entries } = await call<{ entries: Entry[] }>(
      'GET',
      `/v1/spaces/${space.id}/entries?limit=500`,
    );
    const used = new Set(detail?.usedBy.map((u) => u.entry));
    const list = entries.filter((e) => fileFields(e.typeId).length && !used.has(e.id));
    setCandidates(list);
    setTarget(list[0]?.id ?? '');
  }

  async function link(event: React.FormEvent) {
    event.preventDefault();
    const entry = candidates?.find((e) => e.id === target);
    const field = entry ? fileFields(entry.typeId)[0] : undefined;
    if (!entry || !field) return;
    const current = Array.isArray(entry.values[field.key])
      ? (entry.values[field.key] as { file: string; role: string }[])
      : [];
    const next = field.kind === 'file' && field.multiple ? current : [];
    const change = await submit(
      {
        ops: [
          {
            op: 'entry.update',
            entry: entry.id,
            values: { [field.key]: [...next, { file: id, role: role.trim() }] },
          },
        ],
      },
      m.toast_file_linked({ name: file.name, title: titleOf(entry) }),
    );
    if (change) {
      setLinking(false);
      setCandidates(null);
      setRole('');
    }
  }

  async function forget() {
    const change = await submit(
      { ops: [{ op: 'file.forget', file: id }] },
      m.toast_file_forgotten({ name: file.name }),
    );
    if (change)
      void navigate({ to: '.', search: (p: Record<string, unknown>) => ({ ...p, f: undefined }) });
  }

  const open = file.store === 'drive' && file.link ? file.link : fileUrl(space, file);
  return (
    <aside className="sheet on" aria-label={file.name}>
      <SheetHead title={file.name} />
      <div className="sh-b">
        <FilePreview file={file} />
        {file.missingSince ? (
          <div className="alert">
            <Icon name="l-drive" />
            <span>
              {m.files_missing_since({ date: formatDate(file.missingSince.slice(0, 10)) })}
            </span>
          </div>
        ) : null}
        <div className="props">
          <div className="k">{m.files_where()}</div>
          <div className="v">
            <span>{whereOf(file)}</span>
          </div>
          <div className="k">{m.files_size()}</div>
          <div className="v">
            <span className="num">{formatSize(file.size)}</span>
          </div>
          <div className="k">{m.files_added()}</div>
          <div className="v">
            <span className="num">{formatDate(file.createdAt.slice(0, 10))}</span>
          </div>
          <div className="k">{m.files_fingerprint()}</div>
          <div className="v">
            <span className="num" title={file.sha256}>
              {file.sha256.slice(0, 12)}
            </span>
          </div>
        </div>
        <p className="muted fnote">{m.files_fingerprint_note()}</p>

        <div className="sh-sec">
          {m.files_used_by()} <span className="muted">{detail?.usedBy.length ?? file.uses}</span>
        </div>
        {detail?.usedBy.length ? (
          <section className="blk">
            {detail.usedBy.map((u) => {
              const type = typeById(structure, u.typeId);
              if (!type) return null;
              const app = structure.apps.find((a) => a.id === type?.appId);
              const field = type?.fields.find((f) => f.key === u.key);
              return (
                <HolderLink
                  key={`${u.entry}-${u.key}`}
                  className="it click"
                  space={space.id}
                  holder={holderOfType(structure, type!)}
                  search={{ e: u.entry }}
                >
                  <span className="body">
                    <b>{titleOf({ values: u.values as Entry['values'] })}</b>
                    <small>
                      {[app?.name, type?.name, field?.label, u.role].filter(Boolean).join(' · ')}
                    </small>
                  </span>
                  <span className="end">
                    <Icon name="i-chev" />
                  </span>
                </HolderLink>
              );
            })}
          </section>
        ) : (
          <p className="muted fnote">{m.files_no_record()}</p>
        )}
        {writes ? (
          linking ? (
            <form className="form linkf" onSubmit={link}>
              {candidates && !candidates.length ? (
                <p className="muted fnote">{m.files_no_candidate()}</p>
              ) : (
                <>
                  <label className="field">
                    <span>{m.files_record()}</span>
                    <select
                      className="finp"
                      required
                      value={target}
                      onChange={(e) => setTarget(e.target.value)}
                    >
                      {(candidates ?? []).map((e) => (
                        <option key={e.id} value={e.id}>
                          {titleOf(e)} · {typeById(structure, e.typeId)?.name}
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
                </>
              )}
              <div className="acts">
                {candidates?.length ? (
                  <button className="btn sm pri" type="submit">
                    {m.files_link()}
                  </button>
                ) : null}
                <button className="btn sm ghost" type="button" onClick={() => setLinking(false)}>
                  {m.close()}
                </button>
              </div>
            </form>
          ) : (
            <button
              className="btn sm"
              type="button"
              style={{ marginTop: 10 }}
              onClick={() => void openLink()}
            >
              <Icon name="i-link" />
              {m.files_link_to()}
            </button>
          )
        ) : null}

        <div className="sh-sec">
          {m.files_text()}
          {writes && writing === null && !file.missingSince && isMarkdown(file.name, file.mime) ? (
            <button className="btn sm ghost" type="button" onClick={() => void write()}>
              <Icon name="i-pen" />
              {m.files_write()}
            </button>
          ) : null}
        </div>
        {writing !== null ? (
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              void version.send(new File([writing], file.name, { type: file.mime }));
            }}
          >
            <TextEditor tall label={file.name} value={writing} onChange={setWriting} />
            <p className="muted fnote">{m.files_write_note()}</p>
            <div className="acts">
              <button className="btn sm pri" type="submit" disabled={version.busy}>
                <Icon name="i-check" />
                {m.save()}
              </button>
              <button className="btn sm ghost" type="button" onClick={() => setWriting(null)}>
                {m.cancel()}
              </button>
            </div>
          </form>
        ) : detail?.text ? (
          isMarkdown(file.name, file.mime) ? (
            <div className="longtxt">
              <LongText text={detail.text} />
            </div>
          ) : (
            <p className="longtxt">{detail.text}</p>
          )
        ) : (
          <p className="muted fnote">{m.files_no_text()}</p>
        )}
        <p className="muted fnote">{m.files_text_note()}</p>

        <div className="sh-sec">
          {m.files_versions()} <span className="muted">{file.versions.length + 1}</span>
        </div>
        <section className="blk">
          <div className="it">
            <span className="t">{m.files_current()}</span>
            <span className="body">
              <b>{file.name}</b>
              <small className="num">{formatDate(file.updatedAt.slice(0, 10))}</small>
            </span>
          </div>
          {file.versions.map((v) => (
            <div className="it" key={`${v.sha256}-${v.at}`}>
              <span className="t" />
              <span className="body">
                <b className="dim">{v.name}</b>
                <small className="num">
                  {formatDate(v.at.slice(0, 10))} · {formatSize(v.size)}
                </small>
              </span>
            </div>
          ))}
        </section>
        {writes ? (
          <button
            className="btn sm"
            type="button"
            style={{ marginTop: 10 }}
            disabled={version.busy}
            onClick={version.pick}
          >
            <Icon name="i-upload" />
            {m.files_new_version()}
          </button>
        ) : null}
        {version.picker}

        <div className="acts" style={{ marginTop: 22 }}>
          <a className="btn sm ghost" href={open} target="_blank" rel="noopener noreferrer">
            <Icon name={file.store === 'drive' ? 'l-drive' : 'i-file'} />
            {file.store === 'drive' ? m.files_open_drive() : m.files_open()}
          </a>
          <a className="btn sm ghost" href={fileUrl(space, file, true)}>
            {m.files_download()}
          </a>
          {writes ? (
            <button
              className="btn sm ghost danger"
              type="button"
              disabled={Boolean(detail?.usedBy.length)}
              title={detail?.usedBy.length ? m.files_forget_used() : m.files_forget_hint()}
              onClick={forget}
            >
              {m.files_forget()}
            </button>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
