import { GESTURES } from '@trame/works';
import type { ToolDef } from './domain.ts';

/** The gesture that gives a work to do in steps (spec 103). */
export const WORK: ToolDef = {
  name: 'work',
  description: `Starts a work in steps: for a request that takes three steps or more one after the other, that does the same thing for each of a list, or that takes long. It goes on by itself even if they leave, they see each step and can stop it. Each step: {name: what it does, in their language, use:"tool", tool, action, input} (an action found with tools, its input as it says) | {name, use:"trame", gesture:${GESTURES.map((g) => `"${g}"`).join('|')}, input} (the input of that very gesture; compute takes here {ask: what the program must do and the files it must make, in full words, files?: [ids], data?: "{1}"}, never code: it is written when the step comes) | {name, use:"think", ask, gives?} (Trame's AI reads what the steps before gave and answers; gives names the answers wanted: {part:"text"|"number"|"yes_no"|"list"}). In input and ask, {1} is what step 1 gave, {1.part} a part of it; what a gesture or a service gives in plain words has no parts: a think step with gives takes them out first. each:"{2.part}", a list, does the step once for each, {item} or {item.part} being the one in hand. asks:true waits for their word first. End with a think step without gives: its answer is what they read at the end. Anything a single answer does, do it yourself instead. After it has started: say in one sentence what it will do, and stop.`,
  schema: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'What the work is for, in their language, short.' },
      steps: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            use: { type: 'string', enum: ['tool', 'trame', 'think'] },
            tool: { type: 'string' },
            action: { type: 'string' },
            gesture: { type: 'string', enum: [...GESTURES] },
            input: { type: 'object', description: 'What the action or the gesture takes.' },
            ask: { type: 'string' },
            gives: { type: 'object', description: 'Parts wanted from a think step.' },
            each: { type: 'string' },
            asks: { type: 'boolean' },
          },
          required: ['name', 'use'],
        },
      },
    },
    required: ['name', 'steps'],
  },
};
