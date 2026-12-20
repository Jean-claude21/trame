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
  forbidden: m.error_forbidden,
  space_not_found: m.error_space_not_found,
  invalid_name: m.error_invalid_name,
  personal_space: m.error_personal_space,
  confirm_name: m.error_confirm_name,
  already_member: m.error_already_member,
  last_owner: m.error_last_owner,
  member_not_found: m.error_member_not_found,
  invitation_not_found: m.error_invitation_not_found,
  type_taken: m.error_type_taken,
  type_close: m.error_type_close,
  invalid_type: m.error_invalid_type,
  invalid_app: m.error_invalid_app,
  field_title_missing: m.error_field_title_missing,
  field_duplicate_key: m.error_field_duplicate_key,
  field_duplicate_option: m.error_field_duplicate_option,
  kind_change_refused: m.error_kind_change_refused,
  value_bad_value: m.error_value_bad_value,
  value_required: m.error_value_required,
  value_unknown_field: m.error_value_unknown_field,
  value_not_unique: m.error_value_not_unique,
  value_link_invalid: m.error_value_link_invalid,
  entry_not_found: m.error_entry_not_found,
  changed_since: m.error_changed_since,
  change_not_proposed: m.error_change_not_proposed,
  change_not_applied: m.error_change_not_applied,
  invalid_change: m.error_invalid_change,
};

/** The sentence a person reads for an error code; anything unknown reads as a general failure. */
export function errorText(code: string): string {
  return (MESSAGES[code] ?? m.error_internal)();
}
