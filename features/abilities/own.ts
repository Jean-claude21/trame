import type { Ability } from './domain.ts';

/**
 * What Trame does by itself, in the words a need is asked with. Data: each line names the gesture that
 * does it, and no use of it.
 */
const OWN: {
  gesture: string;
  name: string;
  description: string;
  effect: 'reads' | 'writes' | 'acts';
}[] = [
  {
    gesture: 'find',
    name: 'Find and read entries',
    description: 'Search everything kept in Trame: entries, notes, files, their history.',
    effect: 'reads',
  },
  {
    gesture: 'count',
    name: 'Count and add up',
    description: 'Totals, averages and counts by period or group over entries.',
    effect: 'reads',
  },
  {
    gesture: 'remember',
    name: 'Write entries',
    description: 'Create, update, tick, move or remove entries and notes, one or many at once.',
    effect: 'writes',
  },
  {
    gesture: 'shape',
    name: 'Build an app or a collection',
    description: 'Create or change collections, fields, links, tables, boards, calendars, charts.',
    effect: 'writes',
  },
  {
    gesture: 'schedule',
    name: 'Remind at a date',
    description:
      'A reminder or alarm by e-mail, on the phone or in the messenger, once or repeated.',
    effect: 'writes',
  },
  {
    gesture: 'schedule',
    name: 'Repeat work at set hours',
    description:
      'A routine each day, week or month: ask Trame, bring rows from a service, write an entry, do an action.',
    effect: 'writes',
  },
  {
    gesture: 'upload',
    name: 'Keep a file',
    description: 'File a document, photo, scan or paper in the Drive of the person and read it.',
    effect: 'writes',
  },
  {
    gesture: 'draw',
    name: 'Draw and make documents',
    description: 'A chart, a table, a diagram, a PDF, Word or Excel document to take away.',
    effect: 'reads',
  },
  {
    gesture: 'search_web',
    name: 'Look something up on the internet',
    description: 'Search the web for public facts, news, prices, opening hours, with sources.',
    effect: 'reads',
  },
  {
    gesture: 'manage mails',
    name: 'Read and answer mail',
    description:
      'The mailboxes connected in Trame: what waits, messages, answers, attachments, search.',
    effect: 'acts',
  },
  {
    gesture: 'manage',
    name: 'Calendar and meetings',
    description: 'Events of the calendar: see, add, move, cancel, invite guests, video call link.',
    effect: 'acts',
  },
  {
    gesture: 'manage',
    name: 'Share and invite people',
    description: 'Invite someone to a space, share one app or collection, set their role.',
    effect: 'acts',
  },
  {
    gesture: 'skill',
    name: 'Follow a way of doing',
    description: 'Skills of the person: how they want one thing written, sorted or prepared.',
    effect: 'reads',
  },
];

/** What Trame does by itself. */
export const ownAbilities = (): Ability[] =>
  OWN.map(({ gesture, name, description, effect }) => ({
    id: `trame:${gesture} ${name}`,
    name,
    description,
    input: {},
    effect,
    again: effect === 'reads',
    consent: effect === 'acts' ? 'ask' : 'yes',
    price: null,
    trust: 'verified',
    way: 'ready',
    by: { kind: 'trame', name: 'Trame', use: gesture, own: true },
  }));
