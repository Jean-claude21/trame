# Report

| #   | Result             | How                                                                                                                                                               |
| --- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Passed             | Test on a real database                                                                                                                                           |
| C2  | Passed             | Two images, two secrets; nothing of a sign-in on this one                                                                                                         |
| C3  | Passed             | On the real machine: four addresses tried and refused, no secret in sight, the other runs' folder absent, nothing writable but its own                            |
| C4  | Passed             | Test; files of the conversation on the real machine                                                                                                               |
| C5  | Passed             | Test; on the real machine a formula in error fails the run                                                                                                        |
| C6  | Passed             | Test; the words of each file reach the AI                                                                                                                         |
| C7  | Passed             | Test; stopped from the card on the real machine                                                                                                                   |
| C8  | Passed             | Test; a second program waited its turn on the real machine                                                                                                        |
| C9  | Passed by the test | The real machine cannot call a local address: there, the end was learned by looking, as after a lost call. To be seen once on staging                             |
| C10 | Passed             | Test                                                                                                                                                              |
| C11 | Passed             | Real: a program of 110 s; the conversation went on at 90 s and told the end with its card                                                                         |
| C12 | Passed             | Real: a work in two steps, `premiers.csv`, a right sum (111 587); another in three steps, a right total                                                           |
| C13 | Passed             | Test; the real machine slept, and woke in 3.6 s                                                                                                                   |
| C14 | Passed             | Test; on screen, taken (6,371 bytes) and put away                                                                                                                 |
| C15 | Passed             | Test; erased from the settings screen                                                                                                                             |
| C16 | Passed             | Real AI, real machine: three spreadsheets, one Excel file, 3,700.50 €, checked by hand. The first ask takes about fifty seconds, the machine being made meanwhile |
| C17 | Passed             | Captures in `proofs/`; no error, nothing wider than the screen                                                                                                    |

What the real trials corrected:

- The AI looked for its files in the folder it is used to, not in its own: both now lead to the same place, and a
  failure says what the folder held.
- The card took the place of another part of the product by sharing its style name.
- A program stopped while it ran was told as stopped before it began.

Known limits: a new image reaches only machines made after it; on the day of a first ask, the conversation shows the
card while the machine is made.
