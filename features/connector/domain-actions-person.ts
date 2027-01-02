import { ID, type TrameAction } from './domain-action.ts';

/** What is the person’s own: ideas, conversations, the day, works, rules. */
export const PERSON: Record<string, TrameAction> = {
  idea_add: {
    does: 'puts to them an idea you found by reading what they hold and connected: rare, resting on a fact just read; it waits in Trame for their answer',
    route: 'POST /v1/spaces/:space/ideas',
    input:
      '{title, why: what they gain, proof: the figure or fact read, act: what will be done after their yes, in full, source: where it was read}',
    needs: { title: null, why: null, proof: null, act: null },
  },
  idea_answer: {
    does: 'keeps their answer to an idea, once they gave it; after a yes, do now what its act says; one that holds an aim is made by Trame itself: say so, and do nothing more',
    route: 'POST /v1/me/ideas/:idea/answer',
    input: `{idea:${ID}, answer:"yes"|"no" (never again)|"later" (in a week)}`,
    needs: { answer: ['yes', 'no', 'later'] },
  },
  routine_run: {
    does: 'runs a routine now',
    route: 'POST /v1/spaces/:space/routines/:routine/run',
    input: `{routine:${ID}}`,
  },
  conversation_rename: {
    does: 'names a conversation',
    route: 'PATCH /v1/me/talks/:talk',
    input: `{talk:${ID}, title}`,
  },
  conversation_delete: {
    does: 'deletes a conversation for good; what was filed stays',
    route: 'DELETE /v1/me/talks/:talk',
    input: `{talk:${ID}}`,
    yes: true,
  },
  name: { does: 'how Trame calls them', route: 'POST /v1/me/name', input: '{name}' },
  language: {
    does: 'the language of Trame',
    route: 'POST /v1/me/locale',
    input: '{locale:"fr"|"en"}',
    needs: { locale: ['fr', 'en'] },
  },
  faces: {
    does: 'shows or hides the photos of the members beside the name of a shared space',
    route: 'POST /v1/me/faces',
    input: '{on:true|false}',
    needs: { on: null },
  },
  photo_remove: {
    does: 'removes the photo they gave of themselves; they give one themselves, in the account settings',
    route: 'POST /v1/me/photo',
    input: '{photo:null}',
  },
  mascot: {
    does: 'the face of Trame',
    route: 'POST /v1/me/mascot',
    input: '{mascot:"panda"|"weaver"|"ball"|"cat"}',
    needs: { mascot: ['panda', 'weaver', 'ball', 'cat'] },
  },
  call_settings: {
    does: 'how their calls go: voice, patience before answering, thinking, whether speaking over stops it, detail of the camera, whether it speaks by itself about what it sees, which camera a video call opens with',
    route: 'GET /v1/me/calls',
  },
  call_set: {
    does: 'changes how their calls go, from the next call; null goes back to the usual',
    route: 'PUT /v1/me/calls',
    input:
      '{voice?:"Kore"|"Aoede"|"Leda"|"Puck"|"Charon"|"Orus", patience?:"normal"|"quick"|"long", thinking?:"fast"|"deep", cuts?:true|false, detail?:"normal"|"light", watches?:true|false, camera?:"auto"|"back"|"front"}',
  },
  works: {
    does: 'the works in steps of the person: each step, how far it is, what it waits for',
    route: 'GET /v1/me/works',
    input: '{open?:"1", space?:<id>}',
  },
  work_read: {
    does: 'one work in steps',
    route: 'GET /v1/me/works/:work',
    input: '{work:<id>}',
  },
  work_start: {
    does: 'starts a work in steps in a space; each step keeps the rights the person gave',
    route: 'POST /v1/spaces/:space/works',
    input:
      '{name, timeZone, steps:[{name, use:"tool", tool, action, input} | {name, use:"trame", gesture:"find"|"count"|"show"|"remember"|"search_web"|"compute", input (compute: {ask: what a program must do and the files it must make, in words, files?:[ids], data?})} | {name, use:"think", ask, gives?:{part:"text"|"number"|"yes_no"|"list"}, hard?:true (only for comparing or planning under several constraints: a stronger AI, which costs more)}]}; {1.part} reads what step 1 gave, each:"{1.part}" does a step for each of a list as {item}, asks:true waits for their word',
  },
  work_stop: {
    does: 'stops a work in steps: nothing more starts',
    route: 'POST /v1/me/works/:work/decide',
    input: '{work:<id>, answer:"stop"}',
    // Going on after a question is the person's word, given on the screen.
    needs: { answer: ['stop'] },
  },
  my_day: {
    does: 'their day across every space: the calendar, the time left, the first things to do with the reason of each, the rest, and their aims with how far each is and its next step',
    route: 'GET /v1/me/day',
    input: '{today:"YYYY-MM-DD", now:"HH:MM", timeZone}',
  },
  day_done: {
    does: 'ticks one thing to do in its own list: « it is done », once my_day or find gave which one; undone like any change',
    route: 'POST /v1/me/day/:entry',
    input: '{entry:<entry id>, answer:"done", said?:<their words>}',
    needs: { answer: ['done'] },
  },
  day_later: {
    does: 'puts one thing to do off to another day, its hour kept',
    route: 'POST /v1/me/day/:entry',
    input: '{entry:<entry id>, answer:"later", on:"YYYY-MM-DD", said?:<their words>}',
    needs: { answer: ['later'] },
  },
  day_at: {
    does: 'gives one thing to do its hour, as in the free time of my_day; refused when its list holds no hour',
    route: 'POST /v1/me/day/:entry',
    input: '{entry:<entry id>, answer:"at", on:"YYYY-MM-DD", at:"HH:MM", said?:<their words>}',
    needs: { answer: ['at'] },
  },
  routine_try: {
    does: 'tries a routine of kind rule: what it would have caught over the last month; writes and sends nothing',
    route: 'POST /v1/spaces/:space/routines/:routine/try',
    input: '{routine:<id>}',
  },
  button_press: {
    does: 'presses one of their buttons on an entry, when they ask for it: its steps begin, and what leaves waits for their yes as always',
    route: 'POST /v1/spaces/:space/routines/:routine/press',
    input: '{routine:<id given by buttons>, entry:<entry id>}',
  },
  held: {
    does: 'the cases a rule holds for their word: many at once, one the AI is unsure of, or over the limit of the day',
    route: 'GET /v1/me/held',
  },
  held_decide: {
    does: 'their word on what a rule holds: go does them, leave forgets them; some only with events',
    route: 'POST /v1/spaces/:space/routines/:routine/held',
    input: '{routine:<id>, answer:"go"|"leave", events?:[ids given by held]}',
    yes: true,
  },
  need_note: {
    does: 'notes for the team, without their name, something Trame could not do; they are told once it can',
    route: 'POST /v1/me/needs',
    input: '{need:<in English, two to six words: no name, address, link nor figure>}',
    yes: true,
  },
};
