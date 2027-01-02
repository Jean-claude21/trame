import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call, dropFile, fileUrl } from '@/shared/data/api.ts';
import { canPropose, isImage, type DriveStatus, type FileItem } from '@/shared/data/shapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { formatDate, formatSize, whereOf } from '@/shared/words/format.ts';
import { PageHead } from '@/shared/ui/PageHead.tsx';
import * as m from '@/paraglide/messages.js';

/** The status of the person's Drive, read once per screen. */
export function useDrive(): DriveStatus | null {
  const [drive, setDrive] = useState<DriveStatus | null>(null);
  useEffect(() => {
    void call<DriveStatus>('GET', '/v1/me/drive').then(setDrive, () => setDrive(null));
  }, []);
  return drive;
}

/** Sends the person to allow Trame in their Drive, then back to this page. */
export async function connectDrive(): Promise<void> {
  const back = `${location.pathname}${location.search}`;
  const { url } = await call<{ url: string }>('POST', '/v1/me/drive/connect', { back });
  location.assign(url);
}

/** The alert of the mockup when originals cannot be stored. */
export function DriveAlert({ drive }: Readonly<{ drive: DriveStatus | null }>) {
  if (!drive || drive.connected) return null;
  return (
    <div className="alert" role="status">
      <Icon name="l-drive" />
      <span>{drive.store === 'none' ? m.files_drive_unavailable() : m.files_drive_missing()}</span>
      {drive.store === 'drive' ? (
        <button className="btn sm" type="button" onClick={() => void connectDrive()}>
          {m.drive_connect()}
        </button>
      ) : null}
    </div>
  );
}

/**
 * Picks a file on the device and drops it. A content already in the space is not stored again:
 * `onDuplicate` gets its file. Otherwise `onUpload` gets the held upload, for the Change.
 */
export function useDrop(handlers: {
  app?: string | undefined;
  /** The kinds offered first; a phone then offers its camera. */
  accept?: string;
  onUpload: (upload: string, name: string) => Promise<void> | void;
  onDuplicate: (file: string, name: string) => Promise<void> | void;
}) {
  const { space, toast } = useConsole();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function send(file: File) {
    setBusy(true);
    try {
      const dropped = await dropFile(space.id, file, handlers.app);
      if ('duplicate' in dropped) await handlers.onDuplicate(dropped.duplicate, dropped.name);
      else await handlers.onUpload(dropped.upload, dropped.name);
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  const picker = (
    <input
      ref={input}
      type="file"
      accept={handlers.accept}
      hidden
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (file) void send(file);
      }}
    />
  );
  return { picker, busy, send, pick: () => input.current?.click() };
}

