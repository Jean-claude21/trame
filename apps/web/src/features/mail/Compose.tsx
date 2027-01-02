import { useState, type FormEvent } from 'react';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import type { FileItem } from '@/shared/data/shapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { useDrop } from '@/features/files/index.ts';
import { myTimeZone } from '@/shared/words/routines.ts';
import { BoxLogo } from './MailRow.tsx';
import { isOpen, type Box, type Mail, type MailItem } from './mail.ts';
import * as m from '@/paraglide/messages.js';

interface Draft {
  to: string;
  cc: string;
  subject: string;
  body: string;
  files: { id: string; name: string }[];
  /** Made once for these words: sent twice by a double press, they leave once. */
  key: string;
}
/** What is being written, kept while the person looks elsewhere in Trame. */
const drafts = new Map<string, Draft>();
const NEW = 'new';
const start = (item?: MailItem): Draft => ({
  to: '',
  cc: '',
  subject: '',
  body: item?.draft ?? '',
  files: [],
  key: crypto.randomUUID(),
});
/** The answer the person began to change, when there is one. */
export const begun = (item: MailItem) => drafts.get(item.id);
export const answered = (item: MailItem) => drafts.delete(item.id);
const addresses = (said: string) => said.split(/[\s,;]+/).filter(Boolean);
const two = (n: number) => String(n).padStart(2, '0');
const clock = (d: Date) =>
  `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
function tomorrow() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return clock(d);
}

/**
 * A message being written, an answer or a new one: by the person, or by Trame's AI, which also joins the
 * files it is asked for. What leaves is what is shown here, and only when the person says so.
 */
export function Compose({
  mail,
  item,
  onGone,
}: Readonly<{ mail: Mail; item?: MailItem; onGone: () => void }>) {
  const { space, files, submit, refresh, toast } = useConsole();
  const slot = item?.id ?? NEW;
  const [draft, setDraft] = useState<Draft>(() => drafts.get(slot) ?? start(item));
  const usable = mail.boxes.filter(isOpen);
  const [from, setFrom] = useState(
    item?.box ?? (usable.some((b) => b.id === mail.box) ? mail.box! : (usable[0]?.id ?? '')),
  );
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState<'write' | 'send' | null>(null);
  const [picking, setPicking] = useState(false);
  const [copies, setCopies] = useState(Boolean(draft.cc));
  const [at, setAt] = useState<string | null>(null);
  const box: Box | undefined = mail.boxes.find((b) => b.id === from);

  function change(patch: Partial<Draft>) {
    setDraft((now) => {
      const next = { ...now, ...patch };
      drafts.set(slot, next);
      return next;
    });
  }
  const join = (id: string, name: string) =>
    setDraft((now) => {
      if (now.files.some((f) => f.id === id)) return now;
      const next = { ...now, files: [...now.files, { id, name }] };
      drafts.set(slot, next);
      return next;
    });
  const drop = useDrop({
    onUpload: async (upload, name) => {
      const added = await submit(
        { ops: [{ op: 'file.add', upload }] },
        m.toast_file_added({ name }),
      );
      const file = added?.effects.find((e) => e.kind === 'file.added');
      if (added?.state === 'applied' && file?.id) join(file.id, name);
    },
    onDuplicate: join,
  });

  async function write() {
    setBusy('write');
    try {
      const written = await call<{
        to: string[];
        subject: string;
        body: string;
        files: { id: string; name: string }[];
      }>('POST', `/v1/spaces/${space.id}/mail/write`, {
        said: said.trim() || m.mail_say_again(),
        body: draft.body,
        timeZone: myTimeZone(),
        ...(item ? { item: item.id } : {}),
      });
      change({
        body: written.body,
        ...(item
          ? {}
          : {
              to: written.to.length ? written.to.join(', ') : draft.to,
              subject: written.subject || draft.subject,
            }),
        files: [
          ...draft.files,
          ...written.files.filter((f) => !draft.files.some((g) => g.id === f.id)),
        ],
      });
      setSaid('');
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(null);
    }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    setBusy('send');
    try {
      await call('POST', `/v1/spaces/${space.id}/mail/send`, {
        box: from,
        to: item ? [] : addresses(draft.to),
        cc: addresses(draft.cc),
        subject: draft.subject,
        body: draft.body,
        files: draft.files.map((f) => f.id),
        timeZone: myTimeZone(),
        key: draft.key,
        ...(item ? { item: item.id } : {}),
        ...(at ? { at } : {}),
      });
      drafts.delete(slot);
      onGone();
      await refresh();
      toast(
        at
          ? m.mail_will_leave({ when: at.replace('T', ' '), box: box?.name ?? '' })
          : m.mail_left({ box: box?.name ?? '' }),
      );
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(null);
    }
  }

  const free: FileItem[] = files.filter(
    (f) => !f.missingSince && !draft.files.some((d) => d.id === f.id),
  );
  return (
    <form className="mail-w" onSubmit={(e) => void send(e)}>
      {mail.writes ? (
        <div className="mail-ask">
          <input
            className="finp"
            value={said}
            maxLength={2000}
            placeholder={item ? m.mail_ask_answer() : m.mail_ask_new()}
            aria-label={item ? m.mail_ask_answer() : m.mail_ask_new()}
            onChange={(e) => setSaid(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
              e.preventDefault();
              if (!busy && said.trim()) void write();
            }}
          />
          <button
            className="btn"
            type="button"
            disabled={busy !== null || (!said.trim() && !draft.body.trim())}
            aria-busy={busy === 'write'}
            onClick={() => void write()}
          >
            {busy === 'write'
              ? m.mail_writing()
              : draft.body.trim()
                ? m.mail_rephrase()
                : m.mail_write_it()}
          </button>
        </div>
      ) : null}
      {item ? null : (
        <>
          <label className="field">
            <span>{m.mail_to()}</span>
            <input
              className="finp"
              required
              inputMode="email"
              autoComplete="off"
              value={draft.to}
              placeholder={m.mail_to_hint()}
              onChange={(e) => change({ to: e.target.value })}
            />
          </label>
          {copies ? (
            <label className="field">
              <span>{m.mail_cc()}</span>
              <input
                className="finp"
                inputMode="email"
                autoComplete="off"
                value={draft.cc}
                onChange={(e) => change({ cc: e.target.value })}
              />
            </label>
          ) : (
            <button className="btn sm ghost mail-cc" type="button" onClick={() => setCopies(true)}>
              {m.mail_cc_add()}
            </button>
          )}
          <label className="field">
            <span>{m.mail_subject()}</span>
            <input
              className="finp"
              required
              maxLength={900}
              value={draft.subject}
              onChange={(e) => change({ subject: e.target.value })}
            />
          </label>
        </>
      )}
      <div className="draft" aria-busy={busy === 'write'}>
        <textarea
          required
          maxLength={50_000}
          value={draft.body}
          aria-label={m.mail_message()}
          placeholder={m.mail_message()}
          onChange={(e) => change({ body: e.target.value })}
        />
        <div className="joined">
          {draft.files.map((f) => (
            <span key={f.id} className="joint">
              <Icon name="i-clip" />
              <span>{f.name}</span>
              <button
                className="iconbtn"
                type="button"
                aria-label={m.mail_file_out({ name: f.name })}
                title={m.mail_file_out({ name: f.name })}
                onClick={() => change({ files: draft.files.filter((d) => d.id !== f.id) })}
              >
                <Icon name="i-x" />
              </button>
            </span>
          ))}
          <button className="btn sm" type="button" disabled={drop.busy} onClick={drop.pick}>
            <Icon name="i-upload" />
            {drop.busy ? m.files_dropping() : m.mail_join()}
          </button>
          {free.length ? (
            <button
              className="btn sm ghost"
              type="button"
              aria-expanded={picking}
              onClick={() => setPicking(!picking)}
            >
              <Icon name="i-file" />
              {m.files_pick()}
            </button>
          ) : null}
          {drop.picker}
          {picking && free.length ? (
            <select
              className="finp"
              value=""
              aria-label={m.files_pick()}
              onChange={(e) => {
                const file = free.find((f) => f.id === e.target.value);
                if (file) join(file.id, file.name);
                setPicking(false);
              }}
            >
              <option value="">{m.files_pick()}</option>
              {free.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          ) : null}
        </div>
        <div className="from">
          <BoxLogo box={box} />
          {item || usable.length < 2 ? (
            <span>
              {m.mail_from({ box: box?.name ?? '' })}
              {box?.email && box.email !== box.name ? ` · ${box.email}` : ''}
            </span>
          ) : (
            <select
              className="finp"
              value={from}
              aria-label={m.mail_from_which()}
              onChange={(e) => setFrom(e.target.value)}
            >
              {usable.map((b) => (
                <option key={b.id} value={b.id}>
                  {m.mail_from({ box: b.name })}
                  {b.email && b.email !== b.name ? ` · ${b.email}` : ''}
                </option>
              ))}
            </select>
          )}
        </div>
        {at !== null ? (
          <label className="when">
            <span>{m.mail_leaves_at()}</span>
            <input
              className="finp"
              type="datetime-local"
              required
              min={clock(new Date())}
              value={at}
              onChange={(e) => setAt(e.target.value)}
            />
          </label>
        ) : null}
        <div className="go">
          <button
            className="btn pri"
            type="submit"
            disabled={busy !== null || !box || !isOpen(box)}
            aria-busy={busy === 'send'}
          >
            <Icon name="i-send" />
            {busy === 'send' ? m.mail_sending() : at !== null ? m.mail_schedule() : m.mail_send()}
          </button>
          <button
            className="btn"
            type="button"
            aria-pressed={at !== null}
            onClick={() => setAt(at === null ? tomorrow() : null)}
          >
            {at === null ? m.mail_later() : m.mail_now()}
          </button>
        </div>
      </div>
      {box && !isOpen(box) ? <p className="err">{m.mail_box_closed({ name: box.name })}</p> : null}
    </form>
  );
}
