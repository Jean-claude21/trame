# 140 · Report

Tried on a local copy built as in production, with an invented bank and an invented receipt, read by the real AI.

| #   | Result                                                                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Passed: the photo added, the five articles were there in five seconds, each with the right price                                                                         |
| C2  | Passed: 23,40 €; an article opens from its name                                                                                                                          |
| C3  | Passed: a price put at 2,20 € said « Il manque 1,00 € »                                                                                                                  |
| C4  | Passed: « Sac » at 1 € made it whole again, then was taken away                                                                                                          |
| C5  | Passed: « Avec Léa », named there, 11,70 € each                                                                                                                          |
| C6  | Passed: « Léa te doit 11,70 € », settled, the line left, then « Pas encore réglé » brought it back                                                                       |
| C7  | Passed: alone by default; with « Tom », the topic made knows him                                                                                                         |
| C8  | Passed: asked who owes what, the chat gave 11,70 €, the articles, and said by itself that a price differs from the receipt. Writing articles from the chat was not tried |
| C9  | Passed: deleted with its five articles, all back with « Annuler »                                                                                                        |
| C10 | Passed: the bank is named; the line about the receipt shows once its articles are known                                                                                  |
| C11 | Passed: no error, nothing wider than the screen, nothing under 44 px in the new parts at 390                                                                             |

Put right on the way: beside an open sheet, the three cards of the overview overflowed; the list of articles brought back the row of lists under the title; the receipt was shown twice, as a banner and as a file.

Not followed: what the other person paid. The mockup does not show it either.

One test of `features/entries` (search of « œuvre ») fails on the local database, with or without this work; it passes in the CI.
