# 115 · Time to stop a send

A routine allowed to act alone sends while nobody looks. One wrong word, and it is gone. What it does outside now waits
ten minutes first: shown as it will leave, stopped or sent at once by one button.

## What

- **Only what acts outside, in a routine that acts alone.** What only reads, what Trame writes at home (undone like any
  change), what the person pressed a button for, and what a service asks about anyway do not wait.
- **The person is told** by the ways of the routine, and the home page shows what will leave, and the time.
- **Stopped, nothing leaves**, and the routine asks again from then on, as after any mistake.
- **Without a word, it leaves by itself**, once.
- **Kept in the base with its time**: a stop of the server loses nothing. A timer in memory wakes it; nothing polls.

No new library: a timer and one column.

## Criteria

| #   | Passes when                                                                              |
| --- | ---------------------------------------------------------------------------------------- |
| D1  | What will leave is shown, with its time; nothing has left                                |
| D2  | Without a word, it leaves by itself, once                                                |
| D3  | Stopped, nothing leaves                                                                  |
| D4  | Told to go, it leaves at once; another person can do neither                             |
| D5  | After a stop of the server, it leaves at its time, or at the start when that time passed |
| D6  | No wait for what was asked, what only reads, or what is asked about anyway               |
| D7  | The routine says it; stopped, it asks from then on                                       |
| D8  | French and English, 1280 and 390 px                                                      |
