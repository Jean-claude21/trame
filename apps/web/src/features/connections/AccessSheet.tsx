import { useEffect, useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import {
  accessPath,
  accessSheet,
  readAccesses,
  RIGHT_NAME,
  RIGHTS,
  type Access,
  type AccessSettings,
  type Right,
} from './access.ts';
import { call } from '@/shared/data/api.ts';
import { canApply, type Change } from '@/shared/data/shapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { SheetHead, useClose } from '@/shared/ui/SheetHead.tsx';
import { STATE_TEXT, summaryOf } from '@/shared/words/format.ts';
import { formatMoment } from '@/shared/words/routines.ts';
import { allHolders, HolderMark } from '@/shared/words/holders.tsx';
import * as m from '@/paraglide/messages.js';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A new key's settings: nothing allowed yet, what it writes is to check. */
const NEW: AccessSettings = { rights: {}, dailyLimit: 100, verify: true };

/**
 * The sheet of an access (spec 039), the same for an AI (`assistant:<id>`) and a program
 * (`program:<id>`, or `program` for a new key): its rights, verify, daily limit, latest changes.
 */
export function AccessSheet({ id }: Readonly<{ id: string }>) {
  const { space, structure, toast } = useConsole();
  const close = useClose();
  const router = useRouter();
  const isNew = id === 'program';
  const [access, setAccess] = useState<Access | null>(null);
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [general, setGeneral] = useState<Exclude<Right, 'none'>>('edit');
  const [draft, setDraft] = useState<AccessSettings>(NEW);
  const [limit, setLimit] = useState(String(NEW.dailyLimit));
  const [recent, setRecent] = useState<Change[]>([]);
  const [key, setKey] = useState<{ name: string; key: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const show = (a: Access) => {
    setAccess(a);
    setDraft({
      rights: a.rights,
      dailyLimit: a.dailyLimit,
      verify: a.verify,
      ...(a.kind === 'assistant' ? { outside: a.outside } : {}),
    });
    setLimit(a.dailyLimit === null ? '' : String(a.dailyLimit));
    if (a.kind === 'assistant') setGeneral(a.access);
  };
  async function load() {
    const { accesses, url: address } = await readAccesses(space.id);
    setUrl(address);
    const found = accesses.find((a) => accessSheet(a) === id);
    if (!found) return;
    show(found);
    const { changes } = await call<{ changes: Change[] }>(
      'GET',
      `/v1/spaces/${space.id}/changes?limit=5&by=${encodeURIComponent(found.name)}`,
    );
    setRecent(changes);
  }
  useEffect(() => {
    load().catch((error: unknown) => toast(failure(error), { refused: true }));
  }, [id]);

  const assistant = access?.kind === 'assistant' ? access : null;
  const program = access?.kind === 'program' ? access : null;
  const canSet = assistant ? true : canApply(space.role);
  const holders = allHolders(structure);
  // A program sees nothing it was not given; an AI follows its general right.
  const fallback: Right = assistant ? general : 'none';
  const setRight = (holder: string, right: Right) => {
    const rights = { ...draft.rights };
    if (right === fallback && assistant) delete rights[holder];
    else rights[holder] = right;
    setDraft({ ...draft, rights });
  };
  const values: AccessSettings = {
    ...draft,
    dailyLimit: limit === '' ? null : Number(limit),
    // What was given for an app removed since is left out.
    rights: assistant
      ? draft.rights
      : Object.fromEntries(
          Object.entries(draft.rights).filter(([holder]) => holders.some((h) => h.id === holder)),
        ),
  };
  const limitOk = values.dailyLimit === null || values.dailyLimit >= 1;
  const saved = access && {
    rights: access.rights,
    dailyLimit: access.dailyLimit,
    verify: access.verify,
    outside: assistant?.outside,
  };
  const dirty =
    limitOk &&
    (isNew
      ? name.trim() !== ''
      : saved !== null &&
        (values.dailyLimit !== saved.dailyLimit ||
          values.verify !== saved.verify ||
          values.outside !== saved.outside ||
          !same(draft.rights, saved.rights) ||
          (assistant !== null && general !== assistant.access)));

  async function act(run: () => Promise<void>) {
    setBusy(true);
    try {
      await run();
      await router.invalidate();
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  const save = () =>
    act(async () => {
      if (isNew) {
        const made = await call<{ key: string }>('POST', `/v1/spaces/${space.id}/keys`, {
          name: name.trim(),
          ...values,
        });
        setUrl((await readAccesses(space.id)).url);
        setKey({ name: name.trim(), key: made.key });
        toast(m.toast_access_created());
      } else if (access) {
        const done = await call<{ change?: string }>('POST', accessPath(space.id, access), {
          ...values,
          ...(assistant ? { access: general } : {}),
        });
        show(
          access.kind === 'assistant'
            ? { ...access, ...values, access: general }
            : { ...access, ...values },
        );
        toast(m.toast_saved(), done.change ? { undo: done.change } : {});
      }
    });
  const rotate = () =>
    act(async () => {
      const made = await call<{ key: string }>('POST', `${accessPath(space.id, access!)}/key`);
      setKey({ name: access!.name, key: made.key });
      toast(m.access_key_new_done());
    });
  const revoke = () =>
    act(async () => {
      const done = await call<{ change?: string }>(
        'POST',
        `${accessPath(space.id, access!)}/revoke`,
        {},
      );
      toast(
        access!.kind === 'assistant'
          ? m.assistant_disconnected({ name: access!.name })
          : m.access_revoked({ name: access!.name }),
        done.change ? { undo: done.change } : {},
      );
      close();
    });
  async function copy(text: string, done: string) {
    await navigator.clipboard.writeText(text).catch(() => null);
    toast(done);
  }

  if (key)
    return (
      <aside className="sheet on" aria-label={m.access_key_title()}>
        <SheetHead title={m.access_key_title()} />
        <div className="sh-b">
          <p>{m.access_key_once({ name: key.name })}</p>
          <div className="copy keybox">
            <span>{key.key}</span>
            <button
              className="iconbtn"
              type="button"
              aria-label={m.access_key_copy()}
              onClick={() => void copy(key.key, m.access_key_copied())}
            >
              <Icon name="i-copy" />
            </button>
          </div>
          <div className="sh-sec">{m.access_mcp_url()}</div>
          <div className="copy">
            <span>{url}</span>
            <button
              className="iconbtn"
              type="button"
              aria-label={m.assistant_copy()}
              onClick={() => void copy(url, m.assistant_copied())}
            >
              <Icon name="i-copy" />
            </button>
          </div>
          <p className="muted fnote">{m.access_key_use()}</p>
          <div className="acts" style={{ marginTop: 18 }}>
            <button className="btn pri" type="button" onClick={close}>
              {m.close()}
            </button>
          </div>
        </div>
      </aside>
    );

  const title = isNew ? m.access_new_title() : (access?.name ?? '');
  if (!isNew && !access)
    return (
      <aside className="sheet on" aria-label={title}>
        <SheetHead title={title} />
      </aside>
    );

  return (
    <aside className="sheet on" aria-label={title}>
      <SheetHead title={title} />
      <div className="sh-b">
        {isNew ? (
          <label className="field">
            <span>{m.access_name()}</span>
            <input
              className="finp"
              maxLength={60}
              value={name}
              placeholder={m.access_name_placeholder()}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        ) : null}
        <p className="scope">
          <Icon name="i-users" />
          {assistant ? m.access_scope_assistant() : m.access_scope_key({ space: space.name })}
        </p>
        {assistant ? (
          <>
            <div className="sh-sec">{m.assistant_access_label()}</div>
            <div className="seg rseg" role="group" aria-label={m.assistant_access_label()}>
              {(['read', 'edit'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  className={general === r ? 'on' : ''}
                  aria-pressed={general === r}
                  onClick={() => setGeneral(r)}
                >
                  {RIGHT_NAME[r]()}
                </button>
              ))}
            </div>
          </>
        ) : null}
        <div className="sh-sec">
          {assistant ? m.assistant_rights_open() : m.access_rights_title()}
        </div>
        <div className="rights">
          {holders.map((holder) => (
            <div className="rrow" key={holder.id}>
              <span>
                <HolderMark holder={holder} /> {holder.name}
              </span>
              <div className="seg rseg" role="group" aria-label={holder.name}>
                {RIGHTS.map((r) => {
                  const on = (draft.rights[holder.id] ?? fallback) === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      className={on ? 'on' : ''}
                      aria-pressed={on}
                      disabled={!canSet}
                      onClick={() => setRight(holder.id, r)}
                    >
                      {RIGHT_NAME[r]()}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <p className="muted fnote">
          {assistant ? m.assistant_rights_explained() : m.access_rights_explained()}
        </p>
        <label className="check">
          <input
            type="checkbox"
            checked={draft.verify}
            disabled={!canSet}
            onChange={(e) => setDraft({ ...draft, verify: e.target.checked })}
          />
          <span>
            {m.access_verify()}
            <small className="muted">{m.access_verify_hint()}</small>
          </span>
        </label>
        {assistant ? (
          <label className="check">
            <input
              type="checkbox"
              checked={draft.outside ?? false}
              onChange={(e) => setDraft({ ...draft, outside: e.target.checked })}
            />
            <span>
              {m.access_outside()}
              <small className="muted">{m.access_outside_hint()}</small>
            </span>
          </label>
        ) : null}
        <label className="field">
          <span>{m.access_limit()}</span>
          <input
            className="finp"
            inputMode="numeric"
            value={limit}
            disabled={!canSet}
            placeholder={m.access_limit_none()}
            onChange={(e) => setLimit(e.target.value.replace(/\D/g, '').slice(0, 6))}
            style={{ maxWidth: 140 }}
          />
          {access ? (
            <small className="muted">{m.access_used_today({ count: access.usedToday })}</small>
          ) : null}
        </label>
        {program ? (
          <>
            <div className="sh-sec">{m.access_key()}</div>
            <div className="copy keybox">
              <span>{m.access_key_hidden({ tail: program.keyTail })}</span>
              {canSet ? (
                <button
                  className="btn sm"
                  type="button"
                  disabled={busy}
                  onClick={() => void rotate()}
                >
                  {m.access_key_new()}
                </button>
              ) : null}
            </div>
          </>
        ) : null}
        {access ? (
          <>
            <div className="sh-sec">{m.access_recent({ space: space.name })}</div>
            {recent.length ? (
              <div className="hist">
                {recent.map((c) => (
                  <div key={c.id}>
                    <b>{formatMoment(c.createdAt)}</b> {summaryOf(c, structure)}
                    <small>
                      {STATE_TEXT[c.state]()}
                      {c.said ? ` · « ${c.said} »` : ''}
                    </small>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted fnote">{m.access_nothing_recent()}</p>
            )}
          </>
        ) : null}
        {canSet ? (
          <div className="acts" style={{ marginTop: 18 }}>
            <button
              className="btn pri"
              type="button"
              disabled={!dirty || busy}
              onClick={() => void save()}
            >
              {isNew ? m.access_create() : dirty ? m.access_save() : m.access_no_change()}
            </button>
            {access ? (
              <button
                className="btn ghost danger"
                type="button"
                disabled={busy}
                onClick={() => void revoke()}
              >
                {assistant ? m.assistant_disconnect() : m.access_revoke()}
              </button>
            ) : null}
          </div>
        ) : (
          <p className="muted fnote">{m.access_read_only_hint()}</p>
        )}
      </div>
    </aside>
  );
}
