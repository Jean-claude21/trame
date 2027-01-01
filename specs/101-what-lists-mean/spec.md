# 101 · What lists mean

## Why

Trame holds a person's lists under their own names. An assistant that reads them sees names and
fields, and guesses their meaning again at each question. Nothing keeps what was understood, and the
person cannot correct it. Every later part (a day, a goal, a proposal, a rule) needs that meaning.

## What

1. **A meaning per collection and per person**: one sentence, its roles, what it rests on, and its
   state (`guessed`, `confirmed`, `corrected`). The collection itself is never changed.
2. **Six generic roles**, several at once: `aimed` (something to reach), `done` (something to do),
   `dated` (arrives on a date), `measured` (a figure followed), `kept` (a reference kept), `person`
   (is about someone). They are kinds of role, never kinds of use.
3. **Learned in two steps**: the code reads the fields (a deadline, a closing stage, an amount); then
   Trame's AI reads the name and the fields alone, never an entry; only then, and only when nothing
   private was seen there, five entries at most. Its answer is refused when a role is unknown or when a
   proof names a field that does not exist.
4. **When**: two minutes after a write, for the person who wrote, and only if the shape changed or the
   collection reached 5, 10, 20 or 40 entries. Nothing polls. Twelve collections at most in one reading.
5. **The person's word wins**: what they confirmed or corrected is never rewritten by the AI.
6. **Rights**: Trame reads by itself unless told otherwise; one switch stops it, and one per collection
   leaves it out. What is left out is forgotten at once. Asked directly, the assistant still answers.
7. **Private matters** (health, beliefs, opinions, intimate life): the collection is set aside with no
   sentence kept and no entry read, until the person says yes once.
8. **Used** by Trame's assistant and by the person's own assistants, through the connector.
9. **Seen** in the settings: every sentence, with its roles, confirmed or corrected in one gesture.

## Existing modules looked at

| Module         | Licence    | Choice                                                                         |
| -------------- | ---------- | ------------------------------------------------------------------------------ |
| Mem0, Graphiti | Apache 2.0 | No: a second memory beside Postgres, that the person could not see nor correct |
| zod            | MIT        | Yes, already there: holds the AI's answer against the real fields              |

## UX grid (the settings section)

| Question                         | Answer                                                             |
| -------------------------------- | ------------------------------------------------------------------ |
| Who comes here, and why?         | Someone who wonders what Trame understood, or wants it to stop     |
| What do they see first?          | The switch, in one sentence, then the sentences that wait for them |
| What is the main gesture?        | « C'est ça » ; the second is to write their own sentence           |
| What if nothing was learned yet? | It says that it comes after a few entries, and shows no false data |
| On a phone?                      | One column, 44 px controls, the same order                         |
| What can go wrong?               | A wrong sentence: corrected in place, and it never comes back      |

## Criteria

| #   | Passes when                                                                                          |
| --- | ---------------------------------------------------------------------------------------------------- |
| M1  | Three different lives (studies, a trade, a family) get right roles without any setting.              |
| M2  | A collection with an invented name is understood by its fields.                                      |
| M3  | A role unknown or a proof that names no real field is refused; nothing is kept.                      |
| M4  | A confirmed or corrected meaning survives a rename, new fields and a new reading by the AI.          |
| M5  | The same shape is not read twice; 5, 10, 20 and 40 entries read it again, once each.                 |
| M6  | Switch off: nothing is read, and what was guessed is gone. A collection left out: the same for it.   |
| M7  | A private matter keeps no sentence and is asked once; yes reads it, no leaves it out for good.       |
| M8  | In a shared space each person has their own meaning; nobody sees another's, checked in the database. |
| M9  | Text in an entry that gives orders changes nothing but the sentence.                                 |
| M10 | Trame's assistant and the connector receive the meaning; neither receives one left out.              |
| M11 | The day's limit of AI stops the reading without an error shown; the next write catches up.           |
| M12 | No use, trade or list name in the code; the lives of the tests are data.                             |
| M13 | The section works in French and in English, at 1280 and 390 px, with the keyboard.                   |
| M14 | With the real AI: 8 sentences out of 10 are right, and the cost per collection is measured.          |

## Not here

Links between collections, what is missing, changes over time, the day and the goals: next specs.
