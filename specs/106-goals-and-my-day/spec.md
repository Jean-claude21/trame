# 106 · Goals and my day

A person opens Trame and sees at once what matters today, why, and who does it; and where each thing they want to reach
stands. Nothing is entered twice: this is a way of looking at their lists, never one more list.

## What

- **Two tabs on the home page**: Today, Goals. Both across every space of the person.
- **Today**: three priorities at most, each with its reason and who does it (you, Trame, together); the calendar and
  the time left; the rest folded.
- **Goals**: what is aimed at, how far it is, its date, the next step. The figure is counted, never invented.
- **The code chooses**, from dates, lateness, goals and free time. The AI only says who can do a thing.
- **Every gesture writes in the real entry**: done, tomorrow, another day. Each can be undone.
- Found by roles (spec 101) and the shape of fields. No use case in the code.

## Existing modules looked at

| Module                      | Licence   | Kept? | Why                                                                               |
| --------------------------- | --------- | ----- | --------------------------------------------------------------------------------- |
| Super Productivity, Vikunja | MIT, AGPL | No    | Whole applications with their own list of tasks: exactly the second list to avoid |
| `rrule`                     | BSD       | No    | Repetition already belongs to routines                                            |
| `chrono-node`               | MIT       | No    | Words into dates are read by the AI, which also reads the rest of the sentence    |

## On the screen

| Question              | Answer                                                                      |
| --------------------- | --------------------------------------------------------------------------- |
| What first?           | Three lines at most, the first on top, each with its reason                 |
| Why this one?         | Late, due, its goal, postponed: in words, never a score                     |
| Can Trame do it?      | « Trame can do it », « Trame prepares, you decide »: one button begins      |
| It is done            | One press, and « undo » at once                                             |
| Not today             | One press for tomorrow, one more for another day                            |
| Postponed three times | Cut it, move it or drop it; no reproach                                     |
| How far is my goal?   | A bar when there is a figure or things done; otherwise said, with one offer |
| Nothing yet           | One question: « What do you want to achieve at the moment? »                |
| On a phone            | One column, 44 px, the tabs in reach                                        |

## Criteria

| #   | Passes when                                                                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------- |
| G1  | No list of its own: done and another day write in the real entry, through the one pipe, and can be undone        |
| G2  | Things to do and goals are found by roles and fields, in three fields of life, with no use case in the code      |
| G3  | Three priorities at most, chosen by the code; each says its reason; the same facts give the same order           |
| G4  | Every space of the person, never one they do not belong to, nor what is another person's to do                   |
| G5  | Progress comes from a figure or from things done; without either, none is shown and Trame says so                |
| G6  | A figure that must go down is never said reached when it is above its target                                     |
| G7  | Who does it: Trame is named only for what something it has can do; without AI, it is « you »                     |
| G8  | Postponed three times is counted from history, whoever postponed it, and offers three ways out                   |
| G9  | The empty start: one sentence makes the goal, the list and the first step, in one Change, undone whole           |
| G10 | « Here is my day » in the conversation makes the things to do together; an ordinary note or a mail only proposes |
| G11 | Something already there is not made twice                                                                        |
| G12 | « It is done », said or written, ticks the real entry                                                            |
| G13 | Three gestures at most for any change of the day                                                                 |
| G14 | The morning message and the home page call the same things late, due and done                                    |
| G15 | Nothing polls; no AI is called to show the page                                                                  |
| G16 | French and English, 1280 and 390 px, no sideways scroll                                                          |
