import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import type {
  Condition,
  DateStep,
  FileFormat,
  Names,
  TableSettings,
  TopicIcon,
  ViewKind,
  ViewLayout,
  Where,
  MomentRule,
  Visual,
} from '@trame/contracts';

/** Shapes the console reads from the API (features/spaces, structure, entries). */
export type Role = 'read' | 'propose' | 'edit' | 'owner';
export interface Space {
  id: string;
  name: string;
  kind: 'personal' | 'shared';
  role: Role;
  members: number;
  /** The collection that receives quick notes (spec 021), or none. */
  captureTypeId: string | null;
  /** Set when this is only a part of someone's space, shown to the person (spec 086). */
  shared?: SharedPart;
}
/** What someone shares with the person: the same shapes as a space, holding only that part. */
export interface SharedPart {
  id: string;
  kind: 'app' | 'type' | 'view' | 'entry';
  name: string;
  from: string;
  right: 'read' | 'edit';
  /** The collections where they may add. */
  adds: string[];
  /** The fields they may write, by collection. */
  writes: Record<string, string[]>;
  structure: Structure;
  files: FileItem[];
  entries: Entry[];
  names: Names;
}
export type SharedRow = Pick<SharedPart, 'id' | 'kind' | 'name' | 'from' | 'right'>;
/** Every field may be required (spec 021); without the setting, only the title is. */
type FieldBase = {
  key: string;
  label: string;
  required?: boolean;
  /** Shown, but not theirs to write (a part shared with them, spec 086). */
  locked?: boolean;
};
/** How a value shows (spec 029): display only, the stored value never changes. */
export interface Shown {
  decimals?: number;
  style?: 'plain' | 'percent' | 'bar';
  max?: number;
  signed?: boolean;
  display?: 'short' | 'long' | 'relative';
  unit?: string;
}
export type OptionColor = 'gray' | 'blue' | 'green' | 'orange' | 'red' | 'violet';
export type RollupOp = 'count' | 'share' | 'sum' | 'avg' | 'min' | 'max';
/** What a number or an amount may be (spec 035). */
type Bounds = { atLeast?: number; atMost?: number };
export type Field = FieldBase &
  (
    | {
        kind: 'text';
        long: boolean;
        unique: boolean;
        format?: 'plain' | 'email' | 'phone' | 'url' | 'place';
        default?: string;
      }
    | {
        kind: 'date';
        deadline: boolean;
        time?: boolean;
        end?: boolean;
        display?: Shown['display'];
        default?: 'today';
      }
    | { kind: 'checkbox'; default?: boolean }
    | ({
        kind: 'money';
        currency: string;
        decimals?: number;
        signed?: boolean;
        default?: string;
      } & Bounds)
    | ({
        kind: 'number';
        unit?: string;
        decimals?: number;
        style?: Shown['style'];
        max?: number;
        default?: number;
      } & Bounds)
    | {
        kind: 'choice';
        options: string[];
        multiple: boolean;
        colors?: Record<string, OptionColor>;
        default?: string;
        done?: string | null;
      }
    | { kind: 'file'; multiple: boolean }
    | { kind: 'link'; target: string; multiple: boolean }
    | { kind: 'person'; multiple: boolean; default?: 'me' }
    | ({
        kind: 'rollup';
        from: {
          link: string;
          type?: string;
          /** The same thing as this one's link `via`, in the same period (spec 070). */
          via?: string;
          during?: { field: string; by: string; span: DateStep };
        };
        op: RollupOp;
        of?: string;
        where?: Where;
        /** What one unit of another currency is worth in this total's. */
        rates?: Record<string, number>;
      } & Shown)
    | ({ kind: 'formula'; expr: string } & Shown)
  );
/** Whether a value is computed by Trame, never written (spec 029). */
export const isComputed = (field: { kind: string }) =>
  field.kind === 'rollup' || field.kind === 'formula';
/** Whether the person cannot write it: computed, or only shown to them. */
export const isLocked = (field: { kind: string; locked?: boolean }) =>
  isComputed(field) || field.locked === true;
