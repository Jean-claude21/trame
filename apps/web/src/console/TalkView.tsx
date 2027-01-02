import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { Icon, Mascot } from '@trame/design';
import { aloud, placedIn, unplaced } from '@trame/render';
import { Placing } from '@/render/fences.tsx';
import { errorText } from '@/account/errors.ts';
import { call, canApply, type Change } from './api.ts';
import { Followed } from './Followed.tsx';
import { ComputerCard } from './ComputerCard.tsx';
import { BrowserCard } from './BrowserCard.tsx';
import { ConnectCard } from './ConnectCard.tsx';
import { WorkShown } from './WorkCard.tsx';
import { failure, KeptFile, useConsole } from './context.tsx';
import { summaryOf } from './format.ts';
import { Markdown } from '@/render/Markdown.tsx';
import { useOpenEntry } from './open.ts';
import { CallEnd, CallView } from './Calling.tsx';
import { EyesButton, EyesView } from './Eyes.tsx';
import { Strand } from './Strand.tsx';
import {
  drawings,
  movedOn,
  useTalk,
  wordsOf,
  type Call,
  type Said,
  type Shown,
  type TalkRow,
} from './talk.ts';
import { Listen, NoteBar, NoteButton } from './VoiceNote.tsx';
import { ServicesList } from './ServicesSection.tsx';
import { useSheet } from './ToolRows.tsx';
import { Marked } from './finding.tsx';
import { formatMoment } from './routines.ts';
import type { ToolCall } from './tools.ts';
import { WaitingCall } from './ToolSheet.tsx';
import { Drawing } from './Drawing.tsx';
import { Gave, GiveButton, GivingRow, useGiving } from './Giving.tsx';
import { Used, Working } from './AtWork.tsx';
import { shapeOf, visualName } from './VisualBlock.tsx';
import { AsksBelow } from './AsksBelow.tsx';
import { AiNearEnd } from './AiToday.tsx';
import { ServicesAsked } from './ServiceWork.tsx';
import * as m from '@/paraglide/messages.js';

const WORK: Record<string, () => string> = {
  find: m.talk_w_find,
  count: m.talk_w_find,
  show: m.talk_w_show,
  look: m.talk_w_show,
  skill: m.talk_w_show,
  draw: m.talk_w_draw,
  tools: m.talk_w_tools,
  search_web: m.talk_w_web,
  remember: m.talk_w_write,
  change: m.talk_w_write,
  schedule: m.talk_w_write,
  delegate: m.talk_w_delegate,
  upload: m.talk_w_write,
  keep_file: m.talk_w_write,
  take_photo: m.talk_w_photo,
  decide: m.talk_w_write,
  shape: m.talk_w_shape,
  manage: m.talk_w_manage,
  confirm: m.talk_w_manage,
};
export const workText = (tool: string) =>
  tool === '' ? m.talk_thinking() : (WORK[tool]?.() ?? m.talk_w_tool({ tool }));

/**
 * The conversation (mockup « conversation ») : what is shown on top, the drawings kept, the words, the
 * field and the thread. Beside a page, on its own page or in the desktop window, by its own width.
 */
