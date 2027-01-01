# 111 · Report

Tried on 1 January 2027 with invented data, on a local database, with the real AI of Trame.

| #   | Result                              | How                                                                                                                       |
| --- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| C1  | Passed                              | Test; real AI: asked to follow books lent to cousins, it named the list already there                                     |
| C2  | Passed                              | Test on a real database                                                                                                   |
| C3  | Passed                              | Test                                                                                                                      |
| C4  | Passed                              | Test; the examples were in the real AI's proposal and never in the list                                                   |
| C5  | Passed                              | Real AI: proposal in 6.5 s, no question, two examples                                                                     |
| C6  | Passed                              | Test; on screen, « C'est rendu » ticked « Rendu » then left the entry, its condition no longer true                       |
| C7  | Passed                              | Test, with a stand-in tool: nothing was sent before the yes                                                               |
| C8  | Passed                              | Test: two presses at once, one work; the third of a limit of two refused                                                  |
| C9  | Passed at the third try             | Real AI: see below                                                                                                        |
| C10 | Partly                              | Real AI: « ajoute l'état du livre » drawn, only that added. Undo with its values: by test, not on that trial              |
| C11 | Passed                              | Test                                                                                                                      |
| C12 | Passed                              | Test: words planted in an entry, a template, a description, a default, a condition and a service, none found in the model |
| C13 | Passed                              | Test; on screen, added to the space of a second person                                                                    |
| C14 | Partly                              | Real AI: said that it cannot print, and offered to note it. It waited for an answer before proposing the topic itself     |
| C15 | Passed for the model and the button | Tests. Removing is a proposal for who may only propose, and is not offered to who may only read                           |
| C16 | Passed                              | New topic and given topic seen in French or English at 1280 and 390 px; no page wider than the screen                     |

## Found while trying, then fixed

- The AI said that a button could not be made: how to write one was told only with the routines. It is now told where topics are made.
- It then added a view nobody had asked for, without saying so. A button is now said to go alone.
- A proposal without examples was refused, which blocked assistants that send none. It now passes.
- « Modèles » (an entry's templates) and « Modèle » (the topic given) stood one above the other. The second is now « Donner ce sujet ».

## Left aside, said plainly

- A button belongs to who made it: the other members of a space do not see it.
- A model is a picture of its day: changing the topic later does not change what the link gives.
