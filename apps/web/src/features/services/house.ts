import { isHouse } from '@/shared/words/credit.ts';
import type { ToolAction } from '@/shared/data/tools.ts';
import * as m from '@/paraglide/messages.js';

/** Trame's own services in the person's language; one not known here keeps its own words. */
const TITLE: Record<string, () => string> = {
  watch: m.house_watch,
  feed: m.house_feed,
  catalog_search: m.house_catalog_search,
  catalog_show: m.house_catalog_show,
  catalog_call: m.house_catalog_call,
};
const FIELD: Record<string, { name: () => string; hint: () => string }> = {
  'watch.url': { name: m.house_url, hint: m.house_watch_url },
  'watch.what': { name: m.house_what, hint: m.house_what_hint },
  'feed.url': { name: m.house_url, hint: m.house_feed_url },
  'feed.words': { name: m.house_words, hint: m.house_words_hint },
  'feed.limit': { name: m.house_limit, hint: m.house_limit_hint },
};
/** What services commonly call their gestures, whichever they are. */
const COMMON: Record<string, () => string> = {
  search_messages: m.act_search_messages,
  read_message: m.act_read_message,
  get_file: m.act_get_file,
  send_message: m.act_send_message,
  reply: m.act_reply,
};
type Of = { preset: string | null } | undefined;
export const actionTitle = (tool: Of, action: Pick<ToolAction, 'name' | 'title'>) =>
  (tool && isHouse(tool) && TITLE[action.name]?.()) || COMMON[action.name]?.() || action.title;
export const fieldWords = (tool: Of, action: string, key: string) =>
  tool && isHouse(tool) ? FIELD[`${action}.${key}`] : undefined;
