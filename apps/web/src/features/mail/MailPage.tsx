import { useState, type FormEvent } from 'react';
import { useSearch } from '@tanstack/react-router';
import { Icon, Mascot } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { OnDevice } from '@/shared/ui/OnDevice.tsx';
import { PageHead } from '@/shared/ui/PageHead.tsx';
import { useSheet } from '@/features/connections/index.ts';
import { AddBoxes } from './Boxes.tsx';
import { BoxLogo, MailLine, MailRow } from './MailRow.tsx';
import {
  groupsOf,
  isOpen,
  useSorting,
  whenOf,
  type Found,
  type Leaving,
  type Mail,
  type MailItem,
} from './mail.ts';
import * as m from '@/paraglide/messages.js';

type Tab = 'main' | 'tied' | 'sent';

/** « Courrier » (spec 095): what matters across the person's mailboxes, never a whole mailbox. */
export function MailPage({ mail }: Readonly<{ mail: Mail }>) {
  const { viewer, space, refresh, toast, submit } = useConsole();
  const open = useSheet();
  const shown = useSearch({ strict: false }) as { add?: string };
  const [tab, setTab] = useState<Tab>('main');
  const [only, setOnly] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ q: string; letters: Found[] } | null>(null);
  const [seeking, setSeeking] = useState(false);
  const { reading, last, sort } = useSorting(space.id, mail.boxes.filter(isOpen).length, refresh);
  const boxOf = (id: string) => mail.boxes.find((b) => b.id === id);

  if (!mail.boxes.length)
    return (
      <>
        <PageHead title={m.nav_mail()} />
        <div className="pb mail">
          <div className="mail-empty">
            <Mascot kind={viewer.mascot} mood="listen" />
            <h2>{m.mail_none_title()}</h2>
            <p>{m.mail_none_lead()}</p>
          </div>
          <div className="mail-add">
            <AddBoxes mail={mail} />
          </div>
        </div>
      </>
    );

  const words = query.trim().toLowerCase();
  const kept = <T extends { box: string }>(list: T[], text: (one: T) => string) =>
    list.filter(
      (one) => (!only || one.box === only) && (!words || text(one).toLowerCase().includes(words)),
    );
  const items = kept(mail.items, (i) => `${i.name} ${i.from} ${i.subject} ${i.summary}`);
  const leaving = (l: Leaving) => `${l.to.join(' ')} ${l.subject} ${l.why}`;
  const closed = mail.boxes.filter((b) => !b.paused && b.state !== 'connected');

  async function seek(event: FormEvent) {
    event.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSeeking(true);
    try {
      const { letters } = await call<{ letters: Found[] }>(
        'GET',
        `/v1/spaces/${space.id}/mail/search?q=${encodeURIComponent(q)}`,
      );
      setFound({ q, letters });
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setSeeking(false);
    }
  }
  async function take(letter: Found) {
    try {
      const { id } = await call<{ id: string }>('POST', `/v1/spaces/${space.id}/mail/take`, {
        box: letter.box,
        message: letter.id,
      });
      open(`mail:${id}`);
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  const rows = (list: MailItem[]) =>
    list.map((i) => (
      <MailRow key={i.id} item={i} box={boxOf(i.box)} open={shown.add === `mail:${i.id}`} />
    ));
  const waiting = mail.items.filter((i) => i.kind === 'reply' && i.state !== 'done').length;
  const opened = mail.boxes.filter(isOpen).length;
  const go = (to: Tab) => {
    setTab(to);
    setFound(null);
  };
  const TABS: [Tab, string][] = [
    ['main', m.mail_tab_main()],
    ['tied', m.mail_tab_tied()],
    ['sent', m.mail_tab_sent()],
  ];

  let list;
  if (found && found.q === query.trim()) {
    const letters = found.letters.filter((l) => !only || l.box === only);
    list = letters.length ? (
      <Group name={m.mail_in_boxes()} count={letters.length}>
        {letters.map((l) => (
          <button key={`${l.box}${l.id}`} className="ml" type="button" onClick={() => void take(l)}>
            <MailLine
              box={boxOf(l.box)}
              who={l.name || l.from}
              subject={l.subject}
              at={whenOf(l.date)}
            />
          </button>
        ))}
      </Group>
    ) : (
      <p className="mail-none">{m.mail_not_found({ q: found.q })}</p>
    );
  } else if (tab === 'sent') {
    const later = kept(mail.scheduled, leaving);
    const gone = kept(mail.sent, leaving);
    list = (
      <>
        {later.length ? (
          <Group name={m.mail_scheduled()} count={later.length}>
            {later.map((l) => (
              <LeavingRow key={l.id} leaving={l} mail={mail}>
                <button
                  className="btn sm"
                  type="button"
                  onClick={() =>
                    void submit(
                      { ops: [{ op: 'routine.delete', routine: l.id }] },
                      m.mail_cancelled(),
                    )
                  }
                >
                  {m.mail_cancel_sending()}
                </button>
              </LeavingRow>
            ))}
          </Group>
        ) : null}
        {gone.length ? (
          <Group name={m.mail_sent()} count={gone.length}>
            {gone.map((l) => (
              <LeavingRow key={l.id} leaving={l} mail={mail}>
                {l.state && l.state !== 'done' ? (
                  <span className={`state ${l.state === 'failed' ? 'bad' : 'warn'}`}>
                    <i />
                    {l.state === 'failed' ? m.mail_state_failed() : m.mail_state_waiting()}
                  </span>
                ) : null}
              </LeavingRow>
            ))}
          </Group>
        ) : null}
        {!later.length && !gone.length ? <p className="mail-none">{m.mail_sent_none()}</p> : null}
      </>
    );
  } else {
    const tied = new Map<string, MailItem[]>();
    for (const i of items) {
      const key = i.entry?.title ?? (i.maybe.length ? '' : null);
      if (key !== null) tied.set(key, [...(tied.get(key) ?? []), i]);
    }
    const groups =
      tab === 'main'
        ? groupsOf(items)
        : [...tied]
            .sort(([a], [b]) => Number(!a) - Number(!b))
            .map(([title, of]) => ({ name: title || m.mail_which(), items: of }));
    list = (
      <>
        {groups.map((g) => (
          <Group key={g.name} name={g.name} count={g.items.length}>
            {rows(g.items)}
          </Group>
        ))}
        {groups.length ? null : (
          <p className="mail-none">
            {words
              ? m.mail_search_hint()
              : reading
                ? m.mail_reading()
                : tab === 'tied'
                  ? m.mail_tied_none()
                  : m.mail_nothing()}
          </p>
        )}
        {tab === 'main' && !words && mail.rest ? (
          <p className="mail-rest">{m.mail_rest({ count: mail.rest })}</p>
        ) : null}
      </>
    );
  }

  return (
    <>
      <PageHead title={m.nav_mail()} sub={m.mail_sub()}>
        <button className="btn" type="button" onClick={() => open('mail-boxes')}>
          <Icon name="i-gear" />
          <span>{m.mail_boxes()}</span>
        </button>
        <button className="btn pri" type="button" onClick={() => open('mail-new')}>
          <Icon name="i-pen" />
          <span>{m.mail_write()}</span>
        </button>
      </PageHead>
      <div className="mail-now" role="group" aria-label={m.mail_now()}>
        <button type="button" onClick={() => go('main')}>
          <b>{waiting}</b>
          <span>{m.mail_now_answer()}</span>
        </button>
        <button type="button" onClick={() => go('sent')}>
          <b>{mail.scheduled.length}</b>
          <span>{m.mail_now_later({ count: mail.scheduled.length })}</span>
        </button>
        <button type="button" onClick={() => open('mail-boxes')}>
          <b>{opened}</b>
          <span>{m.mail_now_boxes({ count: opened })}</span>
        </button>
      </div>
      <div className="vtabs" role="tablist" aria-label={m.nav_mail()}>
        {TABS.map(([key, name]) => (
          <button
            key={key}
            className={`vt${tab === key ? ' on' : ''}`}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => go(key)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="pb mail">
        {closed.map((b) => (
          <div key={b.id} className="banner off">
            <BoxLogo box={b} />
            <p>{m.mail_box_closed({ name: b.name })}</p>
            <button className="btn sm" type="button" onClick={() => open(`tool:${b.id}`)}>
              {m.mail_box_settle()}
            </button>
          </div>
        ))}
        {(last?.closed ?? [])
          .filter((c) => !closed.some((b) => b.id === c.box))
          .map((c) => (
            <div key={c.box} className="banner off">
              <BoxLogo box={boxOf(c.box)} />
              <p>{m.mail_box_silent({ name: boxOf(c.box)?.name ?? c.box })}</p>
              <button className="btn sm" type="button" onClick={() => void sort(true)}>
                {m.mail_again()}
              </button>
            </div>
          ))}
        {last?.unsorted ? (
          <div className="banner off">
            <p>{m.mail_unsorted()}</p>
            <button className="btn sm" type="button" onClick={() => void sort(true)}>
              {m.mail_again()}
            </button>
          </div>
        ) : null}
        <div className="mailbar">
          {mail.boxes.length > 1 ? (
            <div className="seg boxes" role="group" aria-label={m.mail_boxes()}>
              {[null, ...mail.boxes].map((b) => (
                <button
                  key={b?.id ?? 'all'}
                  className={(b?.id ?? null) === only ? 'on' : ''}
                  type="button"
                  aria-pressed={(b?.id ?? null) === only}
                  onClick={() => setOnly(b?.id ?? null)}
                >
                  {b ? (
                    <>
                      <BoxLogo box={b} />
                      {b.name}
                    </>
                  ) : (
                    m.mail_all_boxes()
                  )}
                </button>
              ))}
            </div>
          ) : null}
          <form className="find" role="search" onSubmit={(e) => void seek(e)}>
            <Icon name="i-search" />
            <input
              type="search"
              value={query}
              maxLength={200}
              placeholder={m.mail_find()}
              aria-label={m.mail_find()}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query.trim() ? (
              <button className="btn sm" type="submit" disabled={seeking} aria-busy={seeking}>
                {m.mail_find_go()}
              </button>
            ) : null}
          </form>
          <button
            className="iconbtn"
            type="button"
            disabled={reading}
            aria-busy={reading}
            aria-label={m.mail_read_now()}
            title={m.mail_read_now()}
            onClick={() => void sort(true)}
          >
            <Icon name="i-refresh" />
          </button>
        </div>
        <p className="mail-fresh" role="status">
          {reading ? (
            m.mail_reading()
          ) : mail.sortedAt ? (
            <OnDevice>{m.mail_read_at({ when: whenOf(mail.sortedAt) })}</OnDevice>
          ) : null}
        </p>
        {list}
      </div>
    </>
  );
}

function Group({
  name,
  count,
  children,
}: Readonly<{ name: string; count: number; children: React.ReactNode }>) {
  return (
    <section className="mg">
      <h2>
        {name}
        <span>{count}</span>
      </h2>
      <div className="blk">{children}</div>
    </section>
  );
}

function LeavingRow({
  leaving,
  mail,
  children,
}: Readonly<{ leaving: Leaving; mail: Mail; children?: React.ReactNode }>) {
  return (
    <div className="ml">
      <MailLine
        box={mail.boxes.find((b) => b.id === leaving.box)}
        who={leaving.to.join(', ') || leaving.why}
        subject={leaving.subject}
        at={
          leaving.state
            ? whenOf(leaving.at)
            : `${whenOf(leaving.at)} ${leaving.at.slice(11, 16)}`.trim()
        }
      >
        {leaving.files ? (
          <span className="boxline">
            <Icon name="i-clip" />
            {m.mail_files_count({ count: leaving.files })}
          </span>
        ) : null}
        {children}
      </MailLine>
    </div>
  );
}
