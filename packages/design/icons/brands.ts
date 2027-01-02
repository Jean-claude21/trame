import type { IconName } from './sprite.ts';

/** How a service is shown: its real name and logo (never text alone). Keyed by service id. */
export const BRANDS: Record<string, { name: string; icon: IconName }> = {
  claude: { name: 'Claude', icon: 'l-claude' },
  chatgpt: { name: 'ChatGPT', icon: 'l-openai' },
  openai: { name: 'OpenAI', icon: 'l-openai' },
  anthropic: { name: 'Claude', icon: 'l-claude' },
  gemini: { name: 'Gemini', icon: 'l-gemini' },
  rodiumai: { name: 'RodiumAi', icon: 'l-rodiumai' },
  openrouter: { name: 'OpenRouter', icon: 'l-openrouter' },
  vercel: { name: 'Vercel AI Gateway', icon: 'l-vercel' },
  telegram: { name: 'Telegram', icon: 'l-telegram' },
  messenger: { name: 'Telegram', icon: 'l-telegram' },
  drive: { name: 'Google Drive', icon: 'l-drive' },
  calendar: { name: 'Google Agenda', icon: 'l-gcal' },
  gmail: { name: 'Gmail', icon: 'l-gmail' },
  gcontacts: { name: 'Google Contacts', icon: 'l-gcontacts' },
  gfiles: { name: 'Google Drive', icon: 'l-drive' },
  gdocs: { name: 'Google Docs', icon: 'l-gdocs' },
  gsheets: { name: 'Google Sheets', icon: 'l-gsheets' },
  gtasks: { name: 'Google Tasks', icon: 'l-gtasks' },
  notion: { name: 'Notion', icon: 'l-notion' },
  todoist: { name: 'Todoist', icon: 'l-todoist' },
  /** Each bank keeps its name; they share one picture. */
  bank: { name: 'Banque', icon: 'i-wallet' },
  treg: { name: 'Treg', icon: 'l-treg' },
  /** Trame's own services (spec 093). */
  trame: { name: 'Trame', icon: 'm-trame' },
  google: { name: 'Google', icon: 'l-google' },
  /** Who one signs in with instead of a password. */
  identity: { name: 'Google', icon: 'l-google' },
};

/** The logo of a mailbox, from what it was connected as or from its address; an envelope otherwise. */
export function mailLogo(preset: string | null, email: string | null): IconName {
  const known = preset ? BRANDS[preset] : undefined;
  if (known) return known.icon;
  const domain = email?.split('@')[1]?.toLowerCase() ?? '';
  if (/^(gmail|googlemail)\.com$/.test(domain)) return 'l-gmail';
  return /^(proton\.me|protonmail\.(com|ch)|pm\.me)$/.test(domain) ? 'l-proton' : 'i-mail';
}

/** The logo for an assistant from the name it registered with (Claude, ChatGPT…), or a robot. */
export function assistantLogo(name: string): IconName {
  const n = name.toLowerCase();
  if (n.includes('claude')) return BRANDS.claude!.icon;
  if (n.includes('chatgpt') || n.includes('openai') || n.includes('codex'))
    return BRANDS.chatgpt!.icon;
  return 'i-bot';
}

/** Where an assistant keeps its scheduled tasks, and its own help about them (read on 2026-12-22). */
export const SCHEDULERS_AT = {
  chatgpt: {
    url: 'https://chatgpt.com/',
    help: 'https://help.openai.com/en/articles/10291617',
  },
  claude: {
    url: 'https://claude.ai/code/routines',
    help: 'https://code.claude.com/docs/en/routines',
  },
};