export function TalkView({ page = false }: Readonly<{ page?: boolean }>) {
  const talk = useTalk();
  const { structure } = useConsole();
  const all = drawings(talk.said);
  const shown = all.find((d) => d.id === talk.on);
  const giving = useGiving();
  // Aloud, the face first; the written conversation is one touch away, until the next call.
  const [words, setWords] = useState(false);
  const inCall = talk.call !== null;
  useEffect(() => setWords(false), [inCall]);
  const face = inCall ? !words : talk.recap !== null;
  if (face)
    return (
      <div className={`talk${page ? ' page' : ''}${giving.over ? ' over' : ''}`} {...giving.drop}>
        <Head page={page} />
        {inCall ? <CallView onWords={() => setWords(true)} /> : <CallEnd />}
      </div>
    );
  return (
    <div
      className={`talk${shown ? ' shows' : ''}${page ? ' page' : ''}${giving.over ? ' over' : ''}`}
      {...giving.drop}
    >
      <Head page={page} bar />
      <div className="talk-in">
        {shown ? (
          <div className="talk-see">
            <Drawing shown={shown} className="surface" onClose={() => talk.look(null)} />
            {all.length > 1 ? (
              <div className="trail">
                {all.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className={d.id === talk.on ? 'on' : ''}
                    aria-pressed={d.id === talk.on}
                    onClick={() => talk.look(d.id)}
                  >
                    <Icon name={shapeOf(d.visual).icon} />
                    <span>{visualName(d.visual, structure)}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        <div className="talk-say">
          <Words />
          <EyesView />
          <AiNearEnd />
          <Field />
        </div>
      </div>
    </div>
  );
}

function Head({ page, bar = false }: Readonly<{ page: boolean; bar?: boolean }>) {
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

/** What was said, the last words in sight. */
function Words() {
  const talk = useTalk();
  const box = useRef<HTMLDivElement>(null);
  // Follows the words as they come, unless the person went up to read.
  const follow = useRef(true);
  const asked = talk.said.filter((s) => s.who === 'person').length;
  useLayoutEffect(() => {
    follow.current = true;
  }, [asked]);
  useLayoutEffect(() => {
    if (follow.current && box.current) toTheEnd(box.current, talk.call !== null);
  }, [talk.said, talk.work, talk.error, talk.call]);
  // Opened large or closed, a drawing keeps its place in sight.
  const seen = useRef(talk.on);
  useLayoutEffect(() => {
    const id = talk.on ?? seen.current;
    seen.current = talk.on;
    if (id)
      box.current
        ?.querySelector(`[data-drawing="${CSS.escape(id)}"]`)
        ?.scrollIntoView({ block: 'nearest' });
  }, [talk.on]);
  return (
    <div
      className="words"
      ref={box}
      onScroll={(e) => {
        const el = e.currentTarget;
        const last = [...el.querySelectorAll<HTMLElement>('.me')].at(-1);
        follow.current =
          el.scrollHeight - el.scrollTop - el.clientHeight < 60 ||
          Boolean(last && Math.abs(last.offsetTop - el.offsetTop - 12 - el.scrollTop) < 4);
      }}
    >
      {talk.said.length ? null : <Start />}
      <div className="wlist" role="log" aria-live="polite" aria-busy={talk.work !== null}>
        {talk.said.map((s, i) => (
          <Turn key={i} said={s} at={i} coming={talk.work !== null && i === talk.said.length - 1} />
        ))}
      </div>
      {talk.work !== null ? (
        <p className="job" role="status">
          <Bird mood="think" />
          <Working work={talk.work} service={talk.service} />
        </p>
      ) : talk.call ? (
        <p className="job still" role="status">
          {talk.call.state === 'opening'
            ? m.voice_opening()
            : talk.call.muted
              ? m.voice_muted()
              : m.voice_listening()}
        </p>
      ) : null}
      {talk.error ? (
        <p className="err" role="alert">
          {errorText(talk.error)}
        </p>
      ) : null}
      <AsksBelow box={box} />
    </div>
  );
}

/**
 * To the last words, but never past what was asked: a long answer is read from its start. Aloud, one
 * follows what is being said.
 */
export function toTheEnd(box: HTMLElement, aloud: boolean) {
  const me = [...box.querySelectorAll<HTMLElement>('.me')].at(-1);
  const top = me ? me.offsetTop - box.offsetTop - 12 : Infinity;
  box.scrollTop = aloud ? box.scrollHeight : Math.min(box.scrollHeight, top);
}

/** The person's mascot, beside what Trame says. */
function Bird({ mood }: Readonly<{ mood: 'rest' | 'think' | 'joy' }>) {
  const { viewer } = useConsole();
  return (
    <span className="talk-pal" aria-hidden="true">
      <Mascot kind={viewer.mascot} mood={mood} />
    </span>
  );
}

/** One turn of the conversation; `at` is its place in it, `whole` when it stands alone on a call. */
export function Turn({
  said,
  at,
  coming,
  whole = false,
}: Readonly<{ said: Said; at: number; coming: boolean; whole?: boolean }>) {
  const open = useOpenEntry();
  const talk = useTalk();
  if (said.who === 'person')
    return (
      <div className="me">
        <span className="sr">{m.talk_you()} : </span>
        {said.shown.map((s) => (s.kind === 'file' ? <Gave key={s.id} file={s} /> : null))}
        {said.text}
      </div>
    );
  const text = wordsOf(said);
  if (!text && !said.shown.length && !said.cut) return null;
  const inside = new Set(placedIn(text));
  // Beside one opened large, the others are only named.
  const here = drawings([said]);
  const draw = (id: string) => {
    const shown = here.find((s) => s.id === id);
    if (!shown) return undefined;
    return (
      <div className="drawn" data-drawing={id}>
        {/* The same figures drawn again further down stand there, not twice. */}
        {(!whole && (talk.on || talk.call)) || movedOn(talk.said, at, shown) ? (
          <Beside shown={shown} />
        ) : (
          <Drawing shown={shown} className="drawn-in" onGrow={() => talk.look(id)} />
        )}
      </div>
    );
  };
  const browsed = said.shown.filter((s) => s.kind === 'browser').at(-1);
  // A program put right is one work: its last try is shown.
  const ran = said.shown.filter((s) => s.kind === 'computer').at(-1);
  const followed = said.shown.some((s) => s.kind === 'followed');
  // The mascot stands where Trame starts to answer, not at each line of a same answer.
  const starts = !whole && talk.said[at - 1]?.who !== 'trame';
  return (
    <div className={`itsays${whole ? ' alone' : ''}`}>
      {starts ? <Bird mood="rest" /> : null}
      <Placing.Provider value={draw}>
        {text ? <Markdown text={text} onEntry={open} /> : null}
      </Placing.Provider>
      {said.cut ? <small className="muted">{m.talk_cut()}</small> : null}
      <Used shown={said.shown} />
      {said.shown.map((s) =>
        // One browser, one card: where it is now.
        s.kind === 'used' ||
        (s.kind === 'browser' && s !== browsed) ||
        (s.kind === 'computer' && s.failed && s !== ran) ? null : s.kind !== 'visual' ? (
          <Beside key={`${s.kind}-${s.id}`} shown={s} />
        ) : inside.has(s.id) ? null : (
          <Fragment key={s.id}>{draw(s.id)}</Fragment>
        ),
      )}
      {coming || said.spoken || whole || !unplaced(text) ? null : (
        <div className="ans-acts">
          <Take text={text} />
          {aloud(text) ? <Listen text={text} /> : null}
          {/* An answer that followed a skill has its own word on it, which teaches the skill. */}
          {followed ? null : (
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => talk.write(m.followed_fix_start())}
            >
              <Icon name="i-pen" />
              {m.followed_fix()}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** The answer taken away, as it is written. */
function Take({ text }: Readonly<{ text: string }>) {
  const { toast } = useConsole();
  return (
    <button
      type="button"
      className="btn sm ghost take-ans"
      onClick={() =>
        void navigator.clipboard
          .writeText(unplaced(text))
          .then(() => toast(m.copied()))
          .catch(() => toast(m.copy_failed(), { refused: true }))
      }
    >
      <Icon name="i-copy" />
      {m.copy()}
    </button>
  );
}

export function Beside({ shown }: Readonly<{ shown: Shown }>) {
  const { structure } = useConsole();
  const talk = useTalk();
  if (shown.kind === 'visual')
    return (
      <button
        type="button"
        className={`drew${talk.on === shown.id ? ' on' : ''}`}
        onClick={() => talk.look(shown.id)}
      >
        <Icon name={shapeOf(shown.visual).icon} />
        {visualName(shown.visual, structure)}
      </button>
    );
  if (shown.kind === 'used') return <Used shown={[shown]} />;
  if (shown.kind === 'file') return <Gave file={shown} />;
  if (shown.kind === 'sources')
    return (
      <nav className="sources" aria-label={m.talk_sources()}>
        <span>{m.talk_sources()}</span>
        {shown.pages.map((p) => (
          <a key={p.url} href={p.url} target="_blank" rel="noreferrer noopener" title={p.title}>
            <b>{new URL(p.url).hostname.replace(/^www\./, '')}</b>
            {p.title === p.url ? null : <span>{p.title}</span>}
          </a>
        ))}
      </nav>
    );
  if (shown.kind === 'followed') return <Followed use={shown} />;
  if (shown.kind === 'work') return <WorkShown id={shown.id} />;
  if (shown.kind === 'computer') return <ComputerCard id={shown.id} />;
  if (shown.kind === 'browser') return <BrowserCard shown={shown} />;
  if (shown.kind === 'connect') return <ConnectCard id={shown.id} name={shown.name} />;
  return shown.kind === 'change' ? <Did id={shown.id} /> : <Waits id={shown.id} />;
}

/** A Change made while talking: what it is, and « Annuler ». */
function Did({ id }: Readonly<{ id: string }>) {
  const { space, structure, files, refresh, revision, toast } = useConsole();
  const talk = useTalk();
  const [change, setChange] = useState<Change | null>();
  useEffect(() => {
    let here = true;
    call<{ changes: Change[] }>('GET', `/v1/spaces/${space.id}/changes?limit=100`)
      .then((r) => here && setChange(r.changes.find((c) => c.id === id) ?? null))
      .catch(() => here && setChange(null));
    return () => {
      here = false;
    };
  }, [space.id, id, revision]);
  async function decide(verb: 'accept' | 'refuse') {
    try {
      await call('POST', `/v1/spaces/${space.id}/changes/${id}/${verb}`);
      await refresh();
      if (verb === 'accept') void talk.follow({ kind: 'change', id });
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  if (change === undefined) return <div className="did" aria-hidden="true" />;
  async function undo() {
    try {
      const undone = await call<Change>('POST', `/v1/spaces/${space.id}/changes/${id}/undo`);
      await refresh();
      toast(m.toast_undone(), { impact: undone.impact ?? [] });
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  return (
    <div
      className={`did${change?.state === 'proposed' ? ' asks' : ''}`}
      data-asks={change?.state === 'proposed' ? true : undefined}
    >
      <Icon
        name={
          change?.state === 'undone'
            ? 'i-undo'
            : change?.state === 'proposed'
              ? 'i-bell'
              : change?.state === 'refused'
                ? 'i-x'
                : 'i-check'
        }
      />
      <span>
        {change ? summaryOf(change, structure, files) : m.talk_change()}
        {change?.state === 'proposed' ? (
          <>
            <small>{m.talk_proposed()}</small>
            <ServicesAsked change={change} />
          </>
        ) : null}
        {change?.state === 'applied'
          ? change.effects
              .filter((e) => e.kind === 'file.added')
              .slice(0, 3)
              .map((e) => <KeptFile key={e.id} id={e.id} />)
          : null}
      </span>
      {change?.state === 'undone' ? (
        <small className="muted">{m.talk_undone()}</small>
      ) : change?.state === 'applied' && canApply(space.role) ? (
        <button type="button" className="btn sm ghost" onClick={() => void undo()}>
          {m.talk_undo()}
        </button>
      ) : change?.state === 'proposed' && canApply(space.role) ? (
        <>
          <button type="button" className="btn sm pri" onClick={() => void decide('accept')}>
            {m.accept()}
          </button>
          <button type="button" className="btn sm ghost" onClick={() => void decide('refuse')}>
            {m.refuse()}
          </button>
        </>
      ) : (
        <Link className="btn sm ghost" to="/s/$space/history" params={{ space: space.id }}>
          {m.talk_change_open()}
        </Link>
      )}
    </div>
  );
}

/** What a connected tool would do, decided here. */
function Waits({ id }: Readonly<{ id: string }>) {
  const { refresh, revision } = useConsole();
  const talk = useTalk();
  const [waiting, setWaiting] = useState<ToolCall | null>(null);
  useEffect(() => {
    let here = true;
    call<{ calls: ToolCall[] }>('GET', '/v1/me/tool-calls?state=waiting')
      .then((r) => here && setWaiting(r.calls.find((c) => c.id === id) ?? null))
      .catch(() => undefined);
    return () => {
      here = false;
    };
  }, [id, revision]);
  if (!waiting) return null;
  return (
    <div className="blk waits" data-asks>
      <WaitingCall
        waiting={waiting}
        onDecided={(state, text) => {
          setWaiting(null);
          void refresh();
          // Trame reads what came back and goes on from there.
          if (state === 'done' || state === 'failed') void talk.follow({ kind: 'call', id }, text);
        }}
      />
    </div>
  );
}

/** Before the first word: what it is for, and three examples from this very space. */
function Start() {
  const talk = useTalk();
  const { structure } = useConsole();
  if (talk.available === false) return <p className="muted talk-none">{m.talk_unavailable()}</p>;
  const view = structure.views.find((v) => v.pinned) ?? structure.views[0];
  const tries = structure.apps.length
    ? [
        m.talk_try_space(),
        view ? m.talk_try_view({ name: view.name }) : null,
        m.talk_try_draw(),
      ].filter((t) => t !== null)
    : [m.talk_try_start(), m.talk_try_space()];
  return (
    <div className="talk-start">
      <Bird mood="joy" />
      <h1>{m.talk_start()}</h1>
      <p>{m.talk_empty()}</p>
      {tries.map((t) => (
        <button key={t} type="button" onClick={() => void talk.send(t)}>
          {t}
        </button>
      ))}
    </div>
  );
}

/** The services, from the conversation: the list of the settings, one click from the field (spec 082). */
function ServicesPanel({ onClose }: Readonly<{ onClose: () => void }>) {
  const talk = useTalk();
  const { space } = useConsole();
  const sheet = useSheet();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus();
    const close = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);
  return (
    <>
      <div className="menu-catch" onClick={onClose} />
      <div
        className="talk-srv"
        role="dialog"
        aria-label={m.talk_services()}
        tabIndex={-1}
        ref={box}
      >
        <ServicesList
          // Back from a sign-in elsewhere, this very conversation is open again.
          back={() => `/s/${space.id}/talk${talk.id ? `?t=${talk.id}` : ''}`}
          onAdd={() => {
            onClose();
            sheet('tool');
          }}
        />
      </div>
    </>
  );
}

function Field() {
  const talk = useTalk();
  const [text, setText] = useState('');
  const [services, setServices] = useState(false);
  const closeServices = useCallback(() => setServices(false), []);
  const field = useRef<HTMLTextAreaElement>(null);
  const busy = talk.work !== null && !talk.call;
  const { onPaste } = useGiving();
  // A file still being read holds the message back; one that failed does not go.
  const reading = talk.giving.some((g) => !g.file && !g.error);
  const full = Boolean(text.trim()) || talk.giving.some((g) => g.file);
  useEffect(() => {
    // On a phone the keyboard would hide what is shown.
    if (matchMedia('(pointer:fine)').matches) field.current?.focus();
  }, []);
  useEffect(() => {
    if (!talk.draft) return;
    setText(talk.draft.text);
    field.current?.focus();
  }, [talk.draft]);
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);
  async function send(e?: FormEvent) {
    e?.preventDefault();
    const words = text.trim();
    if (!full || reading || busy) return;
    setText('');
    // Refused before an answer: the words come back in the field.
    if (!(await talk.send(words))) setText((now) => now || words);
  }
  if (talk.note)
    return (
      <div className="tfield">
        <GivingRow />
        <NoteBar />
      </div>
    );
  return (
    <>
      {services ? <ServicesPanel onClose={closeServices} /> : null}
      <form className="tfield" onSubmit={(e) => void send(e)}>
        <GivingRow />
        <Bird mood="rest" />
        <GiveButton />
        <button
          type="button"
          className="iconbtn give"
          aria-label={m.talk_services_title()}
          title={m.talk_services_title()}
          aria-expanded={services}
          onClick={() => setServices(!services)}
        >
          <Icon name="i-plug" />
        </button>
        <textarea
          onPaste={onPaste}
          ref={field}
          rows={1}
          maxLength={8000}
          value={text}
          disabled={talk.available === false}
          aria-label={m.talk_title()}
          placeholder={talk.call ? m.voice_field() : m.talk_field()}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) void send(e);
          }}
        />
        {busy || text.trim() || reading ? null : <NoteButton />}
        {busy ? (
          <button className="btn" type="button" onClick={talk.stop}>
            {m.talk_stop()}
          </button>
        ) : (
          <>
            {talk.voice && !talk.call && !text.trim() && !talk.giving.length ? (
              <>
                <button
                  className="iconbtn speak"
                  type="button"
                  aria-label={m.voice_start_title()}
                  title={m.voice_start_title()}
                  onClick={() => void talk.startCall()}
                >
                  <Icon name="i-call" />
                </button>
                <button
                  className="iconbtn speak"
                  type="button"
                  aria-label={m.call_video_long()}
                  title={m.call_video_long()}
                  onClick={() => void talk.startCall(true)}
                >
                  <Icon name="i-video" />
                </button>
              </>
            ) : null}
            <button
              className="iconbtn"
              type="submit"
              aria-label={m.talk_send()}
              title={m.talk_send()}
              disabled={!full || reading}
            >
              <Icon name="i-back" />
            </button>
          </>
        )}
      </form>
    </>
  );
}
