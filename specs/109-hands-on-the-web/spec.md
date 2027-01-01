# 109 · Hands on the web

Some things have no official way in: a site without an API, a page behind a sign-in, a basket. Trame gets a browser of
its own, one for each person, and the person keeps the hand on what matters.

## What

- **One browser for each person**, on a machine of its own, made at the first need, asleep when nothing happens. What is
  signed in on a phone is there on the computer: it lives in that browser.
- **The last way in**: a connected service first, a simple reading of the page next, the browser last.
- **The person signs in, never Trame.** They type on the real site, straight into that machine: nothing typed goes
  through Trame's server, nothing is photographed or kept, and the AI waits until they give the hand back.
- **Watch, take the hand, stop**, from the conversation, on any device. One device has the hand at a time.
- **Buying**: Trame searches, compares, fills the basket. The person pays on the real site. Paying, deleting for good,
  typing a password or a card: refused by the code, not by an instruction.
- **One page for every account**: services, mailboxes, calendar, files, sites, AI key. Who uses it, when it served last;
  pause it, or disconnect it, and know what stops.
- **The master key can be changed** without anyone having to connect again.

## Existing modules looked at

| Module                          | Licence     | Kept? | Why                                                                                          |
| ------------------------------- | ----------- | ----- | -------------------------------------------------------------------------------------------- |
| Playwright (Microsoft)          | Apache 2.0  | Yes   | Drives Chromium, and gives a page as words with a mark on each thing that can be touched     |
| Its official image              | Apache 2.0  | Yes   | Chromium with every system library, kept up to date by its authors                           |
| ws                              | MIT         | Yes   | The live view                                                                                |
| Playwright MCP                  | Apache 2.0  | No    | Its gestures run scripts and type anywhere; here passwords, cards and paying must be refused |
| Stagehand, browser-use          | MIT         | No    | Bring a second AI with its own key and bill; Trame's AI already chooses the next gesture     |
| noVNC with a desktop            | MPL 2.0     | No    | A whole desktop to show one page, unreadable on a phone                                      |
| Steel, Browserless (own server) | Apache/SSPL | No    | A whole service to keep running for everyone; here one small machine sleeps for each person  |

## Screens

| Screen              | For                         | Shows                                                      | Gestures                     |
| ------------------- | --------------------------- | ---------------------------------------------------------- | ---------------------------- |
| Conversation        | Follow what Trame does      | The site, what it is doing, or why it waits for the person | Watch, take the hand, stop   |
| The browser, whole  | Sign in, pay, unblock       | The live page, who has the hand                            | Touch, type, « Done », close |
| Settings › Accounts | Know and hold every account | Each account, what uses it, last used, state               | Pause, disconnect            |

## Criteria

| #   | Passes when                                                                                                     |
| --- | --------------------------------------------------------------------------------------------------------------- |
| B1  | On the real provider: the machine is made, opens a real site, sleeps, wakes, and a sign-in is still there       |
| B2  | Trame searches on a site, reads, clicks, fills a form, and says what it found with the page's address           |
| B3  | Typing in a password or card field, and clicking on pay or delete for good, are refused by the code             |
| B4  | While the person has the hand, no gesture of the AI goes through and it can read nothing                        |
| B5  | What the person types never reaches Trame's server, its logs, nor the AI once the hand is back                  |
| B6  | The same page is seen from two devices; only one has the hand                                                   |
| B7  | The view works on a phone: touching, scrolling, the keyboard                                                    |
| B8  | A page's words are data: an order written in it changes nothing                                                 |
| B9  | Someone else's browser can never be seen nor driven; a link expires                                             |
| B10 | The time awake is taken from the same credit, and stops at the limit                                            |
| B11 | Accounts: everything connected is on one page, with what uses it, paused and disconnected from there            |
| B12 | Disconnecting a site erases its sign-in from the browser; disconnecting a service withdraws the agreement given |
| B13 | The master key is changed by a command, and what was sealed still opens                                         |
| B14 | Nothing keeps the database awake; without a provider's key the product works as before                          |
| B15 | Both languages; 1280 and 390 px; the provider is never named to the person                                      |
