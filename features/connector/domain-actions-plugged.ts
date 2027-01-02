import { ID, type TrameAction } from './domain-action.ts';

/** Models, and what is plugged in. */
export const PLUGGED: Record<string, TrameAction> = {
  model_give: {
    does: 'gives a topic as a model: a link that anyone who has it can open and add, with its structure alone, no entry, account nor key',
    route: 'POST /v1/spaces/:space/apps/:app/model',
    input: '{app:<app id>}',
    yes: true,
  },
  model_stop: {
    does: 'stops the link of a model; what others already added stays theirs',
    route: 'DELETE /v1/models/:model',
    input: '{model:<id>}',
    yes: true,
  },
  model_add: {
    does: 'adds a model they were given to a space, its buttons and routines turned off; undone like any change',
    route: 'POST /v1/spaces/:space/models/:model',
    input: '{model:<id, the end of its link>, timeZone}',
    yes: true,
  },
  ready_add: {
    does: 'adds a ready app to a space, with its collections, views, skill and reminders; undone like any change',
    route: 'POST /v1/spaces/:space/ready/:app',
    input:
      '{app:<id given by ready_apps>, timeZone, answers?:{<key of an amount ask>:{value, currency}, <key of an options ask>:[those kept], <key of a names ask>:[names, or none]} (ask them first; left out, what is proposed)}',
  },
  space_copy: {
    does: 'copies a space into their Drive now, one stretch at a time: again while something is left',
    route: 'POST /v1/spaces/:space/copy',
  },
  messenger_link: {
    does: 'gives the link that ties their messenger to Trame, for them to open',
    route: 'POST /v1/messenger/code',
  },
  messenger_space: {
    does: 'the space their messages land in',
    route: 'POST /v1/messenger',
    spaceInBody: true,
  },
  messenger_unlink: { does: 'unlinks their messenger', route: 'DELETE /v1/messenger', yes: true },
  device_try: {
    does: 'sends a trial reminder to a device',
    route: 'POST /v1/devices/:device/try',
    input: `{device:${ID}}`,
  },
  device_remove: {
    does: 'a device no longer receives reminders',
    route: 'DELETE /v1/devices/:device',
    input: `{device:${ID}}`,
    yes: true,
  },
  calendar_connect: {
    does: 'gives the address where they connect their calendar',
    route: 'POST /v1/me/calendar/connect',
  },
  calendar_disconnect: {
    does: 'disconnects their calendar',
    route: 'DELETE /v1/me/calendar',
    yes: true,
  },
  drive_connect: {
    does: 'gives the address where they connect their Drive',
    route: 'POST /v1/me/drive/connect',
  },
  drive_disconnect: { does: 'disconnects their Drive', route: 'DELETE /v1/me/drive', yes: true },
  service_add: {
    does: 'adds an outside tool; they then sign in with service_connect',
    route: 'POST /v1/me/tools',
    input: '{name, address, auth:"oauth"|"none", preset?: id of one offered by services}',
    yes: true,
    never: { key: 'key', page: 'services' },
    needs: { name: null, address: null, auth: ['oauth', 'none'] },
  },
  services_connect: {
    does: 'gives the one address where they sign in to several offered services of the same account at once (those with the same account in services)',
    route: 'POST /v1/me/tools/together',
    input: '{presets:[their preset ids]}',
  },
  service_connect: {
    does: 'gives the address where they sign in to an outside tool; url is null when it is already open',
    route: 'POST /v1/me/tools/:service/connect',
    input: `{service:${ID}}`,
  },
  service_refresh: {
    does: 'asks an outside tool again what it can do',
    route: 'POST /v1/me/tools/:service/refresh',
    input: `{service:${ID}}`,
  },
  service_remove: {
    does: 'removes an outside tool',
    route: 'DELETE /v1/me/tools/:service',
    input: `{service:${ID}}`,
    yes: true,
  },
  assistant_disconnect: {
    does: 'disconnects one of their AIs',
    route: 'POST /v1/assistants/:assistant/revoke',
    input: `{assistant:${ID}}`,
    yes: true,
  },
  program_disconnect: {
    does: 'removes a program’s key',
    route: 'POST /v1/spaces/:space/keys/:program/revoke',
    input: `{program:${ID}}`,
    yes: true,
  },
  pay: {
    does: 'gives the address where they pay for a plan; nothing is paid until they do',
    route: 'POST /v1/me/plan/checkout',
    input:
      '{offer: id from plan, firstName, lastName, phone, country:"FR"…}: the store asks for them, so ask them',
    spaceInBody: true,
  },
};
