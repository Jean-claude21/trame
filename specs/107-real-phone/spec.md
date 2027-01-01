# 107 · A real phone version

The same web application, at the same address, drawn for the phone: every screen has its own phone shape, none is only
made narrower. The words everyone understands replace ours.

## What

- **Five places** at the thumb: Home, Topics, Talk in the middle, Calendar, Mail. Settings and spaces behind the photo.
- **One bar on top**: back, the name of the page, search, add, the photo. No search field repeated on every page.
- **A topic**: its views, one « … » that names each tool in words, and « + ». A table becomes rows to read.
- **Settings**: a list, then one page; no row of tabs running off the screen.
- **Words**: topic, list, detail, view, in the application, the help and what Trame says.

## Existing modules looked at

| Module            | Licence | Kept? | Why                                                                                 |
| ----------------- | ------- | ----- | ----------------------------------------------------------------------------------- |
| Vaul              | MIT     | No    | No longer maintained; the sheet from the bottom exists already                      |
| Framework7, Ionic | MIT     | No    | Their own look and components for everything: two design systems in one application |
| Capacitor         | MIT     | No    | For the stores, which was decided against                                           |

## Each screen

| Screen   | Before                                                       | Now                                                         |
| -------- | ------------------------------------------------------------ | ----------------------------------------------------------- |
| Every    | A search field on top of each page; the page's name below it | The name on top, search one press away                      |
| Topic    | Six icons without a word; a table cut on the right           | « … » with words; each entry a row: its name, then the rest |
| Calendar | Four rows before the first day; fifteen things « all day »   | Two rows; four things, then « and 11 more »                 |
| Settings | Eight tabs, three in sight                                   | A list of eight, then the page                              |
| Talk     | An icon at the top right                                     | The middle of the bar, full screen                          |
| Home     | « 4 things wait » as a sentence                              | The same sentence opens them                                |

## Criteria

| #   | Passes when                                                                                               |
| --- | --------------------------------------------------------------------------------------------------------- |
| M1  | At 360, 390 and 430 px, both languages, no page scrolls sideways                                          |
| M2  | Home, Topics, Talk, Calendar, Mail are one press away from any page; settings, spaces, files, history two |
| M3  | Nothing that could be done on the phone before is lost                                                    |
| M4  | No icon alone stands for a tool of a topic: each has its word                                             |
| M5  | An entry of a table reads without scrolling sideways; choosing several stays possible                     |
| M6  | Everything pressed is at least 44 px                                                                      |
| M7  | The day shows its hours without going through every « all day » thing                                     |
| M8  | « App », « collection », « field » are no longer said to the person, in the screens or by Trame           |
| M9  | The computer keeps its screens, words aside                                                               |
| M10 | The name of a page stays its heading for a screen reader                                                  |
| M11 | An empty topic and a refusal offer « How do I do this? »: Trame opens, the question already asked         |
