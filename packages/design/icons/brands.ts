import type { IconName } from './sprite.ts';

/** How a service is shown: its real name and logo (never text alone). Keyed by service id. */
export const BRANDS: Record<string, { name: string; icon: IconName }> = {
  claude: { name: 'Claude', icon: 'l-claude' },
  chatgpt: { name: 'ChatGPT', icon: 'l-openai' },
  telegram: { name: 'Telegram', icon: 'l-telegram' },
  drive: { name: 'Google Drive', icon: 'l-drive' },
  calendar: { name: 'Google Agenda', icon: 'l-gcal' },
  google: { name: 'Google', icon: 'l-google' },
};
