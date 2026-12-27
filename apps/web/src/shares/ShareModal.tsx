import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { call } from '@/console/api.ts';
import { failure, useConsole } from '@/console/context.tsx';
import { CopyLink } from '@/console/Invite.tsx';
import { ShareRows } from './ShareRows.tsx';
import {
  RIGHT_NAME,
  RIGHTS,
  type FieldsShown,
  type Part,
  type Preview,
  type Right,
  type ShareRow,
} from './shares.ts';
import * as m from '@/paraglide/messages.js';

/**
 * Shows a part of the space to someone (spec 086): what exactly, down to the fields, then to whom.
 * Whoever already sees it is listed below, and can stop at once.
 */
export function ShareModal({
  parts,
  onClose,
}: Readonly<{
  /** What can be shared from here, the closest first. */
  parts: Part[];
  onClose: () => void;
}>) {
  const { space, toast } = useConsole();
  const [part, setPart] = useState(parts[0]!);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [fields, setFields] = useState<FieldsShown>({});
  const [rows, setRows] = useState<ShareRow[]>([]);
  const [email, setEmail] = useState('');
  const [right, setRight] = useState<Right>('read');
  /** The share whose fields are being changed; null for a new one. */
  const [changing, setChanging] = useState<ShareRow | null>(null);
  const [sent, setSent] = useState<(ShareRow & { mailed: boolean }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const at = `/v1/spaces/${space.id}/shares`;
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return close.current();
      if (e.key !== 'Tab' || !box.current) return;
      const all = [
        ...box.current.querySelectorAll<HTMLElement>('button, input, select, summary, a[href]'),
      ].filter((el) => !el.hasAttribute('disabled') && el.offsetParent);
      const [first, last] = [all[0], all.at(-1)];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener('keydown', key);
    box.current?.querySelector<HTMLElement>('input[type=email]')?.focus();
    return () => {
      window.removeEventListener('keydown', key);
      before?.focus();
    };
  }, []);

  const list = useCallback(async () => {
    try {
      const { shares } = await call<{ shares: ShareRow[] }>('GET', at);
      setRows(shares.filter((s) => s.kind === part.kind && s.target === part.target));
    } catch (e) {
      setError(failure(e));
    }
  }, [at, part.kind, part.target]);

  useEffect(() => {
    let on = true;
    setPreview(null);
    setChanging(null);
    setError(null);
    setRows([]);
    void list();
    call<Preview>('POST', `${at}/preview`, { kind: part.kind, target: part.target, timeZone })
      .then((p) => {
        if (!on) return;
        setPreview(p);
        setFields(
          Object.fromEntries(
            p.types.map((t) => [t.id, t.fields.filter((f) => f.shown).map((f) => f.key)]),
          ),
        );
      })
      .catch((e: unknown) => on && setError(failure(e)));
    return () => {
      on = false;
    };
  }, [at, part.kind, part.target, timeZone, list]);

  const turn = (type: string, key: string, on: boolean) =>
    setFields((now) => ({
      ...now,
      [type]: on ? [...(now[type] ?? []), key] : (now[type] ?? []).filter((k) => k !== key),
    }));

  async function send(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (changing) {
        await call('PATCH', `${at}/${changing.id}`, { fields });
        toast(m.share_fields_saved({ email: changing.email }));
        setChanging(null);
      } else {
        const { kind, target } = part;
        setSent(await call('POST', at, { kind, target, email, right, fields, timeZone }));
        setEmail('');
      }
      await list();
    } catch (e) {
      setError(failure(e));
    } finally {
      setBusy(false);
    }
  }
  const several = (preview?.types.length ?? 0) > 1;
  const hidden = preview
    ? preview.types.reduce((n, t) => n + t.fields.length - (fields[t.id] ?? []).length, 0)
    : 0;

  return createPortal(
    <>
      <div className="scrim on" onClick={onClose} />
      <div
        className="modal on share"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
        ref={box}
      >
        <h3 id="share-title">{m.share_modal_title({ name: part.name })}</h3>
        <p className="muted">{m.share_lead()}</p>
        {parts.length > 1 ? (
          <div className="seg share-what" role="group" aria-label={m.share_what()}>
            {parts.map((p) => (
              <button
                key={p.target}
                type="button"
                className={p.target === part.target ? 'on' : undefined}
                aria-pressed={p.target === part.target}
                onClick={() => setPart(p)}
              >
                {p.kind === 'view' ? m.share_this_view() : m.share_all_of({ name: p.name })}
              </button>
            ))}
          </div>
        ) : null}
        <form className="form" onSubmit={(e) => void send(e)}>
          {preview ? (
            <details className="share-see" open={Boolean(changing) || undefined}>
              <summary>
                {m.share_sees({ count: preview.entries })}
                {hidden ? ` · ${m.share_hidden({ count: hidden })}` : ''}
              </summary>
              {preview.types.map((t) => (
                <fieldset key={t.id}>
                  <legend>{several ? t.name : m.share_fields()}</legend>
                  <div className="checks">
                    {t.fields.map((f) => (
                      <label className="check" key={f.key}>
                        <input
                          type="checkbox"
                          checked={f.key === 'title' || Boolean(fields[t.id]?.includes(f.key))}
                          disabled={f.key === 'title'}
                          onChange={(e) => turn(t.id, f.key, e.target.checked)}
                        />
                        {f.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              <p className="hint">{m.share_later_hint()}</p>
            </details>
          ) : error ? null : (
            <p className="muted" aria-busy="true">
              {m.share_reading()}
            </p>
          )}
          {changing ? (
            <p>{m.share_changing({ email: changing.email })}</p>
          ) : (
            <>
              {sent ? (
                <div className="inv-sent" role="status">
                  <p>
                    {sent.mailed
                      ? m.share_sent({ email: sent.email })
                      : m.invite_not_mailed({ email: sent.email })}{' '}
                    {m.invite_link_hint({ email: sent.email })}
                  </p>
                  <CopyLink path={`${at}/${sent.id}/link`} main={!sent.mailed} key={sent.id} />
                </div>
              ) : null}
              <label className="field">
                <span>{m.email_label()}</span>
                <input
                  className="finp"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="off"
                />
              </label>
              <label className="field">
                <span>{m.share_right()}</span>
                <select
                  className="finp"
                  value={right}
                  onChange={(e) => setRight(e.target.value as Right)}
                >
                  {RIGHTS.map((r) => (
                    <option key={r} value={r}>
                      {RIGHT_NAME[r]()}
                    </option>
                  ))}
                </select>
              </label>
              <p className="hint">
                {right === 'edit' ? m.share_edit_hint() : m.share_read_hint()}{' '}
                {m.invite_mail_hint()}
              </p>
            </>
          )}
          {error ? (
            <p className="err" role="alert">
              {error}
            </p>
          ) : null}
          <div className="acts">
            <button className="btn sm pri" type="submit" disabled={busy || !preview}>
              {changing ? m.save() : m.share()}
            </button>
            <button
              className="btn sm ghost"
              type="button"
              onClick={() => (changing ? setChanging(null) : onClose())}
            >
              {changing ? m.cancel() : m.close()}
            </button>
          </div>
        </form>
        {rows.length ? (
          <section className="share-who">
            <h4>{m.share_who()}</h4>
            <ShareRows
              rows={rows}
              onChanged={list}
              onFields={(row) => {
                setSent(null);
                setChanging(row);
                setFields(row.fields);
              }}
            />
          </section>
        ) : null}
      </div>
    </>,
    document.body,
  );
}
