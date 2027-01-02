import { useEffect, useMemo, useState } from 'react';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { ApiError, call, dropFile, read, readSpace } from '@/shared/data/api.ts';
import { canApply, canPropose, type Space } from '@/shared/data/shapes.ts';
import { failure } from '@/shared/data/context.tsx';
import { formatSize, quickValues, typeById } from '@/shared/words/format.ts';
import { outbox, type Shared } from '@/shared/data/outbox.ts';
import { Entry, ErrorLine } from '@/account/Entry.tsx';
import * as m from '@/paraglide/messages.js';

/** What another app shares with Trame (spec 075): kept as it is, or given to Trame to be filed. */
export const Route = createFileRoute('/share')({
  beforeLoad: ({ context }) => {
    if (!context.viewer) throw redirect({ to: '/sign-in', search: { next: '/share' } });
    if (!context.viewer.termsAccepted) throw redirect({ to: '/welcome' });
  },
  loader: async () => ({
    spaces: (await read<{ spaces: Space[] }>('/v1/spaces')).spaces.filter((s) =>
      canPropose(s.role),
    ),
  }),
  head: () => ({ meta: [{ title: `${m.share_title()} · ${m.meta_title()}` }] }),
  component: Share,
});

function Share() {
  const { spaces } = Route.useLoaderData();
  const [shared, setShared] = useState<Shared | null>();
  const [text, setText] = useState('');
  const [id, setId] = useState(spaces[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [kept, setKept] = useState(false);
  useEffect(() => {
    outbox()
      .then((box) => box.share())
      .then(
        (s) => {
          setShared(s ?? null);
          setText(s?.text ?? '');
        },
        () => setShared(null),
      );
  }, []);
  const pictures = useMemo(
    () =>
      (shared?.files ?? []).map((f) =>
        f.type.startsWith('image/') ? URL.createObjectURL(f) : undefined,
      ),
    [shared],
  );
  useEffect(() => () => pictures.forEach((p) => p && URL.revokeObjectURL(p)), [pictures]);
  const space = spaces.find((s) => s.id === id);

  /** Trame reads it and files it: it waits in the conversation, sent by the person. */
  function ask() {
    location.href = `/s/${id}?shared=1`;
  }
  async function keep() {
    if (!space || !shared) return;
    setBusy(true);
    setError(null);
    try {
      const ops: unknown[] = [];
      for (const file of shared.files) {
        const dropped = await dropFile(id, file);
        if ('upload' in dropped) ops.push({ op: 'file.add', upload: dropped.upload });
      }
      if (text.trim()) {
        const at = await readSpace(id);
        const type = at && typeById(at.structure, at.space.captureTypeId);
        if (type)
          ops.push({
            op: 'entry.create',
            type: type.id,
            values: quickValues(type, text.trim()),
          });
      }
      if (ops.length) await call('POST', `/v1/spaces/${id}/changes`, { via: 'console', ops });
      await (await outbox()).dropShare();
      setKept(true);
    } catch (e) {
      // No Drive to keep it in: Trame can still read it.
      if (e instanceof ApiError && e.code === 'drive_not_connected') return ask();
      setError(failure(e));
    } finally {
      setBusy(false);
    }
  }
  if (shared === undefined) return <Entry signedIn>{null}</Entry>;
  if (kept || !shared || !space)
    return (
      <Entry signedIn>
        <h1>{kept ? m.toast_note_kept() : m.share_title()}</h1>
        {kept ? null : <p className="lead">{m.share_none()}</p>}
        <a className="btn pri lg full" href={id ? `/s/${id}` : '/'}>
          {m.comp_open_trame()}
        </a>
      </Entry>
    );
  return (
    <Entry signedIn>
      <h1>{m.share_title()}</h1>
      {shared.files.length ? (
        <ul className="shared">
          {shared.files.map((f, n) => (
            <li key={`${f.name}-${n}`}>
              {pictures[n] ? <img src={pictures[n]} alt="" /> : <Icon name="i-file" />}
              <span>
                <b>{f.name}</b>
                <small>{formatSize(f.size)}</small>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {text || !shared.files.length ? (
        <label className="field">
          <span>{m.share_text()}</span>
          <textarea
            className="finp"
            rows={4}
            maxLength={5000}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
      ) : null}
      {spaces.length > 1 ? (
        <label className="field">
          <span>{m.share_space()}</span>
          <select className="finp" value={id} onChange={(e) => setId(e.target.value)}>
            {spaces.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <ErrorLine text={error} />
      <button className="btn pri lg full" type="button" disabled={busy} onClick={ask}>
        {m.share_ask()}
      </button>
      {canApply(space.role) || !shared.files.length ? (
        <button
          className="btn lg full"
          type="button"
          disabled={busy}
          aria-busy={busy}
          onClick={() => void keep()}
        >
          {m.share_keep()}
        </button>
      ) : null}
    </Entry>
  );
}
