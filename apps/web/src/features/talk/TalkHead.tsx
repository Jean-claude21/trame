import { useState, useEffect, useRef } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { useConsole, failure } from '@/shared/data/context.tsx';
import { EyesButton } from './Eyes.tsx';
import { Strand } from '@/shared/ui/Strand.tsx';
import { useTalk, type Call, type TalkRow } from '@/shared/data/talk.ts';
import { Marked } from '@/shared/ui/Marked.tsx';
import { formatMoment } from '@/shared/words/routines.ts';
import * as m from '@/paraglide/messages.js';

export function Head({ page, bar = false }: Readonly<{ page: boolean; bar?: boolean }>) {
  const talk = useTalk();
  const { space } = useConsole();
  const navigate = useNavigate();
  const [past, setPast] = useState(false);
  return (
    <header className="talk-h">
      {talk.call && bar ? (
        <CallBar call={talk.call} />
      ) : talk.call ? (
        <Strand who={talk.call.who()} level={talk.call.level} />
      ) : talk.id && (talk.title || talk.said.length) ? (
        <Name key={talk.id} id={talk.id} title={talk.title} />
      ) : (
        <b className="talk-none-yet">{page ? null : m.talk_title()}</b>
      )}
      <button
        className="btn soft talk-b"
        type="button"
        aria-label={m.talk_past()}
        title={m.talk_past()}
        aria-expanded={past}
        onClick={() => setPast(!past)}
      >
        <Icon name="i-hist" />
        <span>{m.talk_past_short()}</span>
      </button>
      <button
        className="btn soft talk-b"
        type="button"
        aria-label={m.talk_new()}
        title={m.talk_new()}
        disabled={!talk.said.length}
        onClick={talk.start}
      >
        <Icon name="i-plus" />
        <span>{m.talk_new_short()}</span>
      </button>
      {page ? null : (
        <>
          <button
            className="iconbtn talk-wide"
            type="button"
            aria-label={m.talk_wide()}
            title={m.talk_wide()}
            onClick={() => {
              talk.setOpen(false);
              void navigate({ to: '/s/$space/talk', params: { space: space.id } });
            }}
          >
            <Icon name="i-expand" />
          </button>
          <button
            className="iconbtn"
            type="button"
            aria-label={m.talk_close()}
            title={m.talk_close()}
            onClick={() => talk.setOpen(false)}
          >
            <Icon name="i-x" />
          </button>
        </>
      )}
      {past ? <Past onClose={() => setPast(false)} /> : null}
    </header>
  );
}

/** The call: the thread moved by both voices, how long, the microphone and the way out. */
function CallBar({ call: c }: Readonly<{ call: Call }>) {
  const { mute, hangUp } = useTalk();
  const [now, setNow] = useState({ s: 0, who: null as 'person' | 'trame' | null });
  useEffect(() => {
    const t = setInterval(
      () => setNow({ s: Math.floor((Date.now() - c.since) / 1000), who: c.who() }),
      120,
    );
    return () => clearInterval(t);
  }, [c]);
  return (
    <>
      <Strand who={now.who} level={c.level} />
      <span className="num call-t" aria-hidden="true">
        {Math.floor(now.s / 60)}:{String(now.s % 60).padStart(2, '0')}
      </span>
      <button
        className={`iconbtn${c.muted ? ' off' : ''}`}
        type="button"
        aria-pressed={c.muted}
        aria-label={c.muted ? m.voice_unmute() : m.voice_mute()}
        title={c.muted ? m.voice_unmute() : m.voice_mute()}
        disabled={c.state === 'opening'}
        onClick={() => mute(!c.muted)}
      >
        <Icon name={c.muted ? 'i-micoff' : 'i-mic'} />
      </button>
      <EyesButton className="iconbtn" />
      <button
        className="iconbtn hang"
        type="button"
        aria-label={m.voice_end()}
        title={m.voice_end()}
        onClick={hangUp}
      >
        <Icon name="i-call" />
      </button>
    </>
  );
}

/** The conversation's name at rest; touched, it is written again. */
function Name({ id, title }: Readonly<{ id: string; title: string }>) {
  const [writing, setWriting] = useState(false);
  if (writing) return <Naming id={id} title={title} onDone={() => setWriting(false)} />;
  return (
    <button
      type="button"
      className="talk-name"
      title={m.talk_rename()}
      aria-label={`${title || m.talk_call()}, ${m.talk_rename()}`}
      onClick={() => setWriting(true)}
    >
      <span>{title || m.talk_call()}</span>
      <Icon name="i-pen" />
    </button>
  );
}
function Naming({
  id,
  title,
  onDone,
}: Readonly<{ id: string; title: string; onDone: (title?: string) => void }>) {
  const talk = useTalk();
  const { toast } = useConsole();
  const settled = useRef(false);
  async function save(next: string) {
    if (settled.current) return;
    settled.current = true;
    if (!next.trim() || next.trim() === title) return onDone();
    try {
      await talk.rename(id, next);
      onDone(next.trim());
    } catch (error) {
      toast(failure(error), { refused: true });
      onDone();
    }
  }
  return (
    <input
      className="finp talk-naming"
      defaultValue={title}
      maxLength={80}
      autoFocus
      aria-label={m.talk_rename()}
      onFocus={(e) => e.target.select()}
      onBlur={(e) => void save(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') void save(e.currentTarget.value);
        if (e.key === 'Escape') {
          e.stopPropagation();
          settled.current = true;
          onDone();
        }
      }}
    />
  );
}

