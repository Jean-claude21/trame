import { z } from 'zod';

/** `GET /health`: the process is up. Never touches the database. */
export const HealthResponse = z.object({ status: z.literal('ok') });
export type HealthResponse = z.infer<typeof HealthResponse>;

/** `GET /health/db`: the database answers, or is not configured, or is down. */
export const DatabaseHealthResponse = z.object({
  status: z.enum(['ok', 'unconfigured', 'down']),
});
export type DatabaseHealthResponse = z.infer<typeof DatabaseHealthResponse>;

/** Every error body: a code the interface translates, never a raw message. */
export const ErrorResponse = z.object({ error: z.object({ code: z.string() }) });
export type ErrorResponse = z.infer<typeof ErrorResponse>;

/** `GET /v1/me`: the signed-in person, as the console and the chat see them. */
export const MeResponse = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string().nullable(),
  role: z.enum(['member', 'admin']),
  locale: z.enum(['fr', 'en']),
  /** False until the current terms are accepted: the console then asks for them first. */
  termsAccepted: z.boolean(),
});
export type MeResponse = z.infer<typeof MeResponse>;