/** Whether a value must be given: as the server's `isRequired`. */
export const isRequired = (field: Field) => field.required ?? field.key === 'title';
export type Kind = Field['kind'];
export interface App {
  id: string;
  name: string;
  description: string;
  hue: number;
  icon: TopicIcon | null;
}
export interface Type {
  id: string;
  appId: string | null;
  name: string;
  aliases: string[];
  description: string;
  fields: Field[];
  templates: Template[];
}
/** The values an entry may start from (spec 037), dates and people said for the day it is used. */
export interface Template {
  key: string;
  name: string;
  values: Record<string, Value>;
}
/** A member, as the fields that hold a person name them. */
export interface Person {
  id: string;
  name: string;
  email: string;
  /** Which photo they gave, or none (spec 119). */
  photo: string | null;
}
export type { ViewKind };
/** A collection the person's own calendar follows (spec 050). */
export interface CalendarSync {
  id: string;
  spaceId: string;
  typeId: string;
  field: string;
  imports: boolean;
  lastAt: string | null;
  problem: string | null;
}

export type CalendarMode = 'day' | 'week' | 'month' | 'list';
/** What a view keeps, by field kind (spec 023). */
export interface ViewFilter {
  types?: string[];
  open?: boolean;
  unsure?: boolean;
  when?: 'past' | 'today' | 'week' | 'future';
}
export interface View {
  id: string;
  /** A view belongs to an app, to one collection on its own, or to the whole space (neither). */
  appId: string | null;
  typeId: string | null;
  name: string;
  kind: ViewKind;
  filter: ViewFilter;
  /** How each collection is read, by its id (spec 033). */
  tables: Record<string, TableSettings>;
  /** How a calendar opens; the person's last choice when null (spec 034). */
  mode: CalendarMode | null;
  /** What its layout needs besides: a chart, a dashboard's blocks (spec 042). */
  layout: ViewLayout;
  pinned: boolean;
}
/** How to do one thing, in Markdown (spec 024). */
export interface Skill {
  id: string;
  name: string;
  description: string;
  body: string;
  category: string;
  updatedAt: string;
}
export interface Structure {
  apps: App[];
  skills: Skill[];
  types: Type[];
  views: View[];
  names: { name: string; typeId: string }[];
  people: Person[];
}
export type Value =
  | string
  | number
  | boolean
  | string[]
  | { amount: string; currency: string }
  | { file: string; role: string }[];
export interface Provenance {
  how: 'said' | 'read' | 'deduced' | 'confirmed' | 'computed';
  from?: string;
  quote?: string;
}
export interface Entry {
  id: string;
  typeId: string;
  values: Record<string, Value>;
  provenance: Record<string, Provenance>;
  createdAt: string;
  updatedAt: string;
}
export type Operation =
  /** Without a collection, the entry lands in the space's collection for quick notes. */
  | {
      op: 'entry.create';
      type?: string | null;
      values: Record<string, unknown>;
      template?: string;
      today?: string;
    }
  | { op: 'entry.update'; entry: string; values: Record<string, unknown> }
  | {
      op: 'entry.move';
      entry: string;
      type?: string;
      typeOp?: number;
      values: Record<string, unknown>;
    }
  | { op: 'entry.delete'; entry: string }
  | { op: 'entry.confirm'; entry: string; keys: string[] }
  | { op: 'app.create'; app: { name: string } }
  | { op: 'app.delete'; app: string }
  | {
      op: 'app.update';
      app: string;
      values: { name?: string; hue?: number; icon?: TopicIcon | null };
    }
  | {
      op: 'type.create';
      id?: string;
      appOp?: number;
      type: { name: string; appId?: string; fields: Field[] };
    }
  | {
      op: 'type.update';
      type: string;
      values: {
        name?: string;
        aliases?: string[];
        description?: string;
        appId?: string | null;
        fields?: Field[];
        templates?: Template[];
      };
    }
  | { op: 'type.copy'; type: string; name: string }
  | {
      op: 'view.create';
      view: {
        appId: string | null;
        typeId: string | null;
        name: string;
        kind: ViewKind;
        filter?: ViewFilter;
        mode?: CalendarMode | null;
        layout?: ViewLayout;
        pinned?: boolean;
      };
    }
  | {
      op: 'view.update';
      view: string;
      values: Partial<Pick<View, 'name' | 'kind' | 'filter' | 'mode' | 'layout' | 'pinned'>>;
    }
  | { op: 'view.delete'; view: string }
  | {
      op: 'skill.create';
      skill: { name: string; description?: string; body?: string; category?: string };
    }
  | {
      op: 'skill.update';
      skill: string;
      values: { name?: string; description?: string; body?: string; category?: string };
    }
  | { op: 'skill.delete'; skill: string }
  | { op: 'routine.create'; routine: RoutineInput }
  | { op: 'routine.update'; routine: string; values: Partial<RoutineInput> }
  | { op: 'routine.delete'; routine: string }
  | { op: 'access.create'; access: { name: string } }
  | { op: 'access.update'; access: string; values: { paused?: boolean } & Record<string, unknown> }
  | { op: 'access.revoke'; access: string }
  | { op: 'file.add'; upload: string; name?: string }
  | { op: 'file.version'; file: string; upload: string; name?: string }
  | { op: 'file.forget'; file: string; name?: string };
