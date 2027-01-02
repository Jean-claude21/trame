# @trame/web

Trame's console (TanStack Start). Every visible text comes from `packages/i18n/messages/{fr,en}.json`.

| Folder          | Holds                                                                          |
| --------------- | ------------------------------------------------------------------------------ |
| `src/routes/`   | One thin page per address                                                      |
| `src/features/` | One folder per need, entered by its `index.ts` alone                           |
| `src/shared/`   | `data/` (API, context), `words/` (dates, amounts, names), `ui/` (small pieces) |
| `src/render/`   | Markdown and its formats on the screen                                         |
| `src/account/`  | Signing in and up                                                              |
| `src/landing/`  | The public pages; `src/legal/` the legal ones                                  |

| Need          | What it is on the screen                                         |
| ------------- | ---------------------------------------------------------------- |
| `frame`       | The window: bar, phone bar, search, spaces, what waits for a yes |
| `home`        | The home page, the day, the first steps                          |
| `topics`      | A topic's structure, making one, ready topics                    |
| `views`       | Lists, boards, charts, trackers, and the dashboard               |
| `entries`     | The sheet of an entry, its form, its templates                   |
| `fields`      | How one value is read and written                                |
| `writing`     | The text editor                                                  |
| `calendar`    | The calendar                                                     |
| `map`         | The map of the topics                                            |
| `files`       | Files and their preview                                          |
| `talk`        | The conversation and calls                                       |
| `drawings`    | What Trame draws in the conversation                             |
| `works`       | Long work, Trame's browser and computer                          |
| `routines`    | What goes by itself                                              |
| `services`    | Trame's own services, their cost and what follows                |
| `connections` | The tools plugged in, and the accesses given                     |
| `follows`     | Lists that follow a tool; `sources` a tool's own page            |
| `mail`        | Mail                                                             |
| `skills`      | Skills and what was learnt                                       |
| `shares`      | Sharing and inviting; `received` what others share               |
| `settings`    | The settings pages                                               |
| `history`     | The history; `export` taking data out                            |
| `admin`       | Administration                                                   |
| `companion`   | The desktop companion                                            |

`pnpm check:tidy` keeps this order.
