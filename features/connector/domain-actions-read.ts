import { ID, type TrameAction } from './domain-action.ts';

/** What can be read. */
export const READING: Record<string, TrameAction> = {
  // What can be read.
  history: {
    does: 'what changed in a space (what happened today, who did what), the latest first, each with its change id',
    route: 'GET /v1/spaces/:space/changes',
    input:
      '{who?:"me"|"members"|"ai"|"routines", app?:<app id>, state?:"applied"|"undone"|"refused"|"proposed", before?:<date-time, for the rest>, limit?}',
  },
  deleted: {
    does: 'entries that were deleted; undo their change to bring one back',
    route: 'GET /v1/spaces/:space/deleted',
    input: '{before?}',
  },
  conversations: {
    does: 'past conversations with Trame, written or spoken, searched by words',
    route: 'GET /v1/spaces/:space/talks',
    input: '{q?}',
  },
  conversation: {
    does: 'one past conversation, whole',
    route: 'GET /v1/me/talks/:talk',
    input: `{talk:${ID}}`,
  },
  events: {
    does: 'events of the person’s own calendar (find {during} or {from, to} already gives them beside the entries)',
    route: 'GET /v1/me/calendar/events',
    input: '{from, to: "YYYY-MM-DD", 62 days at most, tz: their time zone}',
  },
  calendars: {
    does: 'their calendars, and which ones Trame reads',
    route: 'GET /v1/me/calendar/list',
  },
  calendar_follows: {
    does: 'the collections that follow their calendar',
    route: 'GET /v1/me/calendar/syncs',
  },
  meanings: {
    does: 'what Trame understood of each collection, in a sentence, and whether the person confirmed it',
    route: 'GET /v1/spaces/:space/meanings',
  },
  meaning_correct: {
    does: 'keeps what the person just said of a collection: it is right, it means something else, or it is to be left out',
    route: 'PUT /v1/spaces/:space/meanings/:type',
    input:
      '{type:<collection id>, answer:"right"|"mine"|"leave", phrase?:<with mine: their sentence>, roles?:["aimed"|"done"|"dated"|"measured"|"kept"|"person"]}',
    // Opening a private matter is done by the person, on the screen.
    needs: { answer: ['right', 'mine', 'leave'] },
  },
  members: {
    does: 'who is in a space, their roles, the invitations sent',
    route: 'GET /v1/spaces/:space/members',
  },
  account: { does: 'their name, address, language', route: 'GET /v1/me' },
  plan: { does: 'their plan, what it costs, their payments', route: 'GET /v1/me/plan' },
  usage: { does: 'what Trame’s AI and the calls used', route: 'GET /v1/me/assistant' },
  calendar_state: { does: 'whether their calendar is connected', route: 'GET /v1/me/calendar' },
  drive_state: { does: 'whether their Drive is connected', route: 'GET /v1/me/drive' },
  drive_folder: { does: 'the address of their Trame folder', route: 'GET /v1/me/drive/folder' },
  messenger_state: {
    does: 'whether their messenger is linked, and to which space',
    route: 'GET /v1/messenger',
  },
  devices: { does: 'the devices that receive reminders', route: 'GET /v1/devices' },
  services: { does: 'the outside tools connected, and those offered', route: 'GET /v1/me/tools' },
  waiting_calls: {
    does: 'the latest calls to outside tools; state "waiting" for those that need their yes',
    route: 'GET /v1/me/tool-calls',
    input: '{state?:"waiting"}',
  },
  ready_apps: {
    does: 'the whole apps ready to add, what each makes and how to begin: look here before making a common app from nothing',
    route: 'GET /v1/ready',
  },
  models: {
    does: 'the topics they gave as a model, each with its link',
    route: 'GET /v1/spaces/:space/models',
  },
  model_look: {
    does: 'what a model makes (theirs, or one whose link they were given), before adding it',
    route: 'GET /v1/models/:model',
    input: '{model:<id, the end of its link>}',
  },
  model_preview: {
    does: 'what giving a topic as a model would hold and what stays with them; say it before model_give',
    route: 'GET /v1/spaces/:space/apps/:app/model',
    input: '{app:<app id>}',
  },
  buttons: {
    does: 'their buttons that show on an entry now',
    route: 'GET /v1/spaces/:space/entries/:entry/buttons',
    input: '{entry:<entry id>}',
  },
  assistants: { does: 'the AIs they connected', route: 'GET /v1/assistants' },
  programs: { does: 'the programs with a key of a space', route: 'GET /v1/spaces/:space/keys' },
  morning: { does: 'their message of the morning', route: 'GET /v1/me/morning' },
  ideas: {
    does: 'the ideas put to them that wait for their yes, no or later; state "all" for the answered ones too',
    route: 'GET /v1/me/ideas',
    input: '{state?:"all"}',
  },
  ideas_routine: {
    does: 'when Trame looks for ideas by itself, in which services, and where it tells them (schedule sets it: what {kind:"ideas"})',
    route: 'GET /v1/me/ideas/routine',
  },
};
