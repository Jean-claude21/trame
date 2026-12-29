import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { call } from '@/console/api.ts';
import { useConsole } from '@/console/context.tsx';
import { MailRow } from './MailRow.tsx';
import { useMail } from './MailSheet.tsx';
import { isOpen, useSorting, type Mail } from './mail.ts';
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
          <MailRow key={i.id} item={i} box={mail.boxes.find((b) => b.id === i.box)} />
        ))}
        {waiting.length ? null : (
          <div className="empty">{reading ? m.mail_reading() : m.mail_nothing()}</div>
        )}
      </section>
    </>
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
