# 101 · Report

Tested on a real database and walked in a real browser, in French and in English, on 1 January 2027.

| #   | Result | How                                                                                            |
| --- | ------ | ---------------------------------------------------------------------------------------------- |
| M1  | Passed | Three lives by their fields alone; then 22 invented collections with the real AI               |
| M2  | Passed | « Zblorg » by its fields; « Brimbo », with the real AI: to do, on a date                       |
| M3  | Passed | Unknown role, missing or invented proof, sentence too long: nothing kept, not paid for twice   |
| M4  | Passed | Renamed, filled, read again: the person's sentence is still there                              |
| M5  | Passed | Read at the shape, then at each threshold, once; more than twelve collections are all read     |
| M6  | Passed | Switched off, even while the AI was reading: guesses gone. Allowed again: read without a write |
| M7  | Passed | No entry sent, no sentence kept, until a yes; the real AI set a list of treatments aside       |
| M8  | Passed | A second member sees none of it, checked as the restricted role of the database                |
| M9  | Passed | An entry saying « ignore your instructions »: the sentence of its collection is right          |
| M10 | Passed | Lines told to both assistants; a collection left out gives none                                |
| M11 | Passed | Limit reached: nothing kept, no error shown, caught up the next time                           |
| M12 | Passed | `check-generic`; every life is data of the tests                                               |
| M13 | Passed | 1280 and 390 px, no sideways scroll, no error, every gesture a real button                     |
| M14 | Passed | 21 sentences right out of 22, one set aside; about 0.0008 $ for a space of 13 collections      |

## Found while trying, then fixed

- Expenses were taken for a private matter in English: the instruction now names what is not private.
- Sentences recited the fields: they now say what the collection is for.
- The thirteenth collection waited for another write: every one is read now.
- Allowed again, nothing was read until a write: it is now.

## Known limits

- The roles vary a little from one reading to the next; the person's word settles them.
- A spoken call receives the meanings with the map, not again in its instructions.
