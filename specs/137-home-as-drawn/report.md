# 137 · Report

Tried on a local copy built as in production, with an invented calendar and invented lists.

| #   | Result                                                                                                                |
| --- | --------------------------------------------------------------------------------------------------------------------- |
| H1  | Passed: « Libre jusqu’à 18:00 » between two appointments, dotted beside it                                            |
| H2  | Passed (tests)                                                                                                        |
| H3  | Passed: two free spans, two different things offered                                                                  |
| H4  | Passed: « Mettre à 16:00 » moved it to its hour and the free time shrank; « Annuler » gave everything back            |
| H5  | Passed (tests): never offered, and refused                                                                            |
| H6  | Passed: « Dentiste » in the colour of the topic « Santé »; a call, which no topic has, in the colour of its picture   |
| H7  | Passed: « 12 rue des Lilas », « Rejoindre »                                                                           |
| H8  | Passed for « 6,5 sur 10 km ». Long amounts are written smaller by rule; not seen on a page with a real one            |
| H9  | Passed: every gesture is still there; « Demain » and « Un autre jour » show on hover for what is not first, as before |
| H10 | Passed: action `day_at`; refused to someone outside (tests)                                                           |
| H11 | French, English, 1440, 390, light and dark: no error. Keyboard: every control is a native one, not walked key by key  |

Found on the way and put right: the circles of the thread were drawn 25 px wide instead of 17, so the line passed beside their middle.

Differences kept from the drawing: a thing with an hour has its tick on the right, since its picture takes the left; free time after the last appointment is shown only when something can be put there.

Not done: a list whose date holds no hour is not offered. Writing in the calendar instead would make a second copy of the thing.
