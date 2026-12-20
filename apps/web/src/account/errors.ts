import * as m from '@/paraglide/messages.js';

const MESSAGES: Record<string, () => string> = {
  passwords_differ: m.error_passwords_differ,
  password_too_short: m.error_password_too_short,
  password_too_long: m.error_password_too_long,
  terms_not_accepted: m.error_terms_not_accepted,
  invalid_email: m.error_invalid_email,
  email_taken: m.error_email_taken,
  invalid_credentials: m.error_invalid_credentials,
  reset_invalid: m.error_reset_invalid,
  invitation_invalid: m.error_invitation_invalid,
  invitation_other_email: m.error_invitation_other_email,
};

/** The sentence a person reads for an error code; anything unknown reads as a general failure. */
export function errorText(code: string): string {
  return (MESSAGES[code] ?? m.error_internal)();
}
