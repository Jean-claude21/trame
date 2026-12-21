import { useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { sendFile } from './api.ts';
import { failure, useConsole } from './context.tsx';
import { useDrive } from './FilesView.tsx';
import { errorText } from '@/account/errors.ts';
import * as m from '@/paraglide/messages.js';

interface Summary {
  app: string;
  types: { name: string; count: number; fields: { label: string; kind: string }[] }[];
  notes: number;
  links: number;
  textLinks: number;
  files: number;
}
interface Report extends Summary {
  entries: number;
  filesSkipped: { name: string; reason: string }[];
  changes: string[];
  appId: string;
}

const KIND: Record<string, () => string> = {
  text: m.field_kind_text,
  date: m.field_kind_date,
  number: m.field_kind_number,
  choice: m.field_kind_choice,
  file: m.field_kind_file,
  link: m.field_kind_link,
};

/**
 * The row « Importer depuis Jarvis » (spec 020): a Jarvis export's `.zip`, shown in full before
 * anything is written, then imported through the single pipe. Only for who can modify the space.
 */
export function ImportJarvisRow() {
  const { space } = useConsole();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [plan, setPlan] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (space.role !== 'edit' && space.role !== 'owner') return null;

  async function choose(chosen: File | undefined) {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    try {
      setPlan(await sendFile<Summary>(`/v1/spaces/${space.id}/import?preview=1`, chosen));
      setFile(chosen);
    } catch (e) {
      setError(failure(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <>
      <div className="srow">
        <div className="body">
          <b>{m.import_title()}</b>
          <small>{m.import_hint({ space: space.name })}</small>
          {error ? (
            <small className="err" role="alert">
              {error}
            </small>
          ) : null}
        </div>
        <input
          ref={input}
          type="file"
          accept=".zip,application/zip"
          hidden
          onChange={(e) => void choose(e.target.files?.[0])}
        />
        <button
          className="btn sm"
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {busy ? m.import_reading() : m.import_choose()}
        </button>
      </div>
      {plan && file ? (
        <ImportDialog
          plan={plan}
          file={file}
          onClose={() => {
            setPlan(null);
            setFile(null);
          }}
        />
      ) : null}
    </>
  );
}

function ImportDialog({
  plan,
  file,
  onClose,
}: Readonly<{ plan: Summary; file: File; onClose: () => void }>) {
  const { space, refresh, toast } = useConsole();
  const drive = useDrive();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const filesReady =
    drive && (drive.store === 'local' || (drive.store === 'drive' && drive.connected));

  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', close);
    box.current?.querySelector('button')?.focus();
    return () => window.removeEventListener('keydown', close);
  }, [busy, onClose]);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const done = await sendFile<Report>(`/v1/spaces/${space.id}/import`, file);
      setReport(done);
      await refresh();
      toast(m.import_done({ count: done.entries, changes: done.changes.length }));
    } catch (e) {
      setError(failure(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="scrim on" onClick={busy ? undefined : onClose} />
      <div
        className="modal on import-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-title"
        ref={box}
      >
        {report ? (
          <>
            <h2 id="import-title">{m.import_done_title()}</h2>
            <p>{m.import_done({ count: report.entries, changes: report.changes.length })}</p>
            {report.filesSkipped.length ? (
              <>
                <p className="muted">{m.import_skipped()}</p>
                <ul className="import-skipped">
                  {report.filesSkipped.map((f) => (
                    <li key={f.name}>
                      <b>{f.name}</b> ·{' '}
                      {f.reason === 'note_has_no_file_field'
                        ? m.import_skip_note()
                        : errorText(f.reason)}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <div className="acts">
              <Link
                className="btn pri"
                to="/s/$space/app/$app"
                params={{ space: space.id, app: report.appId }}
                onClick={onClose}
              >
                {m.import_open_app()}
              </Link>
              <button className="btn" type="button" onClick={onClose}>
                {m.import_close()}
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 id="import-title">{m.import_preview_title({ space: space.name })}</h2>
            <p>{m.import_preview_app({ app: plan.app })}</p>
            <ul className="import-types">
              {plan.types.map((t) => (
                <li key={t.name}>
                  <div className="import-type">
                    <b>{t.name}</b>
                    <span className="muted">
                      {t.count === 1 ? m.import_entry_one() : m.import_entries({ count: t.count })}
                    </span>
                  </div>
                  <small>
                    {t.fields
                      .map((f) => `${f.label} (${(KIND[f.kind] ?? m.field_kind_text)()})`)
                      .join(' · ')}
                  </small>
                </li>
              ))}
            </ul>
            <ul className="import-counts">
              {plan.notes ? <li>{m.import_notes({ count: plan.notes })}</li> : null}
              {plan.links ? <li>{m.import_links({ count: plan.links })}</li> : null}
              {plan.textLinks ? <li>{m.import_text_links({ count: plan.textLinks })}</li> : null}
              {plan.files ? <li>{m.import_files({ count: plan.files })}</li> : null}
            </ul>
            {plan.files && drive && !filesReady ? (
              <p className="warnc">{m.import_files_drive()}</p>
            ) : null}
            <p className="muted">{m.import_rename_hint()}</p>
            <p className="muted">{m.import_batches_hint()}</p>
            {error ? (
              <p className="err" role="alert">
                {error}
              </p>
            ) : null}
            <div className="acts">
              <button className="btn pri" type="button" disabled={busy} onClick={() => void run()}>
                {busy ? m.import_running() : m.import_run()}
              </button>
              <button className="btn" type="button" disabled={busy} onClick={onClose}>
                {m.cancel()}
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