/** Opens the file's sheet; or the file itself, when only it is shared with them (spec 086). */
function FileBody({ file, children }: Readonly<{ file: FileItem; children: ReactNode }>) {
  const { space } = useConsole();
  if (space.shared)
    return (
      <a className="fbody" href={fileUrl(space, file)} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  return (
    <Link
      className="fbody"
      to="."
      search={(p: Record<string, unknown>) => ({
        ...p,
        f: file.id,
        e: undefined,
        add: undefined,
      })}
    >
      {children}
    </Link>
  );
}

/** One file in a record or a list (mockup `fileRow`). */
export function FileBox({
  file,
  role,
  onRemove,
}: Readonly<{ file: FileItem; role?: string; onRemove?: () => void }>) {
  const { space } = useConsole();
  return (
    <div className="filebox">
      <span className="pv">
        {isImage(file.mime) && !file.missingSince ? (
          <img src={fileUrl(space, file)} alt="" loading="lazy" />
        ) : (
          <Icon name="i-file" />
        )}
      </span>
      <FileBody file={file}>
        <b>
          {file.name}
          {role ? <span className="muted"> · {role}</span> : null}
        </b>
        <small>
          {file.missingSince ? (
            <span className="warnc">{m.files_missing()}</span>
          ) : space.shared ? null : (
            whereOf(file)
          )}
          {file.uses > 1 ? ` · ${m.files_used_by_count({ count: file.uses })}` : ''}
        </small>
      </FileBody>
      {onRemove ? (
        <button
          className="iconbtn"
          type="button"
          aria-label={`${m.files_unlink()} · ${file.name}`}
          title={m.files_unlink_hint()}
          onClick={onRemove}
        >
          <Icon name="i-x" />
        </button>
      ) : null}
    </div>
  );
}

/** Every file of the space (mockup `V.files`): all, or those no record uses yet. */
export function FilesView({ unfiled }: Readonly<{ unfiled: boolean }>) {
  const { space, files, submit, toast } = useConsole();
  const navigate = useNavigate();
  const drive = useDrive();
  const loose = files.filter((f) => !f.uses);
  const list = unfiled ? loose : files;
  const open = (id: string) =>
    void navigate({ to: '.', search: (p: Record<string, unknown>) => ({ ...p, f: id }) });
  const drop = useDrop({
    onUpload: async (upload, name) => {
      const change = await submit(
        { ops: [{ op: 'file.add', upload }] },
        m.toast_file_added({ name }),
      );
      const id = change?.effects.find((e) => e.kind === 'file.added')?.id;
      if (id) open(id);
    },
    onDuplicate: (file, name) => {
      toast(m.toast_file_known({ name }));
      open(file);
    },
  });
  return (
    <>
      <PageHead title={m.nav_files()} sub={m.files_lead()}>
        <div className="seg" role="tablist" aria-label={m.nav_files()}>
          <Link
            role="tab"
            aria-selected={!unfiled}
            className={unfiled ? '' : 'on'}
            to="."
            search={(p: Record<string, unknown>) => ({ ...p, filter: undefined })}
          >
            {m.files_all()} <span className="num">{files.length}</span>
          </Link>
          <Link
            role="tab"
            aria-selected={unfiled}
            className={unfiled ? 'on' : ''}
            to="."
            search={(p: Record<string, unknown>) => ({ ...p, filter: 'unfiled' as const })}
          >
            {m.files_unfiled()} <span className="num">{loose.length}</span>
          </Link>
        </div>
        {canPropose(space.role) ? (
          <button className="btn sm" type="button" disabled={drop.busy} onClick={drop.pick}>
            <Icon name="i-upload" />
            {drop.busy ? m.files_dropping() : m.files_drop()}
          </button>
        ) : null}
        {drop.picker}
      </PageHead>
      <div className="pb">
        <DriveAlert drive={drive} />
        <section className="files-l">
          {list.length ? (
            list.map((file) => (
              <Link
                key={file.id}
                className="it click"
                to="."
                search={(p: Record<string, unknown>) => ({ ...p, f: file.id })}
              >
                <span className="lead-ic fthumb">
                  {isImage(file.mime) && !file.missingSince ? (
                    <img src={fileUrl(space, file)} alt="" loading="lazy" />
                  ) : (
                    <Icon name="i-file" />
                  )}
                </span>
                <span className="body">
                  <b>
                    {file.name}
                    {file.missingSince ? (
                      <span className="warnc"> · {m.files_missing()}</span>
                    ) : null}
                  </b>
                  <small>
                    {whereOf(file)} · <span className="num">{formatSize(file.size)}</span> ·{' '}
                    {file.uses ? (
                      m.files_used_by_count({ count: file.uses })
                    ) : (
                      <span className="warnc">{m.files_not_filed()}</span>
                    )}{' '}
                    · <span className="num">{formatDate(file.createdAt.slice(0, 10))}</span>
                  </small>
                </span>
                <span className="end">
                  <Icon name="i-chev" />
                </span>
              </Link>
            ))
          ) : (
            <div className="empty">{unfiled ? m.files_all_filed() : m.files_none()}</div>
          )}
        </section>
      </div>
    </>
  );
}