/** A file of the space: the original is in someone's Drive (spec 008). */
export interface FileItem {
  id: string;
  name: string;
  mime: string;
  size: number;
  sha256: string;
  store: 'drive' | 'local';
  link: string;
  path: string;
  createdAt: string;
  updatedAt: string;
  ownerId: string | null;
  missingSince: string | null;
  versions: { name: string; size: number; sha256: string; at: string }[];
  uses: number;
}
export interface FileDetail {
  file: FileItem;
  text: string;
  usedBy: {
    entry: string;
    typeId: string | null;
    key: string;
    role: string;
    values: Entry['values'];
  }[];
}
export interface DriveStatus {
  store: 'drive' | 'local' | 'none';
  connected: boolean;
  email: string;
}
export type Dropped =
  | { upload: string; name: string; size: number; sha256: string }
  | { duplicate: string; name: string };

/** Images the console shows from their original (the server serves these inline). */
export const isImage = (mime: string) =>
  ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif'].includes(mime);

/**
 * The URL of a file's original, served from its owner's Drive through the console. The fingerprint
 * changes with each version, so a cached copy of an older version is never shown.
 */
export const fileUrl = (
  space: Pick<Space, 'id' | 'shared'>,
  file: { id: string; sha256: string },
  download = false,
) =>
  `${rootOf(space)}/files/${file.id}/content?v=${file.sha256.slice(0, 16)}${download ? '&download' : ''}`;

/** Sends a file as a form (`file`), with the header every file drop carries. */
export async function sendFile<T>(path: string, file: File): Promise<T> {
  const form = new FormData();
  form.set('file', file);
  const response = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'x-trame-upload': '1' },
    body: form,
  });
  const json = (await response.json().catch(() => null)) as
    (T & { error?: { code: string; details?: Record<string, unknown> } }) | null;
  if (!response.ok || !json || json.error)
    throw new ApiError(
      json?.error?.code ?? 'internal',
      response.status,
      json?.error?.details ?? {},
    );
  return json;
}

async function post(path: string, body: FormData | string): Promise<Response> {
  const response = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers:
      typeof body === 'string' ? { 'content-type': 'application/json' } : { 'x-trame-upload': '1' },
    body,
  });
  if (response.ok) return response;
  const json = (await response.json().catch(() => null)) as {
    error?: { code: string; details?: Record<string, unknown> };
  } | null;
  throw new ApiError(json?.error?.code ?? 'internal', response.status, json?.error?.details ?? {});
}

/** A file given in the conversation: what was read in it (spec 055). */
export interface GivenFile {
  id: string;
  name: string;
  mime: string;
  size: number;
  text: string;
}
/** Stores an original in the dropper's Drive; the Change `file.add` then makes it a file. */
export async function dropFile(space: string, file: File, app?: string): Promise<Dropped> {
  const form = new FormData();
  form.set('file', file);
  if (app) form.set('app', app);
  return (await post(`/v1/spaces/${space}/uploads`, form)).json() as Promise<Dropped>;
}
/** Gives a file to read in the conversation (spec 055): it is filed nowhere. */
export async function giveFile(space: string, file: File): Promise<GivenFile> {
  const form = new FormData();
  form.set('file', file);
  return (await post(`/v1/spaces/${space}/talk/files`, form)).json() as Promise<GivenFile>;
}
/** A file a program made on the person's computer (spec 113). */
export async function takeMade(file: { id: string; name: string }): Promise<File> {
  const response = await fetch(`/v1/me/computer/files/${file.id}`, { credentials: 'same-origin' });
  if (!response.ok) {
    const json = (await response.json().catch(() => null)) as { error?: { code: string } } | null;
    throw new ApiError(json?.error?.code ?? 'internal', response.status);
  }
  return new File([await response.blob()], file.name, {
    type: response.headers.get('content-type') ?? '',
  });
}
/** A drawing made a file, its rows read again. */
export async function makeFile(space: string, visual: Visual, format: FileFormat): Promise<File> {
  const response = await post(
    `/v1/spaces/${space}/talk/render`,
    JSON.stringify({ visual, format }),
  );
  const said = /filename\*=UTF-8''(.+)$/.exec(response.headers.get('content-disposition') ?? '');
  return new File(
    [await response.blob()],
    said ? decodeURIComponent(said[1]!) : `Trame.${format}`,
    {
      type: response.headers.get('content-type') ?? '',
    },
  );
}

