import { type Page, type TrameAction, PAGES } from './domain-action.ts';
import { READING } from './domain-actions-read.ts';
import { TIME } from './domain-actions-time.ts';
import { MAIL } from './domain-actions-mail.ts';
import { PERSON } from './domain-actions-person.ts';
import { PLUGGED } from './domain-actions-plugged.ts';

/** Whether an action works in the person's own calendar: it then shows as that service. */
export const inCalendar = (action: unknown) =>
  typeof action === 'string' && Boolean(ACTIONS[action]?.route.includes('/me/calendar'));

export const pageAddress = (base: string, space: string, page: Page): string =>
  page === 'password'
    ? `${base}/forgot`
    : page === 'administration'
      ? `${base}/admin`
      : ['history', 'agenda', 'files', 'mail'].includes(page)
        ? `${base}/s/${space}/${page}`
        : `${base}/s/${space}/settings?tab=${page}`;
export const ACTIONS: Record<string, TrameAction> = {
  ...READING,
  ...TIME,
  ...MAIL,
  ...PERSON,
  ...PLUGGED,
};

/** Routes the gestures already do: which one. */
export const BY_GESTURE: Record<string, string> = {
  'GET /v1/spaces': 'find',
  'GET /v1/spaces/:/structure': 'find',
  'GET /v1/spaces/:/counts': 'find',
  'GET /v1/spaces/:/entries': 'find',
  'GET /v1/spaces/:/search': 'find',
  'GET /v1/spaces/:/files': 'find',
  'GET /v1/spaces/:/entries/:': 'show',
  'GET /v1/spaces/:/files/:': 'show',
  'POST /v1/spaces/:/changes': 'remember',
  'POST /v1/spaces/:/types/check': 'shape',
  'POST /v1/spaces/:/uploads': 'upload',
  'GET /v1/spaces/:/routines': 'schedule',
  'GET /v1/spaces/:/habits': 'habit',
  'POST /v1/spaces/:/habits': 'habit',
  'PATCH /v1/spaces/:/habits/:': 'habit',
  'DELETE /v1/spaces/:/habits/:': 'habit',
  'GET /v1/spaces/:/learnt': 'habit',
  'POST /v1/spaces/:/rules': 'habit',
  'PATCH /v1/spaces/:/rules/:': 'habit',
  'DELETE /v1/spaces/:/rules/:': 'habit',
  'POST /v1/spaces/:/changes/:/accept': 'decide',
  'POST /v1/spaces/:/changes/:/refuse': 'decide',
  'POST /v1/me/tools/:/call': 'use_tool',
  'POST /v1/me/tool-calls/:/decide': 'confirm',
};

