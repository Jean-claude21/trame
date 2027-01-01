import { z } from 'zod';

/** What a first sentence holds, as the AI hands it over; only the title is sure. */
export const Aim = z.object({
  title: z.string().trim().min(1).max(120),
  on: z.iso.date().nullish().catch(null),
  target: z.number().positive().max(1e12).nullish().catch(null),
  now: z.number().min(0).max(1e12).nullish().catch(null),
  down: z.boolean().nullish().catch(null),
  unit: z.string().trim().max(12).nullish().catch(null),
  step: z.string().trim().min(1).max(200).nullish().catch(null),
});
export type Aim = z.infer<typeof Aim>;
export const TELL_AIM = {
  name: 'tell_aim',
  description: 'Hands over what the person wants to achieve. Call it once.',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['title', 'step'],
    properties: {
      title: {
        type: 'string',
        description: 'The aim in a few words, as they said it, with its figure when there is one.',
      },
      on: { type: 'string', description: 'The day it must be reached, YYYY-MM-DD, only if said.' },
      target: { type: 'number', description: 'The figure to reach, only if said.' },
      now: { type: 'number', description: 'Where they are today, only if said.' },
      down: { type: 'boolean', description: 'True when the figure must go down.' },
      unit: { type: 'string', description: 'The unit of that figure, short.' },
      step: {
        type: 'string',
        description:
          'The very first thing to do, small enough for today, beginning with a verb, without naming a day.',
      },
    },
  },
};