export type Effect = { kind: string; id: string; before?: unknown; after?: unknown };
export interface Change {
  id: string;
  state: 'proposed' | 'applied' | 'refused' | 'undone';
  createdAt: string;
  actor: string;
  /** The assistant or program that acted for the person, by its name. */
  access: string | null;
  via: 'console' | 'chat' | 'messenger' | 'api' | 'routine' | 'calendar' | 'sync';
  said: string;
  ops: Operation[];
  effects: Effect[];
  /** What the write just changed elsewhere (spec 070); never in the history. */
  impact?: Impact[];
}
/** A computed value a write changed without touching its entry. */
export interface Impact {
  entry: string;
  title: string;
  typeId: string;
  field: string;
  before: Value | null;
  after: Value | null;
}
export interface Member {
  accountId: string;
  email: string;
  role: Role;
  joinedAt: string;
}
export interface Invitation {
  id: string;
  email: string;
  role: Exclude<Role, 'owner'>;
  createdAt: string;
  expiresAt: string;
}

const API = () => process.env.TRAME_API_URL ?? 'http://127.0.0.1:8787';

export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly details: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

/**
 * A read of the API from a route loader, with the browser's cookie. Only `/v1/` paths; a refusal
 * comes back as `{ error }` so the screen can say it.
 */
export const apiRead = createServerFn({ method: 'GET' })
  .validator((path: string) => {
    if (!/^\/v1\/[\w/?=&.-]*$/.test(path)) throw new Error('path refused');
    return path;
  })
  .handler(
    async ({
      data: path,
    }): Promise<{ ok: true; body: string } | { ok: false; status: number; code: string }> => {
      const response = await fetch(`${API()}${path}`, {
        headers: { cookie: getRequestHeader('cookie') ?? '' },
      });
      if (response.ok) return { ok: true, body: await response.text() };
      const body = (await response.json().catch(() => null)) as {
        error?: { code?: string };
      } | null;
      return { ok: false, status: response.status, code: body?.error?.code ?? 'internal' };
    },
  );

/** Reads in a loader; throws `ApiError` so the route's error screen speaks. */
export async function read<T>(path: string): Promise<T> {
  const result = await apiRead({ data: path });
  if (!result.ok) throw new ApiError(result.code, result.status);
  return JSON.parse(result.body) as T;
}

/** The most entries a screen reads: as many as the server gives; past that, it says so. */
export const MAX_ENTRIES = 5000;
/** Entries as a screen shows them, with the names of those they link to. */
export interface EntriesRead {
  entries: Entry[];
  names: Names;
  /** The values of linked entries that are not in the list, by id (spec 034). */
  linked: Record<string, Entry['values']>;
}
/** The entries of a space, or of one of its collections. */
export const readEntries = (space: string, type?: string) =>
  read<EntriesRead>(
    `/v1/spaces/${space}/entries?limit=${MAX_ENTRIES}${type ? `&type=${type}` : ''}`,
  );

/** A write or a read from the browser, same origin through the console's relay. */
export async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.status === 204) return undefined as T;
  const json = (await response.json().catch(() => null)) as
    (T & { error?: { code: string; details?: Record<string, unknown> } }) | null;
  if (!response.ok || json?.error) {
    throw new ApiError(
      json?.error?.code ?? 'internal',
      response.status,
      json?.error?.details ?? {},
    );
  }
  return json as T;
}

export const canApply = (role: Role) => role === 'edit' || role === 'owner';
export const canPropose = (role: Role) => role !== 'read';
/** Whether the person changes how things are laid out: never in what is only shared with them. */
export const canShape = (space: Pick<Space, 'role' | 'shared'>) =>
  canApply(space.role) && !space.shared;
/** Whether the person adds entries there. */
export const canAddIn = (space: Pick<Space, 'role' | 'shared'>, type: string) =>
  space.shared ? space.shared.adds.includes(type) : canPropose(space.role);
/** Where a space, or the part of one, is read and written. */
export const rootOf = (space: Pick<Space, 'id' | 'shared'>) =>
  space.shared ? `/v1/shared/${space.id}` : `/v1/spaces/${space.id}`;