/** What an assistant never does, and why; `page` when the person does it there. */
export const RESERVED: Record<string, { why: string; page?: Page }> = {
  'POST /v1/me/day/hands': { why: 'only tells the screen who can do a thing' },
  'POST /v1/me/day/start': { why: 'the first screen; an AI does it with remember and create_app' },
  'POST /v1/me/uses/:': { why: 'the person judges a work; an AI never judges its own' },
  'DELETE /v1/me': { why: 'closing the account is theirs alone', page: 'account' },
  'GET /v1/me/export': { why: 'a file for their browser', page: 'data' },
  'POST /v1/me/terms': { why: 'terms are accepted by the person, reading them' },
  'GET /v1/me/identity': { why: 'how they sign in', page: 'account' },
  'DELETE /v1/me/identity': { why: 'how they sign in', page: 'account' },
  'POST /v1/devices': { why: 'a device allows reminders on itself', page: 'account' },
  'PATCH /v1/me/tools/:': { why: 'an AI never widens what it may do outside', page: 'services' },
  'POST /v1/assistants/:': { why: 'an AI never sets the rights of an AI', page: 'access' },
  'POST /v1/spaces/:/keys': { why: 'a key is a secret, shown once to the person', page: 'access' },
  'POST /v1/spaces/:/keys/:': { why: 'an AI never sets rights', page: 'access' },
  'POST /v1/spaces/:/keys/:/key': { why: 'a key is a secret', page: 'access' },
  'GET /v1/me/ai': { why: 'which AI answers, and what theirs costs', page: 'my-ai' },
  'GET /v1/me/ai/:/models': { why: 'only fills the choice of a model', page: 'my-ai' },
  'PUT /v1/me/ai': { why: 'a key is a secret, and it spends their money', page: 'my-ai' },
  'GET /v1/me/browser': { why: 'their own browser; an AI uses it with browse', page: 'accounts' },
  'POST /v1/me/browser/view': { why: 'the live page, for the person’s own screen' },
  'POST /v1/me/browser/hand': { why: 'the person takes the hand, or gives it back' },
  'PATCH /v1/me/browser/sites/:': { why: 'an AI never widens what it may open', page: 'accounts' },
  'DELETE /v1/me/browser/sites/:': { why: 'their sign-ins are theirs', page: 'accounts' },
  'GET /v1/me/computer': { why: 'their own computer; a work uses it by a step', page: 'accounts' },
  'DELETE /v1/me/computer': { why: 'the files it keeps are theirs', page: 'accounts' },
  'GET /v1/me/computer/runs/:': { why: 'the card of a program, for the person’s own screen' },
  'GET /v1/me/computer/works/:': { why: 'the files of a work, for the person’s own screen' },
  'POST /v1/me/computer/runs/:/stop': { why: 'the person stops what runs for them' },
  'GET /v1/me/computer/files/:': { why: 'a file for their browser' },
  'POST /v1/computer/told/:': { why: 'their computer itself, when a program ends' },
  'DELETE /v1/me/browser': { why: 'their sign-ins are theirs', page: 'accounts' },
  'PUT /v1/me/sources/:/key': { why: 'a key is a secret', page: 'services' },
  'DELETE /v1/me/sources/:/key': { why: 'their keys are theirs', page: 'services' },
  'GET /v1/me/sources/:/choices': { why: 'only fills the choice of a bank', page: 'services' },
  'POST /v1/me/sources/:/open': {
    why: 'only the person agrees, on the page of their bank',
    page: 'services',
  },
  'DELETE /v1/me/sources/:/opened/:': { why: 'their agreements are theirs', page: 'services' },
  'POST /v1/me/follows/:/same': { why: 'only the person says if two are one', page: 'services' },
  'POST /v1/me/follows/:/part/:': { why: 'only the person takes two apart', page: 'services' },
  'POST /v1/me/follows/:/settle': { why: 'only the person chooses a version', page: 'services' },
  'POST /v1/me/follows/opened/:': { why: 'only tells that a screen was opened' },
  'GET /v1/me/origins': { why: 'only tells which entries a tool knows; find reads them' },
  'GET /v1/me/origins/:': { why: 'only shows on an entry where it comes from' },
  'GET /v1/me/linked': {
    why: 'the page of every account; tools lists the services',
    page: 'accounts',
  },
  'PATCH /v1/me/linked/:/:': { why: 'an AI never widens what it may open', page: 'accounts' },
  'DELETE /v1/me/linked/:/:': { why: 'disconnecting is theirs', page: 'accounts' },
  'DELETE /v1/me/ai': { why: 'which AI answers is their choice', page: 'my-ai' },
  'GET /v1/me/understanding': { why: 'what an AI may read by itself', page: 'my-ai' },
  'PUT /v1/me/understanding': { why: 'an AI never widens what it may read', page: 'my-ai' },
  'POST /v1/spaces/:/files/:/parts': {
    why: 'reads a receipt for their screen; an AI reads the file with find and writes the entries',
  },
  'GET /v1/me/photo': { why: 'a picture for their browser' },
  'GET /v1/spaces/:/people/:/photo': { why: 'a picture for their browser' },
  'GET /v1/admin/overview': { why: 'the platform, not their life', page: 'administration' },
  'GET /v1/admin/people': { why: 'the platform, not their life', page: 'administration' },
  'POST /v1/admin/people/:/plan': {
    why: 'the platform, not their life',
    page: 'administration',
  },
  'GET /v1/admin/needs': { why: 'the platform, not their life', page: 'administration' },
  'POST /v1/admin/needs/met': { why: 'the platform, not their life', page: 'administration' },
  'GET /v1/spaces/:/changes/sources': { why: 'only draws the filters of a screen' },
  'GET /v1/spaces/:/files/:/content': { why: 'the bytes; show gives the words and the link' },
  'GET /v1/shared/:/files/:/content': { why: 'the bytes; the person opens them in Trame' },
  'POST /v1/spaces/:/services/try': {
    why: 'fills a form; an AI calls the service with use_tool, under its rights',
    page: 'routines',
  },
  'POST /v1/spaces/:/mail/write': { why: 'an AI writes the message itself, then mail_send' },
  'POST /v1/me/mail/servers': { why: 'fills the form where a password is typed', page: 'mail' },
  'POST /v1/spaces/:/previews': { why: 'draws a link on a screen; an AI reads the page itself' },
  'GET /v1/spaces/:/previews/:/picture': { why: 'draws a link on a screen' },
  'POST /v1/shared/:/previews': { why: 'draws a link on a screen' },
  'GET /v1/shared/:/previews/:/picture': { why: 'draws a link on a screen' },
  'GET /v1/me/pictures': { why: 'draws a picture on a screen' },
  'GET /v1/oauth/requests/:': { why: 'the consent screen of an AI' },
  'POST /v1/oauth/requests/:': { why: 'only the person lets an AI in' },
  'POST /v1/calendar/hook': { why: 'the calendar’s service knocks here' },
  'POST /v1/store/events': { why: 'the store writes here' },
  'POST /v1/spaces/:/talks/names': { why: 'done by itself' },
  'POST /v1/spaces/:/talk': { why: 'the chat itself' },
  'POST /v1/spaces/:/talk/files': { why: 'the chat itself' },
  'POST /v1/spaces/:/talk/render': { why: 'the chat itself' },
  'POST /v1/spaces/:/talk/call': { why: 'the call itself' },
  'POST /v1/spaces/:/talk/do': { why: 'the call itself' },
  'POST /v1/me/talks/:/heard': { why: 'the call itself' },
  'POST /v1/me/talks/listen': { why: 'the chat itself' },
  'POST /v1/me/talks/say': { why: 'the chat itself' },
};

