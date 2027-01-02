# 133 · Report

| #   | Result                                                                                                                                                                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | Passed: 50 long files before, 12 now, all tests                                                                                                                                           |
| S2  | Passed: names, words, schemas and reserved list identical                                                                                                                                 |
| S3  | Passed: same bytes, same file names                                                                                                                                                       |
| S4  | Passed: 77 of 78 HTML records identical. The last one, settings opened at « Applications », shows the field at the foot folded or not by one pixel of scrolling; the same code gives both |
| S5  | Passed: 757 kB, 761 kB after spec 132                                                                                                                                                     |
| S6  | Passed, after a fix: see below                                                                                                                                                            |
| S7  | Passed                                                                                                                                                                                    |
| S8  | After the deployment                                                                                                                                                                      |
| S9  | Passed: three circles found and broken                                                                                                                                                    |

**What the tests caught.** The first full run failed on 8 files of 142: the assistant's files imported each other in a circle, and a constant was read before it existed. Types and lint had seen nothing. `readAlone` now has its own file, two other circles are gone, and `check:tidy` refuses any new one.

The first page comparison had spoken to an older local server still holding the port; it was done again on the new one. In both, the number of changes of the last 24 hours is left out: it follows the hour.

`routines` and `rules` stay two modules: the first keeps and wakes, the second runs the rules, and only the second knows the first.
