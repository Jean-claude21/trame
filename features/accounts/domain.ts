import { z } from 'zod';

export const ROLES = ['member', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export const LOCALES = ['fr', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

/**
 * The version of the terms and privacy pages a person accepts: the date of the pages. Change it
 * with their content; every account is then asked to accept the new version.
 */
export const TERMS_VERSION = '2026-12-24';

/** A session lasts 30 days; the person signs in again after. */
export const SESSION_DAYS = 30;
/** A reset link works for one hour, once. */
export const RESET_MINUTES = 60;
/** Someone back from Google has a quarter of an hour to take the last step. */
export const ARRIVAL_MINUTES = 15;
export const SESSION_COOKIE = 'trame_session';
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 200;

/** The face a person speaks to: a weaver bird, a ball of thread or a cat. */
export const MASCOTS = ['panda', 'weaver', 'ball', 'cat'] as const;
export type Mascot = (typeof MASCOTS)[number];

export interface Account {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  locale: Locale;
  mascot: Mascot;
  /** The faces of a shared space beside its name (spec 119). */
  faces: boolean;
  /** Which photo they gave, or none: it is in its address. */
  photo: string | null;
  termsVersion: string;
  termsAcceptedAt: Date;
}

const Email = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email())
  .transform((value) => value.toLowerCase());

/** What the sign-up form sends. Refusals carry a code the screens translate. */
export const SignUpInput = z.object({
  email: Email,
  password: z.string(),
  confirm: z.string(),
  terms: z.boolean(),
  locale: z.enum(LOCALES).default('fr'),
});
export type SignUpInput = z.infer<typeof SignUpInput>;

export const SignInInput = z.object({ email: Email, password: z.string().max(PASSWORD_MAX) });
export const ForgotInput = z.object({ email: Email, locale: z.enum(LOCALES).default('fr') });
export const ResetInput = z.object({
  token: z.string().min(20).max(200),
  password: z.string(),
  confirm: z.string(),
});

export type PasswordProblem = 'passwords_differ' | 'password_too_short' | 'password_too_long';

/** Why a new password is refused, or null. The same rule at sign-up and at reset. */
export function passwordProblem(password: string, confirm: string): PasswordProblem | null {
  if (password.length < PASSWORD_MIN) return 'password_too_short';
  if (password.length > PASSWORD_MAX) return 'password_too_long';
  if (password !== confirm) return 'passwords_differ';
  return null;
}

/** True until the person has accepted the current terms. */
export function needsTerms(account: Pick<Account, 'termsVersion'>): boolean {
  return account.termsVersion !== TERMS_VERSION;
}

/** Listed addresses are admins, others members; the list is read at each sign-in. */
export function roleFor(email: string, admins: readonly string[]): Role {
  const wanted = email.toLowerCase();
  return admins.some((admin) => admin.toLowerCase() === wanted) ? 'admin' : 'member';
}

export function sessionExpiry(now: Date): Date {
  return new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
}

export function resetExpiry(now: Date): Date {
  return new Date(now.getTime() + RESET_MINUTES * 60 * 1000);
}
