import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { canApply, type Value } from '@/shared/data/shapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { SheetHead, useClose } from '@/shared/ui/SheetHead.tsx';
import { formatValue, typeById } from '@/shared/words/format.ts';
import { Compose } from './Compose.tsx';
import { BoxLogo } from './MailRow.tsx';
import { whenOf, type Mail, type MailItem } from './mail.ts';
import * as m from '@/paraglide/messages.js';

interface Whole {
  item: MailItem;
  text: string;
  to: string[];
  files: { n: number; name: string; type: string; size: number | null }[];
  /** Why the mailbox did not give it, when it did not. */
  closed: string | null;
}

/** The mailboxes, for a sheet opened from any page. */
export function useMail(version = 0): Mail | null {
  const { space } = useConsole();
  const [mail, setMail] = useState<Mail | null>(null);
  useEffect(() => {
    let here = true;
    call<Mail>('GET', `/v1/spaces/${space.id}/mail`).then(
      (r) => here && setMail(r),
      () => undefined,
    );
    return () => {
      here = false;
    };
  }, [space.id, version]);
  return mail;
}

/** One message: what it says in short, what it changes, its own words, and the answer. */
export function MailSheet({ id }: Readonly<{ id: string }>) {
  const { space, structure, refresh, toast } = useConsole();
  const close = useClose();
  const mail = useMail();
  const [whole, setWhole] = useState<Whole | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kept, setKept] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [answering, setAnswering] = useState(false);
  // Read in the mailbox once: a write elsewhere does not ask it again.
  useEffect(() => {
    let here = true;
    call<Whole>('GET', `/v1/me/mail/${id}`).then(
      (r) => here && setWhole(r),
      (e: unknown) => here && setError(failure(e)),
    );
    return () => {
      here = false;
    };
  }, [id]);

  if (error)
    return (
      <aside className="sheet on mail">
        <SheetHead title={m.nav_mail()} />
        <div className="sh-b">
          <p className="err">{error}</p>
        </div>
      </aside>
    );
  if (!whole || !mail)
    return (
      <aside className="sheet on mail" aria-busy="true">
        <SheetHead title={m.nav_mail()} />
        <div className="sh-b">
          <p className="muted" role="status">
            {m.mail_opening()}
          </p>
        </div>
      </aside>
    );
  const { item, text, files, closed } = whole;
  const box = mail.boxes.find((b) => b.id === item.box);
  const set = (next: MailItem) => setWhole((w) => w && { ...w, item: next });

  async function act(run: () => Promise<unknown>, done?: string, leave = false) {
    setBusy(true);
    try {
      await run();
      if (leave) close();
      await refresh();
      if (done) toast(done);
    } catch (e) {
      toast(failure(e), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  const patch = (body: Record<string, unknown>) =>
    call<MailItem>('PATCH', `/v1/me/mail/${id}`, body).then(set);
  const decide = (verb: 'accept' | 'refuse') =>
    act(
      async () => {
        await call('POST', `/v1/spaces/${item.spaceId}/changes/${item.change!.id}/${verb}`);
        set({ ...item, change: null });
      },
      verb === 'accept' ? m.toast_accepted() : m.toast_refused(),
    );
  const keep = (n: number, name: string) =>
    act(async () => {
      const { known } = await call<{ known: boolean }>('POST', `/v1/me/mail/${id}/files/${n}`);
      toast(known ? m.toast_file_known({ name }) : m.toast_file_added({ name }));
      setKept((k) => [...k, n]);
    });
  const type = typeById(structure, item.entry?.type ?? null);
  const show = (key: string, value: Value | undefined) => {
    const field = type?.fields.find((f) => f.key === key);
    const said = field ? formatValue(field, value, structure.people) : String(value ?? '');
    return said || m.mail_was_empty();
  };
  const mayAnswer = canApply(space.role) && item.from;

  return (
    <aside className="sheet on mail" aria-label={item.subject || m.mail_no_subject()}>
      <SheetHead title={item.name || item.from}>
        {item.url?.startsWith('https://') ? (
          <a className="btn sm" href={item.url} target="_blank" rel="noopener noreferrer">
            <BoxLogo box={box} />
            {m.mail_open_there()}
          </a>
        ) : null}
      </SheetHead>
      <div className="sh-b">
        <div className="mail-lead">
          <h3>{item.subject || m.mail_no_subject()}</h3>
          <span className="boxline">
            <BoxLogo box={box} />
            {m.mail_received({ box: box?.name ?? '', from: item.from, when: whenOf(item.date) })}
          </span>
        </div>
        {item.summary ? (
          <>
            <div className="sh-sec">{m.mail_summary()}</div>
            <div className="sumup">{item.summary}</div>
          </>
        ) : null}
        {item.maybe.length ? (
          <>
            <div className="sh-sec">{m.mail_which()}</div>
            <div className="chg">
              <p className="dim">{m.mail_which_lead()}</p>
              <div className="picks">
                {item.maybe.map((e) => (
                  <button
                    key={e.id}
                    className="btn sm"
                    type="button"
                    disabled={busy}
                    onClick={() => void act(() => patch({ entry: e.id }))}
                  >
                    {e.title}
                  </button>
                ))}
                <button
                  className="btn sm ghost"
                  type="button"
                  disabled={busy}
                  onClick={() => void act(() => patch({ entry: null }))}
                >
                  {m.mail_which_none()}
                </button>
              </div>
            </div>
          </>
        ) : null}
        {item.entry ? (
          <>
            <div className="sh-sec">{m.mail_entry()}</div>
            <div className="mail-tied">
              <Link
                className="elink"
                to="/s/$space"
                params={{ space: item.spaceId }}
                search={{ e: item.entry.id }}
              >
                {item.entry.title}
                {type ? <span className="muted">{type.name}</span> : null}
              </Link>
              <button
                className="btn sm ghost"
                type="button"
                disabled={busy}
                onClick={() => void act(() => patch({ entry: null }))}
              >
                {m.mail_untie()}
              </button>
            </div>
          </>
        ) : null}
        {item.change ? (
          <>
            <div className="sh-sec">{m.mail_change()}</div>
            <div className="chg">
              {Object.entries(item.change.values).map(([key, value]) => (
                <div key={key} className="to">
                  <span className="muted">
                    {type?.fields.find((f) => f.key === key)?.label ?? key}
                  </span>
                  <span className="dim">{show(key, item.change!.before[key])}</span>
                  <Icon name="i-chev" />
                  <b>{show(key, value)}</b>
                </div>
              ))}
              {canApply(space.role) ? (
                <div className="acts">
                  <button
                    className="btn sm pri"
                    type="button"
                    disabled={busy}
                    onClick={() => void decide('accept')}
                  >
                    {m.accept()}
                  </button>
                  <button
                    className="btn sm"
                    type="button"
                    disabled={busy}
                    onClick={() => void decide('refuse')}
                  >
                    {m.refuse()}
                  </button>
                </div>
              ) : null}
            </div>
          </>
        ) : null}
        <div className="sh-sec">{m.mail_message()}</div>
        {closed === null ? (
          <div className="orig">{text || m.mail_no_text()}</div>
        ) : (
          <p className="note">{m.mail_text_closed({ box: box?.name ?? '' })}</p>
        )}
        {files.map((f) => (
          <div key={f.n} className="clip">
            <Icon name="i-clip" />
            <span>{f.name}</span>
            {box?.files ? (
              <button
                className="btn sm"
                type="button"
                disabled={busy || kept.includes(f.n)}
                onClick={() => void keep(f.n, f.name)}
              >
                {kept.includes(f.n) ? m.mail_file_kept() : m.mail_file_keep()}
              </button>
            ) : (
              <small className="muted">{m.mail_file_there()}</small>
            )}
          </div>
        ))}
        {mayAnswer && (item.draft || answering) ? (
          <>
            <div className="sh-sec">{item.draft ? m.mail_ready() : m.mail_answer()}</div>
            <Compose key={item.id} mail={mail} item={item} onGone={close} />
          </>
        ) : null}
        <div className="acts mail-end">
          {mayAnswer && !item.draft && !answering ? (
            <button className="btn sm pri" type="button" onClick={() => setAnswering(true)}>
              {m.mail_answer()}
            </button>
          ) : null}
          {item.state === 'open' ? (
            <button
              className="btn sm"
              type="button"
              disabled={busy}
              onClick={() => void act(() => patch({ state: 'done' }), m.mail_put_away(), true)}
            >
              {m.mail_done()}
            </button>
          ) : (
            <button
              className="btn sm"
              type="button"
              disabled={busy}
              onClick={() => void act(() => patch({ state: 'open' }), m.mail_back())}
            >
              {m.mail_bring_back()}
            </button>
          )}
          <button
            className="btn sm ghost"
            type="button"
            disabled={busy}
            onClick={() =>
              void act(() => patch({ never: true }), m.mail_silenced({ from: item.from }), true)
            }
          >
            {m.mail_silence()}
          </button>
        </div>
      </div>
    </aside>
  );
}

/** « Écrire »: a new message, from the mailbox of one's choice. */
export function NewMailSheet() {
  const mail = useMail();
  const close = useClose();
  return (
    <aside className="sheet on mail" aria-label={m.mail_new()} aria-busy={!mail}>
      <SheetHead title={m.mail_new()} />
      <div className="sh-b">
        {mail?.boxes.length ? <Compose mail={mail} onGone={close} /> : null}
        {mail && !mail.boxes.length ? <p className="muted">{m.mail_none_lead()}</p> : null}
      </div>
    </aside>
  );
}
