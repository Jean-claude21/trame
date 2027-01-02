import { Fragment, useState, useEffect } from 'react';
import { Link } from '@tanstack/react-router';
import { Mascot, Icon } from '@trame/design';
import { placedIn, unplaced, aloud } from '@trame/render';
import { Placing } from '@/render/fences.tsx';
import { type Change, canApply } from '@/shared/data/shapes.ts';
import { call } from '@/shared/data/api.ts';
import { Followed } from './Followed.tsx';
import { WorkShown, ComputerCard, BrowserCard } from '@/features/works/index.ts';
import { ConnectCard } from './ConnectCard.tsx';
import { useConsole, failure, KeptFile } from '@/shared/data/context.tsx';
import { summaryOf } from '@/shared/words/format.ts';
import { Markdown } from '@/render/Markdown.tsx';
import { useOpenEntry } from '@/shared/data/open.ts';
import { type Said, useTalk, wordsOf, drawings, movedOn, type Shown } from '@/shared/data/talk.ts';
import { Listen } from './VoiceNote.tsx';
import { WaitingCall } from '@/features/connections/index.ts';
import type { ToolCall } from '@/shared/data/tools.ts';
import { Drawing, shapeOf, visualName } from '@/features/drawings/index.ts';
import { Gave } from './Giving.tsx';
import { Used } from './AtWork.tsx';
import { ServicesAsked } from '@/features/services/index.ts';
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

/** The person's mascot, beside what Trame says. */
export function Bird({ mood }: Readonly<{ mood: 'rest' | 'think' | 'joy' }>) {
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
