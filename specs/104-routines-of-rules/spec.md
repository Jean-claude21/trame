# 104 · Routines made of rules

## Why

A routine wakes at an hour and does one thing. It cannot start when something happens, look at a condition,
chain several gestures, or act within the trust the person gives.

## What

1. **One form**: When, If, Do, With what say, Within what limits, Tell. The routines there are keep working
   and read in the same form.
2. **When**: an hour, an entry added or changed, a mail received, the end of another routine.
3. **If**: exact conditions, by the filters of the tables (a date may be counted from today), then one
   condition in words, judged by Trame's AI: yes, no, unsure. The AI is asked only of what the exact ones let
   through, and unsure always asks the person.
4. **Do**: steps of spec 103. `{0.field}` is what the routine was woken by.
5. **With what say**: proposes, asks before anything leaves (at the start), or does it alone.
6. **Within limits**: times a day. More than ten at once waits for a yes.
7. **Tried first**: a new routine does nothing. Its trial, over the last thirty days, says what it would
   have caught, and writes and sends nothing. Only then can it be turned on.
8. **Trust is earned**: after ten agreements in a row Trame offers to do it alone; a failure or a no goes
   back down.

## Existing modules looked at

| Module               | Licence       | Choice                                                             |
| -------------------- | ------------- | ------------------------------------------------------------------ |
| n8n, Activepieces EE | fair code, EE | No: licences that forbid offering them inside a product            |
| json-rules-engine    | ISC           | No: the filters of the tables already say the same, in their words |
| Croner               | MIT           | Not needed: the hours of today are enough                          |
| Own                  | -             | Yes: the same table and clock, and the works of spec 103           |

## UX grid

| Question            | Settings › Routines                                                   |
| ------------------- | --------------------------------------------------------------------- |
| Who, and why?       | Someone who wants Trame to do something by itself, without fearing it |
| What is seen first? | One sentence: when, and what it does                                  |
| The main gesture    | A new one: « Essayer sans rien envoyer », then « Activer »            |
| What does it show?  | When, If (exact, or judged), Do step by step, and how far it may go   |
| To change it        | How far it may go: here. The rest: in words, to Trame                 |
| When it holds       | « 12 fiches d’un coup » : do them, or leave them                      |
| On a phone          | One column, 44 px                                                     |

## Criteria

| #   | Passes when                                                                                         |
| --- | --------------------------------------------------------------------------------------------------- |
| R1  | Three routines of different fields of life, one engine, none named in the code                      |
| R2  | An entry added, changed into the condition, a mail, the end of a routine each wake it; the hour too |
| R3  | « Nothing for 7 days » holds by the date, at the hour, once for each entry                          |
| R4  | The AI judges only what the exact conditions let through, at most once for the same content         |
| R5  | New: it does nothing; turned on before its trial: refused; the trial writes and sends nothing       |
| R6  | Asks: what leaves is shown before, whatever the rights of the service; alone: it goes               |
| R7  | The same thing is never done twice, even after a stop of the server                                 |
| R8  | It never wakes itself; three routines in a chain at most                                            |
| R9  | More than ten at once waits; the limit of the day holds what is over                                |
| R10 | Ten agreements in a row: « alone » is offered; a failure or a no goes down                          |
| R11 | Every routine there was keeps working                                                               |
| R12 | No loop on the database: a write, an hour, the end of a routine                                     |
| R13 | French and English, 1280 and 390 px                                                                 |
| R14 | With the real AI: one sentence makes the routine, its trial, then a real run                        |
