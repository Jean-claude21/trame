# 117 · A new look, and the frame around every page

The application takes the character of the validated mockup: round, light, each thing with its own shape. This spec
changes the design system at its source and the frame (bar, field, account). Pages are redrawn one by one afterwards.

## What

- **Colours, corners, letters** in one place: lavender around, white page, soft tiles; Gabarito for titles, Inter for
  the rest; no outline and no shadow but for what floats. Light and dark.
- **The bar**: Home, Talk, Calendar, Mail; the topics one pinned; « Everything else »; what waits for a yes; settings.
- **The field at the bottom**, the same on every page: ask, note, find, open, attach, call.
- **Everything else**: every topic and list, each to pin, then the tools.

## Nothing is lost

| Before                                      | Now                                                                  |
| ------------------------------------------- | -------------------------------------------------------------------- |
| « Write or find » at the top, Ctrl K        | The field at the bottom; Ctrl K still goes to it; the same results   |
| « Ask » at the top, Ctrl J                  | The same field; Ctrl J still opens the conversation beside the page  |
| Call, at the top                            | In the field                                                         |
| What waits for the network                  | In the bar, above the settings                                       |
| The photo and its menu, top right           | Bottom of the bar; the role in the space is written in it            |
| « Invite someone » under the space          | In the list of spaces and in the account menu                        |
| Every topic and list in the bar             | Those pinned (the first seven to begin), the open one, then the rest |
| « Plus »: views, map, files, skills, to pin | « Everything else », with the same pins                              |
| Shared with you, Administration, new topic  | Same place                                                           |
| The phone: one bar on top, five places      | Same, with the new look                                              |

## Criteria

| #   | Passes when                                                                                    |
| --- | ---------------------------------------------------------------------------------------------- |
| L1  | Twelve pages at 1280 and 1440, and at 390, show no sideways scroll and no console error        |
| L2  | Each row of the table above is done by hand in the browser                                     |
| L3  | From any page, a sentence in the field reaches the conversation; a note is kept; a topic opens |
| L4  | What waits for a yes is counted in the bar and decided from any page                           |
| L5  | With seventeen topics and lists, the bar does not scroll at 800 px high                        |
| L6  | Text and control contrast is AA in light and dark                                              |
| L7  | All by keyboard: the field, its list, the pins, the decisions, the account menu                |
