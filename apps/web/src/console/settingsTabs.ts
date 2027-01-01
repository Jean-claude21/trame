import * as m from '@/paraglide/messages.js';

/** The settings, one tab at a time (audit 028): each tab one question. */
export const SETTINGS_TABS = [
  'space',
  'access',
  'routines',
  'services',
  'accounts',
  'my-ai',
  'data',
  'plan',
  'account',
] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];
export const TAB_NAME: Record<SettingsTab, () => string> = {
  space: m.settings_tab_space,
  access: m.settings_tab_access,
  routines: m.settings_tab_routines,
  services: m.settings_tab_services,
  accounts: m.settings_tab_accounts,
  'my-ai': m.settings_tab_ai,
  data: m.settings_tab_data,
  plan: m.settings_tab_plan,
  account: m.settings_tab_account,
};
