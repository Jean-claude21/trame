# 133 · Short files

Spec 132 gave each need its folder and listed 50 files over 500 lines. They are split here by role. **Nothing changes on the screen, nor for who calls the server.**

## What is done

- **Server.** Each long `application.ts` keeps its subject in files named for what they do: `mail/reading.ts`, `mail/sending.ts`, `sync/clashes.ts`… The connector has one file per tool, and its list of actions one file per subject.
- **Start of the server.** `main.ts` joins what `setup/` prepares: what answers from outside, the AI, the machines, what is sold, the routes.
- **Console.** A screen, its parts and its rules each have their file.
- **Styles.** `trame.css` and `landing.css` import files by subject, in the same order.
- **Loading.** Two files that import each other in a circle may load half empty. The check refuses it, types apart.
- **Tests stay long.** Twelve test files stay in `long-files.json`. Their cases follow one another on one story; cutting them would change what they prove. They may only shrink.

## Criteria

| #   | Passed when                                                                                      |
| --- | ------------------------------------------------------------------------------------------------ |
| S1  | No file over 500 lines but the listed tests; the check passes                                    |
| S2  | The connector says the same actions, word for word, before and after                             |
| S3  | The built style sheets are identical, byte for byte                                              |
| S4  | Same HTML before and after on the 39 pages of spec 132, at 1440 and 390, no error in the browser |
| S5  | The first script is not heavier than after spec 132                                              |
| S6  | Every test passes on a real database, unchanged but for the path of a file they read             |
| S7  | Types, lint, format and the five checks pass                                                     |
| S8  | On staging: signing in, home, a topic, an entry, settings, the conversation, mail open           |
| S9  | No two files import each other in a circle; the check refuses it and has a test                  |
