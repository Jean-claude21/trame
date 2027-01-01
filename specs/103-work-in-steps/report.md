# 103 · Report

Tested on a real database and with the real AI, on 1 January 2027.

| #   | Result | How                                                                                                             |
| --- | ------ | --------------------------------------------------------------------------------------------------------------- |
| W1  | Passed | The same three steps for a family, clients and a student, by test; an outing and meals with the real AI         |
| W2  | Passed | Values keep their kind; eleven at once waits for a yes; a part nobody gives is refused before the start         |
| W3  | Passed | The server really killed during step 2: only step 2 done again, three notes kept and not six                    |
| W4  | Passed | Three cases by test: gone and answered, never gone, nobody can tell (asked, nothing sent meanwhile)             |
| W5  | Passed | After the yes the work goes on by itself; a no ends it there                                                    |
| W6  | Passed | Stopped during a step: the next one never starts                                                                |
| W7  | Passed | A read fails three times then stops; a send is tried once                                                       |
| W8  | Passed | One sent of two: « partly done »; trying again sends only the missing one, then sums up again                   |
| W9  | Passed | Another person finds nothing; the same cause starts one work                                                    |
| W10 | Passed | Read at the start, then on what happens; who watches waits for a move, in memory                                |
| W11 | Passed | 1280 and 390 px, French and English, no sideways scroll, no error, real buttons of 44 px on a phone             |
| W12 | Passed | « Find three free outings, note each, tell me which one »: four steps, three notes, the advice told in the talk |

## Found while trying, then fixed

- The AI said it could not search the internet: words about the subject hid the gesture. What Trame does by
  itself is now always said before a no (spec 102).
- A step gave a list whose parts had other names than the next one read: what the next steps read is now told
  to the one that gives.
- « Partly done » said that nothing had followed, which was wrong: it now says that only what is missing is done
  again.

## Known limits

- What a work costs is counted with the day of the person; its own limit comes with the credit.
- A request of two or three quick gestures is still done at once by the AI, without a work: this is meant.