/** What someone shares; undefined when it is not shared (any more). */
export const readShared = async (id: string) => {
  try {
    return await read<SharedPart>(`/v1/shared/${id}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return undefined;
    throw error;
  }
};

/** Another hour of the same days (spec 083). */
export interface Clock {
  hour: number;
  minute?: number;
}
/** When a routine wakes: an hour and a minute in its time zone (spec 025). Monday is day 0. */
export type RoutineWhen =
  | { kind: 'daily'; hour: number; minute?: number; more?: Clock[] }
  | { kind: 'weekly'; day: number; hour: number; minute?: number; more?: Clock[] }
  /** The last day when the month is shorter; every month when none is named. */
  | {
      kind: 'monthly';
      day: number;
      months?: number[];
      hour: number;
      minute?: number;
      more?: Clock[];
    }
  | {
      kind: 'deadline';
      type: string;
      field: string;
      days: number[];
      hour: number;
      minute?: number;
    }
  /** Exact moments, or times before a date: one entry's or each entry's (spec 047). */
  | ({ kind: 'moments'; entry?: string; type?: string; field?: string } & MomentRule)
  /** When something happens (spec 104). */
  | {
      kind: 'event';
      on: 'entry' | 'mail' | 'routine' | 'press';
      type?: string;
      only?: 'added' | 'changed';
      routine?: string;
    };
export type RoutineWhat =
  | { kind: 'remind'; text: string }
  | { kind: 'skill'; skill: string; text?: string }
  | { kind: 'create'; type: string; template: string }
  /** Work asked of Trame's own AI (spec 049). */
  | { kind: 'ask'; text: string; skill?: string }
  /** The notes that wait, filed by Trame's own AI (spec 062). */
  | { kind: 'tidy' }
  /** The space, copied readable in the person's Drive (spec 063). */
  | { kind: 'copy' }
  /** The person's day in one message (spec 075). */
  | { kind: 'morning' }
  /** What Trame looks for and proposes (spec 083). */
  | { kind: 'ideas'; tools?: string[]; text?: string }
  /** A service brings rows into a collection (spec 092). */
  | (ServiceAsked & {
      kind: 'bring';
      list?: string;
      unique?: string;
      map: Record<string, string>;
      set?: Record<string, unknown>;
      follow?: string[];
      same?: string[];
      tell?: Condition;
      type?: string;
    })
  /** One action of a service, frozen as agreed (spec 092). */
  | (ServiceAsked & {
      kind: 'act';
      after?: { entry: string; values: Record<string, unknown> };
    })
  /** Conditions, then steps, as far as the person lets it go (spec 104). */
  | {
      kind: 'rule';
      name: string;
      of?: string;
      if: { where?: Where; judged?: string };
      steps: { name: string; use: string }[];
      level: 'propose' | 'ask' | 'alone';
      perDay: number;
    };
export interface ServiceAsked {
  /** The most it may cost in a month, in euros (spec 093). */
  monthly?: number;
  name: string;
  tool: string;
  action: string;
  input: Record<string, unknown>;
}

/** The ways that reach the person (spec 079): one, or several at once. */
export type Way = 'device' | 'messenger' | 'email';
export interface RoutineInput {
  when: RoutineWhen;
  what: RoutineWhat;
  /** Left out only by a routine that writes: it stays in the space. */
  where?: Way | 'chat' | 'space' | Way[];
  timeZone: string;
  paused?: boolean;
}

export interface Routine extends RoutineInput {
  id: string;
  spaceId: string;
  accountId: string;
  paused: boolean;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastState: 'sent' | 'nothing' | 'failed' | 'running' | null;
  lastDetail: string | null;
  /** What its trial found, and the agreements in a row, when it is made of rules. */
  tried?: unknown;
  trust?: number;
}

/** What the bar says of the person's mail: to answer, and whether a mailbox is connected. */
export interface MailState {
  count: number;
  boxes: number;
}
export const NO_MAIL: MailState = { count: 0, boxes: 0 };

/** What a screen of one space starts from; undefined when it is not the person's. */
export async function readSpace(id: string) {
  const { spaces } = await read<{ spaces: Space[] }>('/v1/spaces');
  const space = spaces.find((s) => s.id === id);
  if (!space) return undefined;
  const [structure, { files }, { shared }, mail] = await Promise.all([
    read<Structure>(`/v1/spaces/${space.id}/structure`),
    read<{ files: FileItem[] }>(`/v1/spaces/${space.id}/files`),
    read<{ shared: SharedRow[] }>('/v1/shared'),
    read<MailState>('/v1/me/mail/waiting').catch(() => NO_MAIL),
  ]);
  return { spaces, space, structure, files, shared, mail };
}
