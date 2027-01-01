# 103 · Work in steps

## Why

A request that takes several services is done in one breath, inside an answer. Cut in the middle, it is
lost: nobody knows what was done, and starting again could send the same thing twice. Nothing shows where
it stands, and nothing stops it.

## What

1. **One shape of work**, whoever starts it: the chat, a call, a routine. It has a name, steps, a state.
2. **A step** uses one thing: an action of a connected service, a gesture of Trame, or some thinking by
   Trame's AI. It may use what an earlier step gave, and may be done once for each of a list.
3. **Written down before and after.** After a stop of the server, what only reads starts again; what acts is
   looked up, and when nobody can tell whether it left, the person is asked. Nothing leaves twice.
4. **The person's rights are the same**: what asks first waits for their yes, and the work goes on after it.
5. **Seen and stopped**: each step with its state, in the conversation and at home while something is open.
6. **The end is told** where it was asked, with what was done and what was not.

## Existing modules looked at

| Module            | Licence   | Choice                                                                        |
| ----------------- | --------- | ----------------------------------------------------------------------------- |
| DBOS Transact     | MIT       | No: it asks the database again and again, which would never sleep (REGLES §2) |
| pg-boss           | MIT       | No: same reason                                                               |
| Temporal, Inngest | MIT, SSPL | No: a server more to run, for a few steps per work                            |
| Own, on Postgres  | -         | Yes: two tables, woken by what happens, read once at start                    |

## UX grid

| Question            | The card of a work                                                     |
| ------------------- | ---------------------------------------------------------------------- |
| Who, and why?       | Someone who asked for something long and wants to know where it stands |
| What is seen first? | Its name and its state, then the step being done                       |
| The main gesture    | Nothing to do; « Arrêter » while it runs                               |
| What after?         | The steps fold; what was made can be opened                            |
| If it fails?        | Which step, why in plain words, what was done before; « Réessayer »    |
| When unsure?        | « Je ne sais pas si c'est parti » : « C'est fait » or « Refaire »      |
| Nothing to show?    | Nothing at home                                                        |
| On a phone?         | One column, 44 px                                                      |

## Criteria

| #   | Passes when                                                                                                |
| --- | ---------------------------------------------------------------------------------------------------------- |
| W1  | The same engine runs three works of different fields of life, none named in the code                       |
| W2  | A step uses what an earlier one gave; « for each » does it once for each, ten at most without a yes        |
| W3  | Stopped in the middle of a step that reads: it starts again at that step, the earlier ones are not redone  |
| W4  | Stopped in the middle of a step that sends: looked up; never sent twice; asked when nobody can tell        |
| W5  | A step that asks waits, and the work goes on by itself after the yes; a no stops it there                  |
| W6  | Stopped by the person: no step starts after                                                                |
| W7  | What reads is tried three times at most; what sends once                                                   |
| W8  | « Done » only when every step is; otherwise what was done and what was not is said                         |
| W9  | A work is its author's alone, as the restricted role of the database sees it                               |
| W10 | The database is read at the start, and when something happens: no loop                                     |
| W11 | French and English, 1280 and 390 px, with the keyboard                                                     |
| W12 | With the real AI: a request in several steps becomes a work, runs, and its end is told in the conversation |

## Not here

What a work costs and its limit come with the credit (notion 6). A computer and a browser far away come
with the accounts (notion 5). Conditions and events come with the routines, next.
