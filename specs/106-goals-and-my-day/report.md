# 106 · Report

Tested on a real database and with the real AI, on 1 January 2027.

| #   | Result | How                                                                                                   |
| --- | ------ | ----------------------------------------------------------------------------------------------------- |
| G1  | Passed | By test, and on the screen with its undo                                                              |
| G2  | Passed | By test on three fields of life; `check-generic` holds                                                |
| G3  | Passed | By test: three at most, same facts, same order                                                        |
| G4  | Passed | By test: another person's space and another person's things stay out                                  |
| G5  | Passed | By test, and on the screen: 4 km of 10, and « no figure » said where there is none                    |
| G6  | Passed | By test                                                                                               |
| G7  | Passed | By test, and with the real AI: a message is prepared, a run and the bread stay the person's           |
| G8  | Passed | By test for the count; the three ways out were not photographed                                       |
| G9  | Passed | By test and on the screen: « Run 10 km in April, I already run 4 » gives the figure, the date, a step |
| G10 | Partly | With a list for it, all at once. Without one, the list itself is proposed first: one yes              |
| G11 | Passed | With the real AI: « buy bread » said twice is kept once                                               |
| G12 | Passed | With the real AI: « I called the bank » ticks the entry                                               |
| G13 | Passed | One gesture for done and tomorrow, two for another day                                                |
| G14 | Passed | One function for both, and the suites of the morning message                                          |
| G15 | Passed | By test; who can do it is asked after the page is shown, then kept                                    |
| G16 | Passed | Both languages, 1280 and 390 px, no sideways scroll, no error                                         |

## Found while trying, then fixed

- Job applications and places to visit were taken for goals. A goal is now followed by a figure, a date or things done.
- A figure said aloud was lost when the person's own list had nowhere to hold it: the list learns to, in the same Change.
- The bread went to the list of the wedding. A list made for one subject only takes what belongs to it.
- An ordinary note was kept without saying it left something to do.
- The hour was announced and not written. The list made for the day now holds it.
- « Trame can do it » once meant writing the thing in the list. Doing is having it done in life.

## Known limits

- What is a goal is guessed from the meaning of each list; the person can correct it in Settings.
- « toward » is set by the assistant; no screen edits it by hand yet.
