import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useRouter } from '@tanstack/react-router';
import type { MeResponse } from '@trame/contracts';
import { formatValue, whereOf } from '@/shared/words/format.ts';
import { keepForLater, unreached } from './outbox.ts';
import { ApiError, call, fileUrl } from './api.ts';
import {
  type Field,
  type Impact,
  canApply,
  type Change,
  type Space,
  type SharedRow,
  rootOf,
  type Structure,
  type FileItem,
  type MailState,
  NO_MAIL,
} from './shapes.ts';
import { openTrame } from './desk.ts';
import { errorText } from '@/account/errors.ts';
import { AskHow } from '@/shared/ui/AskHow.tsx';
import * as m from '@/paraglide/messages.js';

/** How long a confirmation stays, long enough to reach « Annuler ». */
const TOAST_MS = 8000;

interface Toast {
  text: string;
  undo?: string;
  /** The space of that Change, when it is not the one on screen (spec 106). */
  undoIn?: string;
  /** What the write changed elsewhere (spec 070). */
  impact?: Impact[];
  refused?: boolean;
  /** The file just kept: where it is, and the way to it (spec 073). */
  file?: string;
  /** A limit of the free plan was met: the way to Plus is beside it. */
  plan?: boolean;
}

export interface Console {
  viewer: MeResponse;
  spaces: Space[];
  space: Space;
  structure: Structure;
  /** The files of the space, without their text (spec 008). */
  files: FileItem[];
  /** What other people share with the person (spec 086). */
  shared: SharedRow[];
  mail: MailState;
  /** Reloads every loader of the screen after a write. */
  refresh: () => Promise<void>;
  /** Counts the reloads: a sheet that reads on its own follows a write or an undo. */
  revision: number;
  /** Says what happened; `undo` offers to undo a Change, `refused` says it was not done. */
  toast: (text: string, how?: Omit<Toast, 'text'>) => void;
  /**
   * Sends a batch through the single pipe and says what happened: applied (with « Annuler »), or
   * proposed and waiting, or kept on the device without a network. Null when refused (the error is shown).
   */
  submit: (body: { ops: unknown[]; said?: string }, done?: string) => Promise<Change | null>;
}

/** What a batch kept on the device answers: not applied yet, and without an id (spec 075). */
const WAITING: Change = {
  id: '',
  state: 'proposed',
  createdAt: '',
  actor: '',
  access: null,
  via: 'console',
  said: '',
  ops: [],
  effects: [],
};

const ConsoleContext = createContext<Console | null>(null);

export function useConsole(): Console {
  const value = useContext(ConsoleContext);
  if (!value) throw new Error('useConsole outside the console');
  return value;
}

/** The message of a refused call, in the person's language. */
export function failure(error: unknown): string {
  return error instanceof ApiError ? errorText(error.code, error.details) : errorText('internal');
}

