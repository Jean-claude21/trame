# 132 · Report

Compared on a local copy, built as in production: 39 pages of a full space (home, 7 apps, 4 lists, 5 entry sheets, calendar, files, history, mail, map, skills, conversation, structures, companion, every settings tab), at 1440 and 390, with the clock held still. Two walks of the old code gave the same 78 HTML records, so any difference would have come from the move.

| #   | Result                                                                                                                                                            |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | Passed: 27 needs, and `shared/`                                                                                                                                   |
| T2  | Passed: 78 of 78 HTML records identical, style sheets identical. A few pictures differ by what moves (the mascot, a text appearing), as between two old walks     |
| T3  | Passed: no error                                                                                                                                                  |
| T4  | Passed: the first script goes from 1,289 kB to 761 kB. The whole stays the same (5.73 and 5.75 MB). Declaring that only styles have side effects made it possible |
| T5  | Passed: 3 tests. The check found one link the move had left: `shared/` using `frame`                                                                              |
| T6  | Passed                                                                                                                                                            |
| T7  | After the deployment                                                                                                                                              |

The mail sheets, the admin page and the source page were not in the walk: types and lint cover them, and they are opened on staging.

Seen on the way, and older than this work: the map sometimes opens 10 px shorter, a scroll bar appearing while it measures itself.
