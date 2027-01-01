# 102 · Report

Tested on a real database and with the real AI, in French and in English, on 1 January 2027.

| #   | Result  | How                                                                                                       |
| --- | ------- | --------------------------------------------------------------------------------------------------------- |
| A1  | Passed  | Every card of the three sources checked by its schema, no identifier twice                                |
| A2  | Passed  | A table to book, a forecast, a total by month: the right card first; a need nobody meets gives none       |
| A3  | Passed  | Ready before « connect »; a refused action says « never do it »                                           |
| A4  | Passed  | Added by one person: in their inventory at once, absent from the other's                                  |
| A5  | Partial | Card shown by the real AI for Notion; the way on after connecting proved by test, not with a real account |
| A6  | Passed  | « 3D print a key ring, and what day is it »: the day is given, the rest is said to be impossible          |
| A7  | Passed  | One question, one yes, held by the code; a no keeps nothing; addresses, links and long numbers refused    |
| A8  | Passed  | « 1 person », never who; met, one e-mail each, and none the second time                                   |
| A9  | Passed  | Only what reads may be asked again; sending already goes out once (spec 048)                              |
| A10 | Passed  | Both doors use the same function; a key is refused before it                                              |
| A11 | Passed  | 1280 and 390 px, no sideways scroll, no error, every gesture a real button                                |
| A12 | Passed  | Ready: answered; to connect: its card; impossible: said, and offered to be noted                          |

## Found while trying, then fixed

- « Notion is not connected » was said without its card: a service named now always comes first.
- Looking without a need gave a list and no next step: the list now says what can be connected.
- After the yes, the need went into the person's own notes, then a second yes was asked: the request is now
  prepared first, and one yes confirms it.
- « 3D » was refused as a figure: only numbers of three digits and more are.

## Known limits

- The search compares English words with what services say of themselves: one described in another language is
  found by its name.
- No gesture has two providers yet, so nothing chooses between two of them.
