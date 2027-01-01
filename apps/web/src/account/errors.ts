import * as m from '@/paraglide/messages.js';

const MESSAGES: Record<string, () => string> = {
  passwords_differ: m.error_passwords_differ,
  password_too_short: m.error_password_too_short,
  password_too_long: m.error_password_too_long,
  terms_not_accepted: m.error_terms_not_accepted,
  invalid_email: m.error_invalid_email,
  email_taken: m.error_email_taken,
  invalid_credentials: m.error_invalid_credentials,
  identity_expired: m.error_identity_expired,
  identity_taken: m.identity_taken,
  reset_invalid: m.error_reset_invalid,
  invitation_invalid: m.error_invitation_invalid,
  invitation_other_email: m.error_invitation_other_email,
  forbidden: m.error_forbidden,
  invalid_access: m.error_invalid_access,
  invalid_routine: m.error_invalid_routine,
  moment_past: m.error_moment_past,
  invalid_tool: m.error_invalid_tool,
  assistant_unavailable: m.error_assistant_unavailable,
  assistant_day_spent: m.error_assistant_day_spent,
  own_ai_refused: m.error_own_ai_refused,
  own_ai_empty: m.error_own_ai_empty,
  own_ai_model: m.error_own_ai_model,
  own_ai_busy: m.error_own_ai_busy,
  own_ai_day_spent: m.error_own_ai_day_spent,
  own_ai_failed: m.error_own_ai_failed,
  own_ai_address: m.error_own_ai_address,
  own_ai_list: m.error_own_ai_list,
  own_ai_key_needed: m.error_own_ai_key_needed,
  invalid_own_ai: m.error_invalid_own_ai,
  routine_exists: m.error_routine_exists,
  plan_spaces: m.error_plan_spaces,
  plan_people: m.error_plan_people,
  plan_plus: m.error_plan_plus,
  invalid_checkout: m.error_invalid_checkout,
  store_unavailable: m.error_store_unavailable,
  store_unreachable: m.error_store_unreachable,
  phone_refused: m.error_phone_refused,
  copy_running: m.error_copy_running,
  calls_spent: m.error_calls_spent,
  assistant_failed: m.error_assistant_failed,
  file_unread: m.error_file_unread,
  sheet_unreadable: m.error_sheet_unreadable,
  too_long_for_pdf: m.error_too_long_for_pdf,
  invalid_talk: m.error_assistant_failed,
  voice_unavailable: m.error_voice_unavailable,
  voice_failed: m.error_voice_failed,
  voice_full: m.error_voice_full,
  voice_lost: m.error_voice_lost,
  voice_idle: m.error_voice_idle,
  microphone: m.error_microphone,
  note_empty: m.error_note_empty,
  talk_not_found: m.error_talk_not_found,
  tool_sign_in_failed: m.error_tool_sign_in_failed,
  tool_call_not_waiting: m.error_tool_call_not_waiting,
  work_over: m.error_work_over,
  service_credit: m.error_credit_spent,
  day_nowhere: m.error_day_nowhere,
  day_no_end: m.error_day_no_end,
  rule_not_tried: m.error_rule_not_tried,
  work_not_found: m.error_work_not_found,
  invalid_work: m.error_invalid_work,
  tool_not_found: m.error_tool_not_found,
  mail_not_found: m.error_mail_not_found,
  mail_not_written: m.error_mail_not_written,
  mail_file_elsewhere: m.mail_file_there,
  mailbox_closed: m.error_mailbox_closed,
  mailbox_not_found: m.error_mailbox_not_found,
  mailbox_refused: m.error_mailbox_refused,
  invalid_mail: m.error_invalid_mail,
  routine_not_yours: m.error_routine_not_yours,
  invalid_try: m.error_invalid_try,
  idea_answered: m.error_idea_answered,
  tools_unavailable: m.tools_unavailable,
  reminder_in_chat: m.error_reminder_in_chat,
  device_unsupported: m.error_device_unsupported,
  devices_unavailable: m.devices_absent,
  device_not_found: m.devices_gone,
  routine_not_found: m.error_routine_not_found,
  access_name_taken: m.error_access_name_taken,
  access_not_found: m.error_access_not_found,
  messenger_unavailable: m.error_messenger_unavailable,
  messenger_not_linked: m.error_messenger_not_linked,
  confirm_mismatch: m.error_confirm_mismatch,
  space_not_found: m.error_space_not_found,
  invalid_name: m.error_invalid_name,
  personal_space: m.error_personal_space,
  confirm_name: m.error_confirm_name,
  already_member: m.error_already_member,
  already_shared: m.error_already_shared,
  too_many_shares: m.error_too_many_shares,
  share_empty: m.error_share_empty,
  share_not_found: m.error_share_not_found,
  shared_not_found: m.error_shared_not_found,
  share_invalid: m.error_share_invalid,
  share_other_email: m.error_share_other_email,
  shared_not_allowed: m.error_shared_not_allowed,
  shared_outside: m.error_shared_outside,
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
  field_formula_syntax: m.error_field_formula,
  field_formula_unknown_field: m.error_field_formula,
  field_formula_unknown_function: m.error_field_formula,
  field_formula_arity: m.error_field_formula,
  field_formula_cycle: m.error_field_formula_cycle,
  field_rollup_link: m.error_field_rollup_link,
  field_rollup_of: m.error_field_rollup_of,
  field_rollup_where: m.error_field_rollup_where,
  value_computed: m.error_value_computed,
  kind_change_refused: m.error_kind_change_refused,
  value_bad_value: m.error_value_bad_value,
  value_required: m.error_value_required,
  value_unknown_field: m.error_value_unknown_field,
  value_not_unique: m.error_value_not_unique,
  value_link_invalid: m.error_value_link_invalid,
  value_link_loop: m.error_value_link_loop,
  value_person_invalid: m.error_value_person_invalid,
  template_not_found: m.error_template_not_found,
  template_value: m.error_template_value,
  entry_not_found: m.error_entry_not_found,
  changed_since: m.error_changed_since,
  change_not_proposed: m.error_change_not_proposed,
  change_not_applied: m.error_change_not_applied,
  invalid_change: m.error_invalid_change,
  invalid_table: m.error_invalid_table,
  invalid_layout: m.error_invalid_layout,
  capture_not_set: m.error_capture_not_set,
  entry_same_collection: m.error_entry_same_collection,
  calendar_off: m.error_calendar_off,
  calendar_list_missing: m.error_calendar_list_missing,
  invalid_calendars: m.error_invalid_calendars,
  calendar_broken: m.error_calendar_broken,
  calendar_read_only: m.error_calendar_read_only,
  calendar_unreachable: m.error_calendar_unreachable,
  sync_exists: m.error_sync_exists,
  invalid_sync: m.error_invalid_sync,
  sync_not_found: m.error_sync_not_found,
  sync_field_gone: m.error_sync_field_gone,
  sync_some_refused: m.error_sync_some_refused,
  drive_not_connected: m.error_drive_not_connected,
  drive_unavailable: m.error_drive_unavailable,
  drive_state_invalid: m.error_drive_state_invalid,
  file_too_large: m.error_file_too_large,
  files_too_large: m.error_files_too_large,
  file_empty: m.error_file_empty,
  file_duplicate: m.error_file_duplicate,
  invalid_talk_name: m.error_invalid_talk_name,
  invalid_need: m.error_invalid_need,
  invalid_meaning: m.error_invalid_meaning,
  meaning_not_found: m.error_meaning_not_found,
  invalid_habit: m.error_invalid_habit,
  habits_full: m.error_habits_full,
  habit_not_found: m.error_habit_not_found,
  file_in_use: m.error_file_in_use,
  file_missing: m.error_file_missing,
  file_unreachable: m.error_file_unreachable,
  file_not_found: m.error_file_not_found,
  upload_not_found: m.error_upload_not_found,
  value_file_invalid: m.error_value_file_invalid,
  invalid_upload: m.error_invalid_upload,
  unreachable: m.error_unreachable,
  field_default: m.error_field_default,
  field_done: m.error_field_default,
  field_bounds: m.error_field_bounds,
};

