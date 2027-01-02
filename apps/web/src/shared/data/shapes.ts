import type {
  Names,
  Parts,
  Split,
  DateStep,
  Where,
  Looks,
  TopicMark,
  ViewKind,
  TableSettings,
  ViewLayout,
} from '@trame/contracts';
import type { RoutineInput } from './routineShapes.ts';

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
        /** Whoever is chosen shares an amount (spec 140). */
        split?: Split;
      }
    | { kind: 'file'; multiple: boolean }
    | { kind: 'link'; target: string; multiple: boolean; parts?: Parts }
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
  icon: TopicMark | null;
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
  /** How names look beyond their words (spec 136); a part shared with them has none. */
  looks?: Looks;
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
      values: { name?: string; hue?: number; icon?: TopicMark | null };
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

/** A file given in the conversation: what was read in it (spec 055). */
export interface GivenFile {
  id: string;
  name: string;
  mime: string;
  size: number;
  text: string;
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

/** What the bar says of the person's mail: to answer, and whether a mailbox is connected. */
export interface MailState {
  count: number;
  boxes: number;
}
export const NO_MAIL: MailState = { count: 0, boxes: 0 };
