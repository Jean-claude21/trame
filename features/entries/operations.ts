import { z } from 'zod';
import {
  AppInput,
  AppPatch,
  SkillInput,
  SkillPatch,
  TypeInput,
  TypePatch,
  ViewInput,
  ViewPatch,
} from '@trame/structure';
import { RoutineInput, RoutinePatch } from '@trame/routines';
import { AccessInput, AccessPatch } from '@trame/access';
import { ProvenanceMap } from './domain.ts';

const Id = z.uuid();
const Patch = z.record(z.string(), z.unknown());
/** The index of an earlier operation of the same Change, whose new id this one uses. */
const Earlier = z.int().min(0).max(199).optional();

/** One operation of a Change. A Change is a batch: all apply, or none. */
export const Operation = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('entry.create'),
    /** Its id, so that others of the same Change link to it (spec 069); Trame gives one otherwise. */
    id: Id.optional(),
    /** The collection; or `typeOp`; left out, the space's collection for quick captures. */
    type: Id.nullish(),
    /** Puts the entry in a collection created earlier in this Change (replaces `type`). */
    typeOp: Earlier,
    values: Patch,
    provenance: ProvenanceMap.default({}),
    /**
     * The key of a unique text field (spec 030): the entry that already holds this value there is
     * updated instead, so writing the same thing twice never makes a twin.
     */
    match: z.string().min(1).max(60).optional(),
    /** The key of a template of the collection (spec 037): what `values` gives wins over it. */
    template: z.string().min(1).max(40).optional(),
    /** The person's day, for the template and the starting values; the server's when left out. */
    today: z.iso.date().optional(),
  }),
  z.object({
    op: z.literal('entry.update'),
    entry: Id,
    values: Patch,
    provenance: ProvenanceMap.default({}),
  }),
  z.object({ op: z.literal('entry.delete'), entry: Id }),
  /** A person checked values read or deduced (spec 026): they stay, now confirmed. */
  z.object({
    op: z.literal('entry.confirm'),
    entry: Id,
    keys: z.array(z.string().min(1).max(60)).min(1).max(200),
  }),
  /**
   * Moves an entry to another collection with its new values, in place: same id, history kept,
   * undoable. `typeOp` names a collection created earlier in this Change.
   */
  z.object({
    op: z.literal('entry.move'),
    entry: Id,
    type: Id.optional(),
    typeOp: Earlier,
    values: Patch,
    provenance: ProvenanceMap.default({}),
  }),
  /**
   * `id` lets a Change name what it is about to make (spec 054): collections that point to each
   * other, their views and their app then hold in one Change. Left out, Trame gives one.
   */
  z.object({ op: z.literal('app.create'), id: Id.optional(), app: AppInput }),
  z.object({ op: z.literal('app.update'), app: Id, values: AppPatch }),
  /** The app and its views go; its collections and their entries stay (spec 111). */
  z.object({ op: z.literal('app.delete'), app: Id }),
  z.object({
    op: z.literal('type.create'),
    id: Id.optional(),
    type: TypeInput,
    /** Puts the type in an app created earlier in this Change (replaces `type.appId`). */
    appOp: Earlier,
    /** Made-up rows that show it filled while it is proposed (spec 111): never written as entries. */
    examples: z
      .array(z.record(z.string().max(60), z.unknown()))
      .max(3)
      .optional(),
    decision: z
      .union([z.object({ use: Id }), z.object({ keepBoth: z.string().max(400) })])
      .optional(),
  }),
  z.object({ op: z.literal('type.update'), type: Id, values: TypePatch }),
  /** A new collection with the fields and templates of another, without its entries (spec 037). */
  z.object({ op: z.literal('type.copy'), type: Id, name: z.string().trim().min(1).max(60) }),
  z.object({
    op: z.literal('view.create'),
    id: Id.optional(),
    view: ViewInput,
    /** Puts the view in an app created earlier in this Change (replaces `view.appId`). */
    appOp: Earlier,
  }),
  z.object({
    op: z.literal('view.update'),
    view: Id,
    values: ViewPatch,
  }),
  z.object({ op: z.literal('view.delete'), view: Id }),
  /** A skill (spec 024): how to do one thing, in Markdown. */
  z.object({ op: z.literal('skill.create'), skill: SkillInput }),
  z.object({ op: z.literal('skill.update'), skill: Id, values: SkillPatch }),
  z.object({ op: z.literal('skill.delete'), skill: Id }),
  /** A routine (spec 014): it speaks to the author of the Change. */
  z.object({ op: z.literal('routine.create'), routine: RoutineInput }),
  z.object({ op: z.literal('routine.update'), routine: Id, values: RoutinePatch }),
  z.object({ op: z.literal('routine.delete'), routine: Id }),
  /**
   * A program's access to the space (specs 016, 039). Accepted only from its own routes, which make
   * the key: the Change keeps its hash, never the key.
   */
  z.object({
    op: z.literal('access.create'),
    access: AccessInput,
    keyHash: z.string().regex(/^[0-9a-f]{64}$/),
    keyTail: z.string().min(4).max(4),
  }),
  z.object({ op: z.literal('access.update'), access: Id, values: AccessPatch }),
  z.object({ op: z.literal('access.revoke'), access: Id }),
  /** A dropped original (`POST /v1/spaces/:id/uploads`) becomes a file of the space. */
  /** `name` is filled by the server from the upload, so whoever decides reads what it is. */
  z.object({ op: z.literal('file.add'), upload: Id, name: z.string().max(255).optional() }),
  /** A new original replaces the file's current one, which joins its versions. */
  z.object({
    op: z.literal('file.version'),
    file: Id,
    upload: Id,
    name: z.string().max(255).optional(),
  }),
  /** Trame lets the file go; the original stays in the Drive. Refused while entries use it. */
  z.object({ op: z.literal('file.forget'), file: Id, name: z.string().max(255).optional() }),
]);
export type Operation = z.infer<typeof Operation>;

export const VIAS = ['console', 'chat', 'messenger', 'api', 'routine', 'calendar', 'sync'] as const;

export const ChangeInput = z.object({
  ops: z.array(Operation).min(1).max(200),
  /** The person's own words, or the reason an access gives. */
  said: z.string().trim().max(2000).default(''),
  via: z.enum(VIAS).default('console'),
  /** Who acts when it is not the person (an assistant, a program): a short label. */
  access: z.string().trim().max(60).optional(),
  /** Ask for approval even with the right to apply. */
  propose: z.boolean().default(false),
});
export type ChangeInput = z.input<typeof ChangeInput>;