/** Earlier conversations: found by what was said in them, named by the person. */
function Past({ onClose }: Readonly<{ onClose: () => void }>) {
  const talk = useTalk();
  const { space, toast } = useConsole();
  const [talks, setTalks] = useState<TalkRow[] | null>(null);
  const [query, setQuery] = useState('');
  const [naming, setNaming] = useState<string | null>(null);
  const [again, setAgain] = useState(0);
  const q = query.trim();
  useEffect(() => {
    let here = true;
    const wait = setTimeout(
      () =>
        call<{ talks: TalkRow[] }>(
          'GET',
          `/v1/spaces/${space.id}/talks${q ? `?q=${encodeURIComponent(q)}` : ''}`,
        )
          .then((r) => here && setTalks(r.talks))
          .catch((error: unknown) => here && toast(failure(error), { refused: true })),
      q ? 160 : 0,
    );
    return () => {
      here = false;
      clearTimeout(wait);
    };
  }, [space.id, toast, q, again]);
  // Calls without a name yet get theirs while the list is read.
  const unnamed = talks?.some((t) => !t.title) ?? false;
  const asked = useRef(false);
  useEffect(() => {
    if (!unnamed || asked.current) return;
    asked.current = true;
    call<{ named: number }>('POST', `/v1/spaces/${space.id}/talks/names`)
      .then(({ named }) => named && setAgain((n) => n + 1))
      .catch(() => undefined);
  }, [unnamed, space.id]);
  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);
  return (
    <>
      <div className="menu-catch" onClick={onClose} />
      <div className="talk-past" role="dialog" aria-label={m.talk_past()}>
        <label className="talk-find">
          <Icon name="i-search" />
          <input
            type="search"
            value={query}
            maxLength={120}
            placeholder={m.talk_find()}
            aria-label={m.talk_find()}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {talks === null ? null : talks.length ? (
          <ul>
            {talks.map((t) => (
              <li key={t.id} className={t.id === talk.id ? 'on' : ''}>
                {naming === t.id ? (
                  <Naming
                    id={t.id}
                    title={t.title}
                    onDone={(title) => {
                      setNaming(null);
                      if (title)
                        setTalks(
                          (all) => all?.map((x) => (x.id === t.id ? { ...x, title } : x)) ?? null,
                        );
                    }}
                  />
                ) : (
                  <>
                    <button
                      type="button"
                      className="talk-row"
                      onClick={() => {
                        void talk
                          .load(t.id)
                          .catch((error: unknown) => toast(failure(error), { refused: true }));
                        onClose();
                      }}
                    >
                      <Icon name={t.callSeconds ? 'i-call' : 'i-chat'} />
                      <span>
                        <b>
                          <Marked text={t.title || m.talk_call()} query={q} />
                        </b>
                        {t.found ? (
                          <small>
                            <Marked text={t.found} query={q} />
                          </small>
                        ) : null}
                        <small>
                          {formatMoment(t.updatedAt)}
                          {t.callSeconds ? ` · ${lasted(t.callSeconds)}` : ''}
                        </small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="iconbtn"
                      aria-label={`${m.talk_rename()} : ${t.title || m.talk_call()}`}
                      title={m.talk_rename()}
                      onClick={() => setNaming(t.id)}
                    >
                      <Icon name="i-pen" />
                    </button>
                    <button
                      type="button"
                      className="iconbtn"
                      aria-label={`${m.talk_forget()} : ${t.title || m.talk_call()}`}
                      title={m.talk_forget()}
                      onClick={async () => {
                        try {
                          await talk.forget(t.id);
                          setTalks((all) => all?.filter((x) => x.id !== t.id) ?? null);
                          toast(m.talk_forgotten());
                        } catch (error) {
                          toast(failure(error), { refused: true });
                        }
                      }}
                    >
                      <Icon name="i-x" />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">{q ? m.talk_find_none({ q }) : m.talk_past_none()}</p>
        )}
      </div>
    </>
  );
}
/** « 4 min », or « moins d’une minute ». */
const lasted = (seconds: number) =>
  seconds >= 60 ? m.talk_minutes({ minutes: Math.round(seconds / 60) }) : m.talk_short();
