import { BRANDS } from '@trame/design';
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

/** Nine tabs, six questions (spec 123): what the overview shows, and where each one opens. */
export const SETTINGS_GROUPS = {
  links: ['services', 'access', 'accounts'],
  auto: ['routines'],
  ai: ['my-ai'],
  you: ['account'],
  space: ['space'],
  plan: ['plan', 'data'],
} as const satisfies Record<string, readonly SettingsTab[]>;
export type SettingsGroup = keyof typeof SETTINGS_GROUPS;
/** The space goes by its own name. */
export const groupName = (group: SettingsGroup, space: string) =>
  ({
    links: m.settings_g_links,
    auto: m.settings_g_auto,
    ai: m.settings_g_ai,
    you: m.settings_g_you,
    space: () => space,
    plan: m.settings_g_plan,
  })[group]();
export const groupOf = (tab: SettingsTab) =>
  (Object.keys(SETTINGS_GROUPS) as SettingsGroup[]).find((g) =>
    (SETTINGS_GROUPS[g] as readonly SettingsTab[]).includes(tab),
  )!;

const brand = (id: string) => () => BRANDS[id]!.name;
/** What one looks for by its name, and the tab that holds it. */
export const SETTINGS_FOUND: Record<SettingsTab, (() => string)[]> = {
  services: [
    m.settings_tab_services,
    brand('gmail'),
    brand('calendar'),
    brand('drive'),
    brand('messenger'),
    m.follows_title,
  ],
  access: [m.assistant_add, brand('claude'), brand('chatgpt'), m.access_program, m.access_title],
  accounts: [m.settings_tab_accounts],
  routines: [m.morning_title, m.ideas_title, m.settings_routines],
  'my-ai': [m.calls_title, m.settings_own_ai, m.meanings_title],
  account: [
    m.account_name,
    m.photo_title,
    m.lang_label,
    m.account_theme,
    m.mascot_title,
    m.faces_title,
    m.identity_row,
    m.apps_title,
    m.devices_title,
    m.sign_out,
    m.account_delete,
  ],
  space: [
    m.space_name,
    m.settings_members,
    m.settings_invite,
    m.shares_title,
    m.capture_label,
    m.tidy_title,
    m.habits_title,
    m.settings_danger,
  ],
  plan: [m.settings_tab_plan, m.settings_minutes, m.plan_services],
  data: [m.account_export, m.takeover_title, m.copy_title],
};
