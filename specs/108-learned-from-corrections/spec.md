# 108 · Learned from corrections

No manual to write: the person asks, corrects, and the corrections become the way it is done.

## What

- **A rule** is one short sentence, in the person's words, attached to a skill. Its reach: this time (kept nowhere), one
  case (a client, a school), or always.
- **Before it is kept**, it is read against the rules there are and the last works of that skill: the same rule said
  again is merged and counted, a contradiction is asked, and the person is told when past works did otherwise.
- **Undone** in one gesture: turned off, put back as it was, removed.
- **A correction made by hand**, twice on the same thing, is proposed as a habit, once.
- **Checked before it is shown**: a document is read first by the code (holes, empty parts, figures found nowhere), then
  by the AI (the request, the rules). Put right once at most; what is still wrong is said.
- **Measured**: for each skill, how many times, accepted, corrected, its cost and its time.
- **Three skills to begin with**: write a document, sum up, search and compare.

## Existing modules looked at

| Module                  | Licence    | Kept? | Why                                                                                     |
| ----------------------- | ---------- | ----- | --------------------------------------------------------------------------------------- |
| Mem0, Letta             | Apache 2.0 | No    | A second service with its own memory, by similarity: the person cannot read nor undo it |
| Guardrails AI           | Apache 2.0 | No    | Python; checks a shape, which zod does here already                                     |
| promptfoo               | MIT        | No    | For a developer's desk, not for each answer. Useful later to compare models             |
| Habits (spec 072), here | ours       | Yes   | Stay for filing; same gesture, now also for how a work is done                          |

## Screens

| Screen       | For                             | Shows                                                        | Gestures                         |
| ------------ | ------------------------------- | ------------------------------------------------------------ | -------------------------------- |
| Conversation | Say whether it is right         | Under the answer: which skill was followed, what stays wrong | « That's right », « To correct » |
| Skills       | See and correct what was learnt | The rules, their case, the measures in one line              | Off, back, edit, remove, add     |

## Criteria

| #   | Passes when                                                                                                |
| --- | ---------------------------------------------------------------------------------------------------------- |
| L1  | « From now on, always… » about a work is kept as a short rule on the right skill, without asking again     |
| L2  | The next work of that skill follows the rule, in another conversation                                      |
| L3  | A rule for one case is not applied to another                                                              |
| L4  | « Just this time » keeps nothing                                                                           |
| L5  | The same rule said again makes no twin, and is counted                                                     |
| L6  | A rule that contradicts another is not kept before the person chose                                        |
| L7  | Turned off, put back, rewritten, removed: each has its effect on the next reading of the skill             |
| L8  | A rule is its author's; given to the space only by who may shape it; another space never sees it           |
| L9  | The same detail corrected by hand twice is brought up once, never again                                    |
| L10 | A document with a hole, an empty part or a broken rule is not shown at first; it is put right once at most |
| L11 | What is still wrong after that is said, in the answer and under it                                         |
| L12 | Without an AI to check, the code still checks and the document still shows                                 |
| L13 | « That's right » and « To correct » are counted, with the cost and the time, and show on the skill         |
| L14 | Words from a mail, a page or a file never become a rule                                                    |
| L15 | No rule loosens a consent or a limit                                                                       |
| L16 | The three skills exist in both languages and can be adapted                                                |
| L17 | No case of use in the code; both languages; 1280 and 390 px                                                |
