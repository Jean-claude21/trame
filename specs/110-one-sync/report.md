# 110 · Report

Tried on 1 January 2027 with invented data. Engine and calendar: tests on a real database. Translations of Google Tasks, Google Drive, Todoist and Notion: tests against recorded shapes of their answers, **not against a real account**. Screens and the real AI: with a tool standing in for Google Tasks.

| #   | Result       | How                                                                                                                                                                                  |
| --- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Y1  | Passed       | Test: the six promises of spec 050, and syncs kept under the former tables taken over by a role that obeys row protection                                                            |
| Y2  | Passed       | Test: three runs, no double                                                                                                                                                          |
| Y3  | Passed       | Test                                                                                                                                                                                 |
| Y4  | Passed       | Test, and on screen: both versions shown, the other tool's kept, the entry changed at once                                                                                           |
| Y5  | Passed       | Test                                                                                                                                                                                 |
| Y6  | Passed       | Test                                                                                                                                                                                 |
| Y7  | Passed       | Test                                                                                                                                                                                 |
| Y8  | Passed       | Test                                                                                                                                                                                 |
| Y9  | Passed       | Test                                                                                                                                                                                 |
| Y10 | Passed       | Tests of the engine and of the translations                                                                                                                                          |
| Y11 | Passed       | Test                                                                                                                                                                                 |
| Y12 | Passed       | Test, and on screen: 3 untouched copies to the trash                                                                                                                                 |
| Y13 | Passed       | Test                                                                                                                                                                                 |
| Y14 | Passed       | Test                                                                                                                                                                                 |
| Y15 | Passed       | Real AI: said what is linked, linked the three ways, waited for the yes before sending back, before filling an existing list and before stopping. Choosing a version is closed to it |
| Y16 | Passed       | French and English, 1280 and 390 px, no page wider than the screen                                                                                                                   |
| Y17 | **Not done** | It needs a person's real account in Google, Todoist or Notion                                                                                                                        |

## Found while trying, then fixed

- The way was « follow » when nobody said it: the AI left it out and the person got something else. It is now always said.
- The AI poured a list into one that already existed. Filling an existing list now waits for the yes.
- It said the tool was not connected without looking. It now knows where to look.
- Hours were shown in universal time, here and on the page of the linked accounts of spec 109.

## What changes for those who already sync their calendar

- The same detail changed on both sides waits for their choice; before, the last touched won.
- An event that came from the calendar and is deleted in Trame stays in the calendar; only events written by Trame are removed there.
- Stopping then starting again makes no double.

## Left aside, said plainly

- Microsoft 365: Trame is not registered there yet.
- Notion and Todoist ask for a key: the sign-in they offer today only opens their access for AIs.
- A Drive folder is read only: names, dates and links, not the files' contents.
- Outside the calendar, no tool warns Trame: changes come at the opening of the list, or within the hour.
