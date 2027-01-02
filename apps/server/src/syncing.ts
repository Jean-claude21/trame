import type { Database, Vault } from '@trame/platform';
import { byKey, localTool, type Followed } from '@trame/sync';
import { accessThrough, type Tools } from '@trame/tools';
import { googleFolders, googleTasks } from '@trame/adapter-follow-google';
import { bank } from '@trame/adapter-follow-bank';
import { notion } from '@trame/adapter-follow-notion';
import { todoist } from '@trame/adapter-follow-todoist';
import { TOOL_PRESETS } from '@trame/adapter-tool-presets';

/**
 * The tools a list can go with (spec 110). Google opens with the agreement given when its service was
 * connected; the others with a key the person makes there. `sample`: development without Google's
 * client, where a tool of ours stands in for it.
 */
export function followedTools(
  db: Database,
  tools: Tools,
  vault: Vault | null,
  sample: boolean,
  /** Bank accounts, read only, through the application registered for them. */
  banks: { app?: string | undefined; key?: string | undefined } = {},
): Followed[] {
  const preset = (id: string) => TOOL_PRESETS.find((p) => p.id === id)!;
  const through = (id: string) => (accountId: string) =>
    accessThrough(db, tools, accountId, preset(id).address);
  const named = (id: string) => ({ id, name: preset(id).name });
  const stand = localTool();
  if (sample) {
    stand.touch('t1', { title: 'Appeler la mairie', due: '2027-01-08', notes: null, done: false });
    stand.touch('t2', { title: 'Rendre les livres', due: null, notes: 'Au comptoir', done: false });
    stand.touch('t3', { title: 'Payer la cantine', due: '2027-01-05', notes: null, done: true });
  }
  const BANK_BACK = '/v1/banks/return';
  return [
    ...(banks.app && banks.key && vault
      ? [
          {
            id: 'bank',
            name: 'Banque',
            english: 'Bank',
            ...bank({ app: banks.app, key: banks.key, back: BANK_BACK }),
            access: byKey(db, vault, 'bank'),
            rests: true as const,
            dated: true as const,
            linkless: true as const,
          },
        ]
      : []),
    sample
      ? { ...named('gtasks'), translation: stand, access: async () => 'sample' }
      : { ...named('gtasks'), translation: googleTasks(), access: through('gtasks') },
    {
      id: 'gfiles',
      name: 'Google Drive',
      translation: googleFolders(),
      access: through('gfiles'),
    },
    {
      id: 'todoist',
      name: 'Todoist',
      translation: todoist(),
      access: byKey(db, vault, 'todoist'),
      keyAt: 'https://app.todoist.com/app/settings/integrations/developer',
    },
    {
      id: 'notion',
      name: 'Notion',
      translation: notion(),
      access: byKey(db, vault, 'notion'),
      keyAt: 'https://www.notion.so/profile/integrations',
    },
  ];
}
