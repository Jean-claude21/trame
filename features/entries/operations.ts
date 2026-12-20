import { z } from 'zod';
import { AppInput, AppPatch, TypeInput, TypePatch, ViewInput } from '@trame/structure';
import { ProvenanceMap } from './domain.ts';

const Id = z.uuid();
const Patch = z.record(z.string(), z.unknown());
/** The index of an earlier operation of the same Change, whose new id this one uses. */
const Earlier = z.int().min(0).max(199).optional();

/** One operation of a Change. A Change is a batch: all apply, or none. */
export const Operation = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('entry.create'),
    type: Id.nullable(),
    /** Files the entry under a type created earlier in this Change (replaces `type`). */
    typeOp: Earlier,
    values: Patch,
    provenance: ProvenanceMap.default({}),
  }),
  z.object({
    op: z.literal('entry.update'),
    entry: Id,
    values: Patch,
    provenance: ProvenanceMap.default({}),
  }),
  z.object({ op: z.literal('entry.delete'), entry: Id }),
  z.object({ op: z.literal('app.create'), app: AppInput }),
  z.object({ op: z.literal('app.update'), app: Id, values: AppPatch }),
  z.object({
    op: z.literal('type.create'),
    type: TypeInput,
    /** Puts the type in an app created earlier in this Change (replaces `type.appId`). */
    appOp: Earlier,
    decision: z
      .union([z.object({ use: Id }), z.object({ keepBoth: z.string().max(400) })])
      .optional(),
  }),
  z.object({ op: z.literal('type.update'), type: Id, values: TypePatch }),
  z.object({
    op: z.literal('view.create'),
    view: ViewInput,
    /** Puts the view in an app created earlier in this Change (replaces `view.appId`). */
    appOp: Earlier,
  }),
  z.object({
    op: z.literal('view.update'),
    view: Id,
    values: ViewInput.pick({ name: true, kind: true }),
  }),
  z.object({ op: z.literal('view.delete'), view: Id }),
]);
export type Operation = z.infer<typeof Operation>;

export const VIAS = ['console', 'chat', 'messenger', 'api', 'routine'] as const;

export const ChangeInput = z.object({
  ops: z.array(Operation).min(1).max(200),
  /** The person's own words, or the reason an agent gives. */
  said: z.string().trim().max(2000).default(''),
  via: z.enum(VIAS).default('console'),
  /** Who acts when it is not the person (an assistant, an agent): a short label. */
  agent: z.string().trim().max(60).optional(),
  /** Ask for approval even with the right to apply. */
  propose: z.boolean().default(false),
});
export type ChangeInput = z.input<typeof ChangeInput>;