/** Operations of a Change that no gesture writes, and why. */
export const RESERVED_OPS: Record<string, string> = {
  'access.create': 'a key is a secret, shown once to the person',
  'access.update': 'an AI never sets rights',
  'access.revoke': 'through manage {action:"program_disconnect"}',
  'file.add': 'through upload',
  'file.version': 'through upload with replaces',
  'routine.update': 'through schedule',
  'routine.delete': 'through schedule',
};

/** A route with its parameters unnamed, to compare them. */
export const shapeOf = (route: string) => route.replace(/:[a-z]+(\{[^/]*\})?(?=\/|$)/gi, ':');

const reads = (a: TrameAction) => a.route.startsWith('GET ');
const line = ([name, a]: [string, TrameAction]) =>
  `- ${name}${a.input ? ` ${a.input}` : ''}: ${a.does}${a.yes ? ' [waits for their yes]' : ''}`;
/** The whole catalogue in words, for whoever asks what can be done. */
export function actionsSaid(only?: 'reads'): string[] {
  const all = Object.entries(ACTIONS);
  return [
    'To see:',
    ...all.filter(([, a]) => reads(a)).map(line),
    ...(only ? [] : ['To do:', ...all.filter(([, a]) => !reads(a)).map(line)]),
    'page {page}: the exact address of what only the person can do themselves:',
    ...Object.entries(PAGES).map(([name, what]) => `- ${name}: ${what}`),
  ];
}