export function ConsoleProvider({
  viewer,
  spaces,
  space,
  structure,
  files,
  shared = [],
  mail = NO_MAIL,
  children,
}: Readonly<{
  viewer: MeResponse;
  spaces: Space[];
  space: Space;
  structure: Structure;
  files: FileItem[];
  shared?: SharedRow[];
  mail?: MailState;
  children: ReactNode;
}>) {
  const router = useRouter();
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(async () => {
    // `sync`: what was just made is there before a screen opens on it.
    await router.invalidate({ sync: true });
    setRevision((r) => r + 1);
  }, [router]);

  const show = useCallback((text: string, how: Omit<Toast, 'text'> = {}) => {
    setToast({ text, ...how });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), TOAST_MS);
  }, []);
  // Back from Google: say how the Drive or Calendar connection went, once, and clean the address.
  useEffect(() => {
    const url = new URL(location.href);
    const drive = url.searchParams.get('drive');
    const calendar = url.searchParams.get('calendar');
    const tool = url.searchParams.get('tool');
    if (drive) show(drive === 'connected' ? m.drive_connected_toast() : m.drive_failed_toast());
    else if (calendar)
      show(calendar === 'connected' ? m.calendar_connected_toast() : m.calendar_failed_toast());
    else if (tool)
      show(
        tool === 'connected' ? m.toast_tool_connected() : m.toast_tool_failed(),
        tool === 'connected' ? {} : { refused: true },
      );
    else return;
    url.searchParams.delete('tool');
    url.searchParams.delete('drive');
    url.searchParams.delete('calendar');
    history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }, [show]);
  // Reading or reaching for « Annuler » keeps the message; leaving it starts the delay again.
  const hold = () => clearTimeout(timer.current);
  const release = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), TOAST_MS);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const submit = useCallback<Console['submit']>(
    async (body, done) => {
      try {
        const change = await call<Change>('POST', `${rootOf(space)}/changes`, {
          via: 'console',
          ...body,
        });
        await refresh();
        if (change.state === 'applied')
          show(done ?? m.toast_saved(), {
            undo: change.id,
            impact: change.impact ?? [],
            file: change.effects.find((e) => e.kind === 'file.added')?.id,
          });
        else show(m.toast_proposed());
        return change;
      } catch (error) {
        // Kept for later, it would be sent to the space: a part shared with them has its own door.
        if (
          !space.shared &&
          unreached(error) &&
          (await keepForLater(viewer.id, space.id, body.ops))
        ) {
          show(m.queue_kept());
          // For the screen it is done: the field empties, so the same words are not kept twice.
          return WAITING;
        }
        const plan = error instanceof ApiError && error.code.startsWith('plan_');
        show(failure(error), { refused: true, plan });
        return null;
      }
    },
    [viewer.id, space, refresh, show],
  );

  async function undo(id: string, where = space.id) {
    try {
      const change = await call<Change>('POST', `/v1/spaces/${where}/changes/${id}/undo`);
      await refresh();
      show(m.toast_undone(), { impact: change.impact ?? [] });
    } catch (error) {
      show(failure(error), { refused: true });
    }
  }

  return (
    <ConsoleContext.Provider
      value={{
        viewer,
        spaces,
        space,
        structure,
        files,
        shared,
        mail,
        refresh,
        revision,
        toast: show,
        submit,
      }}
    >
      {children}
      <div
        className={`toast${toast ? ' on' : ''}${toast?.refused ? ' no' : ''}`}
        role="status"
        aria-live="polite"
        onMouseEnter={hold}
        onMouseLeave={release}
        onFocus={hold}
        onBlur={release}
      >
        {toast ? (
          <>
            <svg className="ico" aria-hidden="true">
              <use href={toast.refused ? '#i-alert' : '#i-check'} />
            </svg>
            <span className="toast-t">
              {toast.text}
              {toast.impact?.length ? <ImpactLines impact={toast.impact} /> : null}
              {toast.file ? <KeptFile id={toast.file} /> : null}
            </span>
            {toast.plan ? (
              <a className="btn sm ghost" href={`/s/${space.id}/settings?tab=plan`}>
                {m.plan_see()}
              </a>
            ) : null}
            {toast.refused && !toast.plan && !space.shared ? (
              <AskHow question={m.how_refused({ said: toast.text })} />
            ) : null}
            {toast.undo && canApply(space.role) && !space.shared ? (
              <button className="btn sm ghost" type="button" onClick={() => undo(toast.undo!)}>
                <svg className="ico" aria-hidden="true">
                  <use href="#i-undo" />
                </svg>
                {m.undo()}
              </button>
            ) : null}
          </>
        ) : null}
      </div>
    </ConsoleContext.Provider>
  );
}

/** What a write changed elsewhere, the few that read at a glance: « Revolut · Solde 100 € → 88 € ». */
function ImpactLines({ impact }: Readonly<{ impact: Impact[] }>) {
  const { structure } = useConsole();
  const shown = impact.flatMap((i) => {
    const field = structure.types
      .find((t) => t.id === i.typeId)
      ?.fields.find((f) => f.key === i.field);
    return field ? [{ i, field }] : [];
  });
  const text = (field: Field, v: Impact['after']) =>
    v === null ? m.impact_nothing() : formatValue(field, v);
  return (
    <span className="impact">
      {shown.slice(0, 3).map(({ i, field }) => (
        <span key={`${i.entry}${i.field}`}>
          {i.title} · {field.label} <s>{text(field, i.before)}</s> <span aria-hidden="true">→</span>{' '}
          <b>{text(field, i.after)}</b>
        </span>
      ))}
      {shown.length > 3 ? <span>{m.impact_more({ count: shown.length - 3 })}</span> : null}
    </span>
  );
}

/** Where a file was kept, and the ways to it (spec 073): never a file one has to look for. */
export function KeptFile({ id }: Readonly<{ id: string }>) {
  const { space, files } = useConsole();
  const router = useRouter();
  const file = files.find((f) => f.id === id);
  if (!file) return null;
  const there = `/s/${space.id}/files?f=${file.id}`;
  return (
    <span className="kept">
      <small>{whereOf(file)}</small>
      <span>
        <a
          className="btn sm"
          href={there}
          onClick={(e) => {
            e.preventDefault();
            // The small window has no room for it: it opens in Trame.
            if (document.documentElement.classList.contains('companion')) openTrame(there);
            else void router.navigate({ href: there });
          }}
        >
          {m.file_open()}
        </a>
        <a className="btn sm ghost" href={fileUrl(space, file, true)} download={file.name}>
          {m.file_download()}
        </a>
      </span>
    </span>
  );
}
