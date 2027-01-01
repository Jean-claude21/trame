# 110 · One sync for every tool

Until now only the calendar follows both ways. The same engine now serves any tool: one translation per tool, one set of
rules for all.

## What

- **Four ways, chosen for each list**: look (read there, nothing kept), reference (title, date, link), copy once, follow
  (receives what changes, and sends back when the person allows it).
- **Three things apart**: the original in the tool, the last version both sides agreed on, and the entry in Trame. What
  the person added in Trame (other details, notes) is never overwritten.
- **The code syncs.** An AI decides neither a conflict nor a deletion.
- **Two details changed, one on each side**: both are kept. **The same detail on both sides**: the person chooses, and
  both versions stay until then.
- **Deleted in the tool**: an entry the person worked on stays, marked; an untouched copy goes to Trame's trash.
  **Deleted in Trame**: nothing is deleted in the tool without asking.
- **Precise places**: this task list, that database, this folder. Nothing else is read.
- **When**: the service says so if it can, else when the list is opened, else once an hour at most, on the hour.
- **Stopping**: keep what was copied, or send it to the trash.
- **The calendar goes back on this engine**, with what it followed before.

## Ways in

| Tool            | Opened with                                    | What changed is known by                            |
| --------------- | ---------------------------------------------- | --------------------------------------------------- |
| Google Calendar | The agreement already given                    | The service knocks, then its own mark               |
| Google Tasks    | The agreement already given to the service     | `updatedMin`, deleted ones included                 |
| Todoist         | The person's own key                           | `sync_token`                                        |
| Notion          | A key the person makes there, for chosen pages | `last_edited_time`; what is missing, by a full read |
| Google Drive    | The agreement already given to the service     | `modifiedTime` in the chosen folder                 |

Notion's and Todoist's sign-ins used for the assistant are made out to their assistant address (`resource`): they are not
taken elsewhere.

## Existing modules looked at

| Module                 | Licence         | Kept? | Why                                                                                |
| ---------------------- | --------------- | ----- | ---------------------------------------------------------------------------------- |
| `@notionhq/client`     | MIT             | Yes   | Official; waits and retries by itself when Notion asks to slow down                |
| `@todoist/sdk`         | MIT             | Yes   | Official; types of the sync answers                                                |
| `googleapis`           | Apache 2.0      | No    | Very large for four calls; the calendar and Drive already speak to Google directly |
| Nango                  | Elastic 2.0     | No    | A whole service and its base to run; its licence forbids offering it as a service  |
| n8n, Airbyte           | Fair-code, ELv2 | No    | Made for teams moving data, not for one person's list with conflicts               |
| RxDB, ElectricSQL, Yjs | Mixed           | No    | They need both sides to speak their protocol; these tools do not                   |

## Screens

| Screen              | For                           | Shows                                                      | Gestures                               |
| ------------------- | ----------------------------- | ---------------------------------------------------------- | -------------------------------------- |
| Settings › Services | Bring a place of a tool in    | Each followed place, its list, last success, what is wrong | Follow a place, bring up to date, stop |
| Following a place   | Choose what and how           | The places of the tool, the four ways, sending back or not | Choose, start                          |
| To settle           | Decide a detail changed twice | The entry, the detail, both versions with their side       | Keep this one                          |
| An entry            | Know where it comes from      | The tool, its link, « no longer there » when it is         | Open the original                      |

## Criteria

| #   | Passes when                                                                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------- |
| Y1  | The calendar keeps every promise of spec 050 on the common engine, and what was followed before still is         |
| Y2  | A place of a tool becomes a list: its details, its entries, once, without doubles after three runs               |
| Y3  | A detail changed there and another changed here: both are kept, on both sides                                    |
| Y4  | The same detail changed on both sides: nothing is lost, the person chooses, the choice reaches both sides        |
| Y5  | What the person added in Trame survives every run                                                                |
| Y6  | Deleted there: untouched, it goes to the trash; worked on, it stays and says so                                  |
| Y7  | Deleted here: the tool keeps it, and it does not come back by itself                                             |
| Y8  | Reference keeps title, date and link only, and never writes there; copy happens once                             |
| Y9  | Without « send back », nothing is ever written in the tool                                                       |
| Y10 | Only the chosen place is read                                                                                    |
| Y11 | A cut in the middle resumes without doubles; a failure says what and since when                                  |
| Y12 | Stopping keeps or trashes what was copied, as chosen; a worked on entry is never trashed                         |
| Y13 | One person's follows, keys and conflicts are never seen by another                                               |
| Y14 | No polling: a knock, an opening, or the hour; nothing when nothing is followed                                   |
| Y15 | The assistant lists places, follows and stops; sending back waits for the yes; it cannot settle a conflict alone |
| Y16 | Both languages; 1280 and 390 px                                                                                  |
| Y17 | On the real service: one account, read, changed on both sides                                                    |
