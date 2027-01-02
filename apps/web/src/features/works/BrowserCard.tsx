import { useEffect, useRef, useState } from 'react';
import { Icon } from '@trame/design';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { useLiveBrowser } from './liveBrowser.ts';
import { useTalk, type Shown } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

type Browsing = Extract<Shown, { kind: 'browser' }>;
const WAITS = {
  hand: m.browser_wait_hand,
  secret: m.browser_wait_secret,
  final: m.browser_wait_final,
  asked: m.browser_wait_asked,
};
const hostOf = (at: string) => (at ? new URL(at).hostname.replace(/^www\./, '') : '');

/** Trame in the person's browser (spec 109): where it is, what it waits for, and the page itself. */
export function BrowserCard({ shown }: Readonly<{ shown: Browsing }>) {
  const talk = useTalk();
  const [open, setOpen] = useState(false);
  const [given, setGiven] = useState(false);
  // One browser: only where it was last may still ask for something.
  const last = talk.said
    .flatMap((s) => s.shown)
    .filter((s) => s.kind === 'browser')
    .at(-1);
  const wait = given || last?.id !== shown.id ? null : shown.wait;
  return (
    <section className="blk brow" aria-label={m.browser_name()}>
      <span className="lg">
        <Icon name="i-globe" />
      </span>
      <span className="brow-t">
        <b>{hostOf(shown.at) || m.browser_name()}</b>
        <small role="status">{wait ? WAITS[wait]() : shown.title || m.browser_used()}</small>
      </span>
      <button
        type="button"
        className={`btn sm ${wait ? 'pri' : 'ghost'}`}
        onClick={() => setOpen(true)}
      >
        {wait ? m.browser_open_hand() : m.browser_see()}
      </button>
      {open ? (
        <BrowserWindow
          take={Boolean(wait)}
          onClose={() => setOpen(false)}
          onGiven={() => {
            setOpen(false);
            setGiven(true);
            void talk.follow({ kind: 'browser', id: shown.id }, m.browser_given());
          }}
        />
      ) : null}
    </section>
  );
}

/** The live page, over everything: watched, taken in hand, given back. */
export function BrowserWindow({
  take,
  onClose,
  onGiven,
}: Readonly<{
  /** Opened to take the hand: it is taken at once. */
  take: boolean;
  onClose: () => void;
  onGiven: () => void;
}>) {
  const { toast } = useConsole();
  const box = useRef<HTMLDialogElement>(null);
  const screen = useRef<HTMLCanvasElement>(null);
  const keys = useRef<HTMLTextAreaElement>(null);
  const { live, seen, error, ...hand } = useLiveBrowser(screen, keys);
  const [busy, setBusy] = useState(false);
  const asked = useRef(false);
  useEffect(() => box.current?.showModal(), []);
  async function act(run: () => Promise<void>) {
    setBusy(true);
    try {
      await run();
    } catch (e) {
      toast(failure(e), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!take || !live || live.mine || asked.current) return;
    asked.current = true;
    void act(hand.take);
  }, [take, live]);
  const mine = live?.mine ?? false;
  return (
    <dialog
      ref={box}
      className="browin"
      aria-label={m.browser_name()}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <header>
        {mine ? (
          <button
            type="button"
            className="iconbtn"
            aria-label={m.browser_back()}
            title={m.browser_back()}
            onClick={hand.back}
          >
            <Icon name="i-back" />
          </button>
        ) : null}
        <span className="browin-t">
          <b>{live?.at ? hostOf(live.at) : m.browser_name()}</b>
          <small role="status">
            {mine
              ? m.browser_yours()
              : live?.who === 'person'
                ? m.browser_elsewhere()
                : m.browser_watching()}
          </small>
        </span>
        {mine ? (
          <button
            type="button"
            className="iconbtn browin-k"
            aria-label={m.browser_keyboard()}
            title={m.browser_keyboard()}
            onClick={() => keys.current?.focus()}
          >
            <Icon name="i-keyboard" />
          </button>
        ) : null}
        <button
          type="button"
          className="btn pri"
          disabled={busy || !live}
          onClick={() =>
            void act(async () => {
              if (!mine) return hand.take();
              await hand.give();
              onGiven();
            })
          }
        >
          {mine ? m.browser_done() : m.browser_take()}
        </button>
        <button
          type="button"
          className="iconbtn"
          aria-label={m.close()}
          title={m.close()}
          onClick={onClose}
        >
          <Icon name="i-x" />
        </button>
      </header>
      <div className="browin-s" data-mine={mine || undefined}>
        <canvas ref={screen} tabIndex={-1} aria-label={live?.title ?? ''} role="img" />
        <textarea
          ref={keys}
          aria-label={m.browser_keyboard()}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          tabIndex={mine ? 0 : -1}
        />
        {error ? (
          <p role="alert">{error === 'lost' ? m.browser_lost() : error}</p>
        ) : seen ? null : (
          <p role="status">{m.browser_wakes()}</p>
        )}
      </div>
      <footer>{mine ? m.browser_private() : m.browser_take_hint()}</footer>
    </dialog>
  );
}
