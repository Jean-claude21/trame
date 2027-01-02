import { ID, ROLES, type TrameAction } from './domain-action.ts';

/** The calendar, what follows a tool, and the spaces with their members. */
export const TIME: Record<string, TrameAction> = {
  // What can be done.
  undo: {
    does: 'undoes a change, whole',
    route: 'POST /v1/spaces/:space/changes/:change/undo',
    input: '{change: id from history}',
  },
  event_create: {
    does: 'puts an event in their own calendar (an appointment they want kept in Trame is an entry)',
    route: 'POST /v1/me/calendar/events',
    first: 'calendar',
    input:
      '{title, start:"YYYY-MM-DDTHH:MM" or a day, end? (an hour later, or that day, when left out), timeZone, guests?:[e-mail addresses], meet?:true for a video link, place?, notes?}. An address is never guessed: take it from the person, their contacts (use_tool) or their entries; ask which one when several fit. Guests receive the invitation. Give back the video link',
    yesWith: ['guests'],
  },
  event_change: {
    does: 'changes an event of their main calendar',
    route: 'PATCH /v1/me/calendar/events/:event',
    first: 'calendar',
    input: `{event:${ID}, day:"YYYY-MM-DD" it starts on now, timeZone, title?, start?, end?, place?, notes?, meet?: true or false, guests?: the whole new list, tell: true when it has guests (they are told)}`,
    needs: { day: null },
    yesWith: ['guests', 'tell'],
  },
  event_delete: {
    does: 'deletes an event of their main calendar',
    route: 'DELETE /v1/me/calendar/events/:event',
    first: 'calendar',
    input: `{event:${ID}, day it starts on, timeZone, tell: true when it has guests (they are told)}`,
    yes: true,
    needs: { day: null },
  },
  calendars_choose: {
    does: 'which of their calendars Trame reads',
    route: 'PUT /v1/me/calendar/list',
    input: '{calendars:[ids], the whole list}',
  },
  calendar_follow: {
    does: 'makes a dated collection and their calendar follow each other',
    route: 'POST /v1/me/calendar/syncs',
    input:
      '{type:<collection id>, field:<date field key>, imports?: their events become entries, timeZone}',
    spaceInBody: true,
  },
  calendar_follow_now: {
    does: 'brings a followed collection up to date',
    route: 'POST /v1/me/calendar/syncs/:follow/run',
    input: `{follow:${ID}}`,
  },
  calendar_unfollow: {
    does: 'a collection no longer follows the calendar; nothing is deleted',
    route: 'DELETE /v1/me/calendar/syncs/:follow',
    input: `{follow:${ID}}`,
  },
  sources: {
    does: 'the outside tools whose lists can go with a collection, and whether each is open',
    route: 'GET /v1/me/sources',
  },
  source_places: {
    does: 'the places of one of them: lists, databases, folders, accounts with what each holds',
    route: 'GET /v1/me/sources/:tool/places',
    input: '{tool:<id from sources>}',
  },
  source_look: {
    does: 'what one place holds now, read there and kept nowhere; each line with what it is (sort) and what makes it alike others (like)',
    route: 'GET /v1/me/sources/:tool/look',
    input: '{tool, place:<id from source_places>}',
  },
  source_fit: {
    does: 'which field of one of their collections could take each detail of a place: a proposal to show them, and what would be missing',
    route: 'POST /v1/me/sources/:tool/fit',
    input: `{tool, place, type:${ID}}`,
    spaceInBody: true,
  },
  source_say: {
    does: 'gives a line of a place its name or what it is, for all those alike, past and to come; neither: back as it was',
    route: 'PUT /v1/me/sources/:tool/said',
    input: '{tool, like:<from source_look>, name?, sort?:<id among its sorts>}',
  },
  follow_sames: {
    does: 'what came from a tool and may already be in their collection, both sides: only the person says whether it is the same, on the page of the services',
    route: 'GET /v1/me/follows/sames',
  },
  follows: {
    does: 'the collections that go with a place of an outside tool, when each last succeeded and what is wrong',
    route: 'GET /v1/me/follows',
  },
  follow_clashes: {
    does: 'the details changed on both sides, with both versions: only the person chooses, on the page of the services',
    route: 'GET /v1/me/follows/clashes',
  },
  follow_start: {
    does: 'takes in a place of an outside tool, as a collection of its own',
    route: 'POST /v1/me/follows',
    input:
      '{tool, place, way:"reference" (only the title, the date and the link of each) | "copy" (every detail, once) | "follow" (every detail, kept up to date), sends?:true only when they ask that their changes here be written there, name?:<of the new collection>, type?:<id, only when they named one of their collections to put it in>, fields?:{<detail>:<field key>} (from source_fit, once they agreed), since?:"YYYY-MM-DD" (nothing older), timeZone}',
    yesWith: ['sends', 'type'],
    spaceInBody: true,
  },
  follow_run: {
    does: 'brings one of them up to date now',
    route: 'POST /v1/me/follows/:follow/run',
    input: `{follow:${ID}}`,
  },
  follow_stop: {
    does: 'they stop going together; what was copied stays, or its untouched entries go to the trash',
    route: 'DELETE /v1/me/follows/:follow',
    input: `{follow:${ID}, copies:"keep"|"trash"}`,
    yes: true,
  },
  space_create: { does: 'a new shared space', route: 'POST /v1/spaces', input: '{name}' },
  look_set: {
    does: 'gives a list (type) or a name, as a category, its picture and its colour across the space',
    route: 'PUT /v1/spaces/:space/looks',
    input:
      '{type:<list id> or name, icon:<as shape takes them for an app>, hue?:85|277|155|45|350|245|200|315}',
  },
  look_forget: {
    does: 'lets Trame choose the picture of a list (type) or of a name again',
    route: 'DELETE /v1/spaces/:space/looks',
    input: '{type} or {name}',
  },
  look_find: {
    does: 'looks for pictures for the names that have none; done by itself when the page opens',
    route: 'POST /v1/spaces/:space/looks/find',
  },
  space_rename: { does: 'renames a space', route: 'PATCH /v1/spaces/:space', input: '{name}' },
  space_delete: {
    does: 'deletes a shared space and all it holds, for everyone, for good',
    route: 'DELETE /v1/spaces/:space',
    input: '{confirm: its exact name}',
    yes: true,
    needs: { confirm: null },
  },
  notes_place: {
    does: 'the collection quick notes land in',
    route: 'PUT /v1/spaces/:space/capture',
    input: '{type:<collection id>}',
  },
  invite: {
    does: 'invites someone in a space, by e-mail',
    route: 'POST /v1/spaces/:space/invitations',
    input: '{email, role:"read"|"propose"|"edit"}',
    yes: true,
    needs: { email: null, role: ROLES },
  },
  invitation_link: {
    does: 'a link to hand to someone already invited; the one before stops working',
    route: 'POST /v1/spaces/:space/invitations/:invitation/link',
    input: `{invitation:${ID}}`,
    yes: true,
  },
  invitation_cancel: {
    does: 'cancels an invitation',
    route: 'DELETE /v1/spaces/:space/invitations/:invitation',
    input: `{invitation:${ID}}`,
  },
  invitation_read: {
    does: 'what an invitation the person received opens',
    route: 'POST /v1/invitations/read',
    input: '{token: what follows # or t= in its link}',
  },
  invitation_accept: {
    does: 'joins the space of an invitation they received',
    route: 'POST /v1/invitations/accept',
    input: '{token}',
    yes: true,
    needs: { token: null },
  },
  invitation_decline: {
    does: 'declines an invitation they received',
    route: 'POST /v1/invitations/decline',
    input: '{token}',
    yes: true,
    needs: { token: null },
  },
  member_role: {
    does: 'what a member may do in a space',
    route: 'PUT /v1/spaces/:space/members/:member',
    input: '{member: accountId, role:"read"|"propose"|"edit"|"owner"}',
    yes: true,
    needs: { role: [...ROLES, 'owner'] },
  },
  member_remove: {
    does: 'takes a member out of a space, or the person themselves',
    route: 'DELETE /v1/spaces/:space/members/:member',
    input: '{member: accountId}',
    yes: true,
  },
};
