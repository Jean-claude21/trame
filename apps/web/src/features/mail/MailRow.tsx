import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { OnDevice } from '@/shared/ui/OnDevice.tsx';
import { logoOf, whenOf, type Box, type MailItem } from './mail.ts';
import * as m from '@/paraglide/messages.js';

export const BoxLogo = ({ box }: Readonly<{ box: Box | undefined }>) => (
  <Icon className={logoOf(box) === 'i-mail' ? 'ico bl' : 'bl'} name={logoOf(box)} />
);

/** What a row of the mail always says: who, about what, when, and from which mailbox. */
export function MailLine({
  box,
  who,
  subject,
  at,
  text,
  children,
}: Readonly<{
  box: Box | undefined;
  who: string;
  subject: string;
  at: string;
  text?: string;
  children?: ReactNode;
}>) {
  return (
    <>
      <BoxLogo box={box} />
      <span className="who">
        <b>{who}</b>
        <span>{subject || m.mail_no_subject()}</span>
      </span>
      <time>
        <OnDevice>{at}</OnDevice>
      </time>
      {text ? <p>{text}</p> : null}
      <span className="more">
        {box ? <span>{box.name}</span> : null}
        {children}
      </span>
    </>
  );
}

/** One message sorted; it opens beside the page. */
export function MailRow({
  item,
  box,
  open,
}: Readonly<{ item: MailItem; box: Box | undefined; open?: boolean }>) {
  return (
    <Link
      className={`ml${open ? ' on' : ''}`}
      to="."
      search={(prev: Record<string, unknown>) => ({
        ...prev,
        add: `mail:${item.id}`,
        e: undefined,
        f: undefined,
      })}
    >
      <MailLine
        box={box}
        who={item.name || item.from}
        subject={item.subject}
        at={whenOf(item.date)}
        text={item.summary}
      >
        {item.entry ? <span className="chip">{item.entry.title}</span> : null}
        {item.maybe.length ? (
          <span className="state warn">
            <i />
            {m.mail_which()}
          </span>
        ) : null}
        {item.change ? (
          <span className="state acc">
            <i />
            {m.mail_change()}
          </span>
        ) : null}
        {item.state === 'done' ? (
          <span className="state">
            <i />
            {m.mail_done_state()}
          </span>
        ) : null}
      </MailLine>
    </Link>
  );
}
