import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { canApply } from '@/shared/data/shapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { myTimeZone } from '@/shared/words/routines.ts';
import { useSheet } from '@/features/connections/index.ts';
import { answered, begun } from './Compose.tsx';
import { MailRow } from './MailRow.tsx';
import { useMail } from './MailSheet.tsx';
import { isOpen, useSorting, type Box, type Mail, type MailItem } from './mail.ts';
import * as m from '@/paraglide/messages.js';

/** On the home page: the messages that wait for an answer. Nothing for who connected no mailbox. */
export function HomeMail() {
  const { space, revision, refresh } = useConsole();
  const mail = useMail(revision);
  const { reading } = useSorting(space.id, mail?.boxes.filter(isOpen).length ?? 0, refresh);
  if (!mail?.boxes.length) return null;
  const waiting = mail.items.filter((i) => i.kind === 'reply');
  return (
    <>
      <div className="sec-h">
        <h3>{m.nav_mail()}</h3>
        <span className="n">{waiting.length}</span>
        <span className="sp" />
        <Link className="n" to="/s/$space/mail" params={{ space: space.id }}>
          {m.mail_see_all()}
        </Link>
      </div>
      <section className="blk mail">
        {waiting.slice(0, 3).map((i) => (
          <ToAnswer key={i.id} item={i} box={mail.boxes.find((b) => b.id === i.box)} />
        ))}
        {waiting.length ? null : (
          <div className="empty">{reading ? m.mail_reading() : m.mail_nothing()}</div>
        )}
      </section>
    </>
  );
}

/** An answer longer than this is read whole in its sheet before it leaves. */
const SHORT = 420;
function cut(text: string): string {
  if (text.length <= SHORT) return text;
  return text.slice(0, SHORT).trimEnd() + '…';
}

/** A message to answer, and the answer ready under it: it leaves only when the person says so. */
function ToAnswer({ item, box }: Readonly<{ item: MailItem; box: Box | undefined }>) {
  const { space, refresh, toast } = useConsole();
  const open = useSheet();
  const [busy, setBusy] = useState(false);
  const mine = begun(item);
  const body = (mine?.body ?? item.draft).trim();
  // Made once for this answer: a double press sends it once.
  const [key] = useState(() => mine?.key ?? crypto.randomUUID());
  // Long, or with files joined: read whole before it leaves.
  const whole = body.length > SHORT || Boolean(mine?.files.length);
  const shown = cut(body);
  const may = canApply(space.role) && item.from && box && isOpen(box);
  async function send() {
    setBusy(true);
    try {
      await call('POST', `/v1/spaces/${space.id}/mail/send`, {
        box: item.box,
        to: [],
        cc: [],
        subject: '',
        body,
        files: [],
        timeZone: myTimeZone(),
        key,
        item: item.id,
      });
      answered(item);
      await refresh();
      toast(m.mail_left({ box: box?.name ?? '' }));
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="mail-wait">
      <MailRow item={item} box={box} />
      {body && may ? (
        <div className="mail-ans">
          <p>
            <span className="sr">
              {m.mail_ready()}
              {'\u00a0: '}
            </span>
            {shown}
          </p>
          <div className="acts">
            {whole ? null : (
              <button
                className="btn sm pri"
                type="button"
                disabled={busy}
                aria-busy={busy}
                aria-label={m.mail_send_to({ name: item.name || item.from })}
                onClick={() => void send()}
              >
                <Icon name="i-send" />
                {busy ? m.mail_sending() : m.mail_send()}
              </button>
            )}
            <button
              className={`btn sm${whole ? ' pri' : ''}`}
              type="button"
              disabled={busy}
              onClick={() => open(`mail:${item.id}`)}
            >
              {whole ? m.mail_read_send() : m.edit()}
            </button>
          </div>
        </div>
      ) : null}
    </article>
  );
}

/** In an entry's sheet: the messages tied to it. */
export function EntryMail({ id }: Readonly<{ id: string }>) {
  const { space, revision } = useConsole();
  const [mail, setMail] = useState<Mail | null>(null);
  useEffect(() => {
    let here = true;
    call<Mail>('GET', `/v1/spaces/${space.id}/mail?entry=${id}`).then(
      (r) => here && setMail(r),
      () => undefined,
    );
    return () => {
      here = false;
    };
  }, [space.id, id, revision]);
  if (!mail?.items.length) return null;
  return (
    <>
      <div className="sh-sec">{m.mail_of_entry()}</div>
      <div className="blk mail">
        {mail.items.map((i) => (
          <MailRow key={i.id} item={i} box={mail.boxes.find((b) => b.id === i.box)} />
        ))}
      </div>
    </>
  );
}