/** A refusal about one field names it, and says the limit or the value (spec 035). */
function fieldError(code: string, details: Record<string, unknown>): string | null {
  const label = typeof details.label === 'string' ? details.label : null;
  if (!label) return null;
  const { atLeast, atMost } = details as { atLeast?: number; atMost?: number };
  switch (code) {
    case 'value_required':
      return m.error_value_required_of({ label });
    case 'value_bad_value':
      return m.error_value_bad_of({ label });
    case 'template_value':
      return m.error_template_value_of({ label, name: String(details.template ?? '') });
    case 'value_not_unique':
      return m.error_value_twin_of({ label });
    case 'field_has_twins':
      return m.error_field_has_twins({ label, value: String(details.value ?? '') });
    case 'value_out_of_bounds':
      return atLeast !== undefined && atMost !== undefined
        ? m.error_value_between({ label, from: atLeast, to: atMost })
        : atLeast !== undefined
          ? m.error_value_at_least({ label, from: atLeast })
          : m.error_value_at_most({ label, to: atMost ?? 0 });
    default:
      return null;
  }
}

/** The sentence a person reads for an error code; anything unknown reads as a general failure. */
export function errorText(code: string, details: Record<string, unknown> = {}): string {
  if (code === 'plan_apps') return m.error_plan_apps({ max: String(details.max ?? '') });
  if (code === 'too_many_tools') return m.error_too_many_tools({ max: String(details.max ?? '') });
  if (code === 'service_refused')
    return m.error_service_refused({ words: String(details.words ?? '').slice(0, 300) });
  const about = fieldError(code, details);
  if (about) return about;
  return (MESSAGES[code] ?? m.error_internal)();
}
