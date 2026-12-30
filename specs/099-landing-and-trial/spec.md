# 099 · The public page, and a trial without an account

## Why

The public page explained Trame through its own words and showed its screens. People who saw it asked
what an "app" or a "collection" was, and what Trame adds to the assistant they already use. The new
page says it in one line, lets a visitor try it in the next, and explains further down.

## What

1. **The home page** (`/fr`, `/en`): one question to answer first, then a life that changes over six
   months, a call shown on Trame's own phone screen, one's own AI, everything in one place, nothing
   sent without a yes, the plans, three questions.
2. **« Comment ça marche »** (`/fr/how`, `/en/how`): examples, questions, views, how to connect an
   assistant, how to undo, a day, every line of the plans, every question.
3. **The trial**: the visitor's words pick an example held as data (`landing/trial/examples.ts`), or
   name a general one. They touch a sentence and it is filed. Nothing leaves their browser.
4. **Kept**: « Garder ce suivi » keeps the choice in the browser for a day. Sign-up, by e-mail or
   with Google, shows it. When the person's own space first opens, one Change makes it real: app,
   collection, views, the line tried, and its reminder. It can be undone like any Change.

Only the choice is kept (which example, its name, whether it was tried), never operations: what is
sent is worked out on arrival from the application's own data, through the single pipe.

## Criteria

| #   | Passes when                                                                                    |
| --- | ---------------------------------------------------------------------------------------------- |
| L1  | Both pages open in French and in English, with the validated words and order.                  |
| L2  | No sideways scroll and no text cut at 1280, 768, 390 and 360 px wide.                          |
| L3  | On a phone the first screen holds the title, the sentence, the field and the examples.         |
| L4  | The menu opens, closes with Escape and a click elsewhere; the language switch keeps the page.  |
| L5  | An empty field says what to do; an example and one's own words each open a trial.              |
| L6  | A trial kept, then an account by e-mail: app, views and line are really there, with a message. |
| L7  | An example with a reminder makes a real one.                                                   |
| L8  | Opening the space again makes nothing twice; « Retirer » leaves the trial for good.            |
| L9  | The way through Google keeps it: it survives leaving the site and the return page shows it.    |
| L10 | With less motion asked, nothing moves and everything can be read.                              |
| L11 | Each control is at least 44 px high, reachable with the keyboard, and named.                   |
| L12 | Plans show only where they are sold; « Commencer, puis passer à Plus » says so at sign-up.     |
| L13 | Search engines get each page's title, address and twin.                                        |

## Not here

An AI-made proposal for any free sentence (it would cost on every visit); production.
