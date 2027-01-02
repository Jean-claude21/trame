import { useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { unzipSync } from 'fflate';
import { Icon } from '@trame/design';
import { canPropose } from '@/shared/data/shapes.ts';
import { dropFile } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import * as m from '@/paraglide/messages.js';

/** One Change holds at most this many files; a larger takeover is written in several. */
const BATCH = 200;
/** What a .zip may hold once opened in the browser: beyond, it is refused before anything is sent. */
const MAX_UNZIPPED = 500 * 1024 * 1024;

/** The files of a drop: each file as is, a .zip opened into its files, named by their path. */
async function filesOf(picked: File[]): Promise<File[]> {
  const out: File[] = [];
  for (const file of picked) {
    if (!/\.zip$/i.test(file.name)) {
      out.push(file);
      continue;
    }
    const inner = unzipSync(new Uint8Array(await file.arrayBuffer()));
    let total = 0;
    for (const [path, bytes] of Object.entries(inner)) {
      // Folders, and the system's own files, are not data.
      if (path.endsWith('/') || /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)/.test(path)) continue;
      total += bytes.length;
      if (total > MAX_UNZIPPED) throw new Error('import_too_large');
      // The path says where the file was: the assistant reads it as part of the name.
      out.push(new File([bytes as BlobPart], path.split('/').filter(Boolean).join(' › ')));
    }
  }
  return out;
}

/**
 * « Reprendre des données » (spec 027, D-028): the person drops files or a .zip; each file becomes a
 * file of the space, read by Trame. Then their AI reads them all and proposes the structure; no
 * rule here decides how anything is filed.
 */
export function TakeOver() {
  const { space, submit } = useConsole();
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<
    | { step: 'idle' }
    | { step: 'sending'; done: number; total: number }
    | { step: 'done'; added: number; known: number; failed: string[] }
    | { step: 'error'; message: string }
  >({ step: 'idle' });
  const [copied, setCopied] = useState(false);
  if (!canPropose(space.role)) return null;
  const ask = m.takeover_ask({ space: space.name });

  async function take(picked: File[]) {
    let files: File[];
    try {
      files = await filesOf(picked);
    } catch (error) {
      setState({
        step: 'error',
        message:
          error instanceof Error && error.message === 'import_too_large'
            ? m.takeover_too_large()
            : m.takeover_unreadable(),
      });
      return;
    }
    if (!files.length) return setState({ step: 'error', message: m.takeover_empty() });
    const uploads: { upload: string; name: string }[] = [];
    const failed: string[] = [];
    let known = 0;
    setState({ step: 'sending', done: 0, total: files.length });
    for (const [i, file] of files.entries()) {
      try {
        const dropped = await dropFile(space.id, file);
        if ('upload' in dropped) uploads.push({ upload: dropped.upload, name: file.name });
        else known++;
      } catch (error) {
        failed.push(`${file.name} (${failure(error)})`);
      }
      setState({ step: 'sending', done: i + 1, total: files.length });
    }
    let added = 0;
    for (let at = 0; at < uploads.length; at += BATCH) {
      const part = uploads.slice(at, at + BATCH);
      const change = await submit(
        {
          ops: part.map((u) => ({ op: 'file.add', upload: u.upload, name: u.name })),
          said: m.takeover_said(),
        },
        m.takeover_toast({ count: part.length }),
      );
      if (change) added += part.length;
      else failed.push(...part.map((u) => u.name));
    }
    setState({ step: 'done', added, known, failed });
  }

  return (
    <div className="srow takeover">
      <div className="body">
        <b>{m.takeover_title()}</b>
        <small>{m.takeover_hint({ space: space.name })}</small>
        {state.step === 'sending' ? (
          <small className="num">
            {m.takeover_sending({ done: state.done, total: state.total })}
          </small>
        ) : null}
        {state.step === 'error' ? <small className="err">{state.message}</small> : null}
        {state.step === 'done' ? (
          <div className="takeover-done">
            <p>
              {[
                state.added ? m.takeover_done({ count: state.added }) : '',
                state.known ? m.takeover_known({ count: state.known }) : '',
              ]
                .filter(Boolean)
                .join(' ')}{' '}
              <Link
                to="/s/$space/files"
                params={{ space: space.id }}
                search={{ filter: 'unfiled' }}
              >
                {m.takeover_see()}
              </Link>
            </p>
            {state.failed.length ? (
              <p className="err">
                {m.takeover_failed({ count: state.failed.length })} {state.failed.join(', ')}
              </p>
            ) : null}
            <p className="muted">{m.takeover_next()}</p>
            <div className="takeover-ask">
              <q>{ask}</q>
              <button
                className="btn sm"
                type="button"
                onClick={() =>
                  void navigator.clipboard.writeText(ask).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  })
                }
              >
                <Icon name={copied ? 'i-check' : 'i-copy'} />
                {copied ? m.copied() : m.copy()}
              </button>
            </div>
          </div>
        ) : null}
      </div>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          const picked = [...(e.target.files ?? [])];
          e.target.value = '';
          if (picked.length) void take(picked);
        }}
      />
      <button
        className="btn sm"
        type="button"
        disabled={state.step === 'sending'}
        onClick={() => input.current?.click()}
      >
        <Icon name="i-upload" />
        {m.takeover_do()}
      </button>
    </div>
  );
}
