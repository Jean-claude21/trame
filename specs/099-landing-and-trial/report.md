# 099 · Report

Walked in a real browser on a built copy, in French and in English, on 30 December 2026.

| #   | Result  | How                                                                                 |
| --- | ------- | ----------------------------------------------------------------------------------- |
| L1  | Passed  | Both pages, both languages, same shape tested                                       |
| L2  | Passed  | 1280, 768, 390 and 360 px wide: no sideways scroll, no error                        |
| L3  | Passed  | The examples end at 654 of 844 px on a phone, 607 of 780 on a small one             |
| L4  | Passed  | Escape closes and gives the focus back; the language keeps the page                 |
| L5  | Passed  | An empty field explains; examples and free words each open a trial                  |
| L6  | Passed  | Real sign-ups by e-mail: app, views, line and message there                         |
| L7  | Passed  | « Voiture »: a reminder one week before, at 9:00, by e-mail                         |
| L8  | Passed  | Opened again: nothing twice. « Retirer »: nothing made                              |
| L9  | In part | Kept after leaving the site and coming back; Google's own agreement was not crossed |
| L10 | Passed  | Less motion asked: the title and the call stand still, one touch gives each answer  |
| L11 | Passed  | Every control at least 44 px high and named                                         |
| L12 | Passed  | Plans shown where sold; the note at sign-up is a text of its own                    |
| L13 | Passed  | Titles, addresses, twins, both share pictures                                       |

Every example, in both languages, is written to a real database in one Change and undone in one
(`apps/server/src/trial.test.ts`).

## Known limits

- A free sentence that fits no example gets a general tracker under the visitor's own words. No AI
  reads it: that would cost on every visit.
- Someone whose plan is full who keeps a trial is told so, and the trial is not kept further.

## Found online, then fixed (30 December 2026)

On staging, some arrivals showed « Espace introuvable » although the app was there: the console
opened a new app before its reload was over. The reload now ends first (`context.tsx`), which also
holds for an app or a collection made by hand. Proved by slowing every reload by 0.9 s: refused
before, right after.
