import { z } from 'zod';

export * from './day.ts';
export * from './free.ts';
export * from './topics.ts';
export * from './csv.ts';

/** `GET /health`: the process is up. Never touches the database. */
/** `GET /health`: the server answers (never the database), with the version it runs. */
export const HealthResponse = z.object({ status: z.literal('ok'), version: z.string().optional() });
export type HealthResponse = z.infer<typeof HealthResponse>;

/** `GET /health/db`: the database answers, or is not configured, or is down. */
export const DatabaseHealthResponse = z.object({
  status: z.enum(['ok', 'unconfigured', 'down']),
});
export type DatabaseHealthResponse = z.infer<typeof DatabaseHealthResponse>;

/** Every error body: a code the interface translates, never a raw message. */
export const ErrorResponse = z.object({
  error: z.object({ code: z.string(), details: z.record(z.string(), z.unknown()).optional() }),
});
export type ErrorResponse = z.infer<typeof ErrorResponse>;

/** `GET /v1/me`: the signed-in person, as the console and the chat see them. */
export const MeResponse = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string().nullable(),
  role: z.enum(['member', 'admin']),
  locale: z.enum(['fr', 'en']),
  mascot: z.enum(['panda', 'weaver', 'ball', 'cat']),
  /** The faces of a shared space beside its name, and which photo they gave (spec 119). */
  faces: z.boolean(),
  photo: z.string().nullable(),
  /** False until the current terms are accepted: the console then asks for them first. */
  termsAccepted: z.boolean(),
  /** When the terms were accepted (shown in the account settings, spec 011). */
  termsAcceptedAt: z.string(),
});
export type MeResponse = z.infer<typeof MeResponse>;

const Role = z.enum(['read', 'propose', 'edit', 'owner']);
const InviteRole = z.enum(['read', 'propose', 'edit']);

/** `GET /v1/spaces`: the person's spaces, personal first, with their role. */
export const SpacesResponse = z.object({
  spaces: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: z.enum(['personal', 'shared']),
      role: Role,
      members: z.number(),
    }),
  ),
});
export type SpacesResponse = z.infer<typeof SpacesResponse>;

/** `GET /v1/spaces/:id/members`: members for any member; pending invitations for owners. */
export const MembersResponse = z.object({
  members: z.array(
    z.object({ accountId: z.string(), email: z.string(), role: Role, joinedAt: z.string() }),
  ),
  invitations: z.array(
    z.object({
      id: z.string(),
      email: z.string(),
      role: InviteRole,
      createdAt: z.string(),
      expiresAt: z.string(),
    }),
  ),
});
export type MembersResponse = z.infer<typeof MembersResponse>;

/** `POST /v1/invitations/read`: what the invitation screen shows before any sign-in. */
export const InvitationResponse = z.object({
  space: z.string(),
  from: z.string(),
  email: z.string(),
  role: InviteRole,
  state: z.enum(['pending', 'accepted', 'declined', 'expired']),
});
export type InvitationResponse = z.infer<typeof InvitationResponse>;

/**
 * The formula language and rollups of computed fields (spec 029): the one behaviour shared, so the
 * console checks a formula as the server does, and both compute the same.
 */
export { expected, meant, type FieldTaking } from './meant.ts';
export * from './formula.ts';
export * from './formula-parse.ts';

/** The map of a space (spec 031): links between collections and the points worth a look. */
export * from './map.ts';

/** Tables: conditions, order, groups, summaries (spec 033). */
export * from './table.ts';
export * from './table-rows.ts';
export * from './table-check.ts';

export { entryName, firstWords } from './naming.ts';
export { fillTemplate } from './template.ts';
export {
  clockOf,
  clocksOf,
  limitFor,
  runsAMonth,
  DAY_STARTS,
  momentsBetween,
  settleWays,
  shiftClock,
  wakesOn,
  waysOf,
  type DayRule,
  type Moment,
  type MomentDue,
  type MomentRule,
  type MomentUnit,
} from './schedule.ts';

/** Charts (spec 042), trackers (spec 043), and what each layout of a view keeps. */
export * from './chart.ts';
export * from './coming.ts';
export * from './notice.ts';
export * from './parts.ts';
export * from './track.ts';
export * from './flow.ts';
export * from './tree.ts';
export * from './layout.ts';
export * from './dashboard.ts';
export {
  placeDiagram,
  structureLinks,
  wholeStructure,
  chartRows,
  figuresOf,
  chartGap,
  asDocument,
  fileFormats,
  sheetName,
  columnDecimals,
  FILE_FORMATS,
  type FileFormat,
  type FileDocument,
  type FileSheet,
  loneFence,
  Visual,
  type PlacedNode,
} from './visual.ts';
export { baseSkills, type BaseSkill } from './base-skills.ts';
export * from './aim.ts';
/** The picture and the colour a name wears by itself (spec 136). */
export * from './looks.ts';
