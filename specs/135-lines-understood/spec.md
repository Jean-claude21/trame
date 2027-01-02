# 135 · Lines understood

A bank says what moved, not what it was. Money put aside came in as spent, cash taken out too, some lines had a name nobody can read, and nothing had a category. Trame now says what each line is, asks once when it cannot know, and files it with the words of the person's own list.

## What changes

- **What each line is**: spent, between one's own accounts, given back, received, cash taken out. Fixed rules, without AI. A check of the card at zero is never shown nor filed.
- **Cash** is taken out, not spent: it stays out of « what goes out », and can fill a list of its own.
- **A name nobody can read waits** for one answer, among what waits for a yes. The answer goes for every line like it, past and to come.
- **Any line can be corrected** from the page of the accounts: its name, what it is. What it filled follows, unless the person had changed it. Taken back in one gesture.
- **All, out, in**: one touch. The reason of a transfer shows under its name.
- **A category**, in the field the person picks, among that field's own options. What the person already filed the same way decides; the AI reads only the names it has never seen here, once, and never the amounts.

Everything lives in the sync engine: a tool says what its lines are (`sorts`), what makes two of them alike (`like`), and which detail is a guess (`guessed`). Any tool can.

## Left out

- « Paid in cash », proposed when nothing shows at the bank after some days: it needs a field saying how a thing was paid, which comes with the ready-made follow-up of spending.
- Two lines of one's own accounts when the bank gives no account number: asked once, then known.

## Criteria

| #   | Passed when                                                                                                                                               |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L1  | An amount of zero is neither shown nor filed; one filed before, and untouched, goes to the trash                                                          |
| L2  | Cash taken out is said so, stays out of what goes out, and can fill another list                                                                          |
| L3  | A line whose name is a code alone is not filed: one question for all those alike, on Home and in the bar; the answer files them, and is never asked again |
| L4  | A line named or said otherwise: those alike follow, in the page and in the list; an entry the person changed keeps their words; taken back, all returns   |
| L5  | All, out, in filter the lines; the choice is offered only when both exist                                                                                 |
| L6  | The reason given with a transfer shows under its name                                                                                                     |
| L7  | The category is one of the options of the field picked; what the person filed the same way wins over the AI                                               |
| L8  | The AI receives names and options alone, never an amount, a day or an account; a name is asked once; the privacy page says it                             |
| L9  | Without the AI, or when it fails, everything enters all the same, without a category                                                                      |
| L10 | A new list comes with categories ready to change                                                                                                          |
| L11 | A list already linked can receive the category without being stopped; no double                                                                           |
| L12 | An entry joined with the bank keeps the name the person gave it                                                                                           |
| L13 | What one person said of a line is never seen nor used for another                                                                                         |
| L14 | French and English, 1440 and 390, light and dark, keyboard, 44 px at 390, no error in the browser; checks and tests pass                                  |
