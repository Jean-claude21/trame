export interface TrameAction {
  /** What it does, for the model. */
  does: string;
  /** `:space` is the space named; the other parts are read from `input`. */
  route: string;
  /** What `input` holds, `?` for what may be left out. */
  input?: string;
  /** What it does is final, reaches someone else or opens a door: it waits for the person's yes. */
  yes?: true;
  /** It waits for the yes only when one of these is given: it then reaches someone else. */
  yesWith?: readonly string[];
  /** The body names the space too. */
  spaceInBody?: true;
  /** Values the action always sends. */
  fixed?: Record<string, unknown>;
  /** Without these, or with another value, nobody is even asked: a yes is for something that can be done. */
  needs?: Record<string, readonly string[] | null>;
  /** What must be connected first: said before anyone is asked for a yes (spec 085). */
  first?: 'calendar';
  /** Never taken from an assistant, with where it is done. */
  never?: { key: string; page: Page };
}

export const PAGES = {
  account: 'name, language, devices, sign out, closing the account',
  password: 'a new password, by e-mail',
  plan: 'the plan and paying',
  data: 'the whole copy of what they hold',
  access: 'the rights of their AIs, a program’s key',
  services: 'signing in to a service, its keys, what each outside action may do',
  accounts: 'everything connected: what uses it, pausing or disconnecting it, the sites signed in',
  'my-ai': 'which AI answers in Trame: Trame’s own, or theirs with their key and its daily limit',
  routines: 'the routines',
  space: 'the space and its members',
  history: 'the history',
  agenda: 'the agenda',
  files: 'the files',
  mail: 'their mail, across their mailboxes, and connecting one more',
  administration: 'the platform’s administration, for its administrators',
} as const;
export type Page = keyof typeof PAGES;

export const ID = 'its id';
export const ROLES = ['read', 'propose', 'edit'];
export const SHARED_PART =
  '{kind:"app"|"type"|"view"|"entry" (type: a collection), target: its id, fields?:{<collection id>:[keys shown]} (left out: what the view shows, or every field), timeZone}';
