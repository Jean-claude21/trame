import * as m from '@/paraglide/messages.js';

/** Why a routine did not reach the person. */
export const REASON: Record<string, () => string> = {
  not_a_member: m.routine_failed_not_a_member,
  messenger_not_linked: m.routine_failed_messenger_not_linked,
  no_device: m.routine_failed_no_device,
  template_not_found: m.routine_failed_template,
  type_not_found: m.routine_failed_type,
  forbidden: m.routine_failed_right,
  value_required: m.routine_failed_value,
  value_not_unique: m.routine_failed_value,
  interrupted: m.routine_failed_interrupted,
  ask_failed: m.routine_failed_ask,
  assistant_unavailable: m.routine_failed_ask,
  assistant_day_spent: m.routine_failed_day_spent,
  own_ai_refused: m.error_own_ai_refused,
  own_ai_empty: m.error_own_ai_empty,
  own_ai_model: m.error_own_ai_model,
  own_ai_busy: m.error_own_ai_busy,
  own_ai_day_spent: m.error_own_ai_day_spent,
  drive_not_connected: m.copy_connect,
  plan_plus: m.error_plan_plus,
  drive_unavailable: m.copy_unavailable,
};
