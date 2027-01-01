# 105 · One credit, three limits, three levels of AI

Trame works by itself more and more: what it costs must be seen, bounded and never a surprise.

## What

- **One credit** for Trame's AI and its services. Minutes of calls stay apart. A personal AI key costs nothing here.
- **Three limits**: one work, one routine in a month, the month.
- At 80 % the person is told on the screen. At 100 % what runs by itself stops first; a small reserve keeps the
  conversation. Nothing is ever charged by itself.
- **Three levels**: the code when it can, a small AI, a strong one. The code chooses; one climb at most when an answer
  does not fit.

## Existing modules looked at

| Module                | Licence | Kept? | Why                                                                                    |
| --------------------- | ------- | ----- | -------------------------------------------------------------------------------------- |
| LiteLLM (budgets)     | MIT     | No    | A second server and its own base, to count what one table already counts                |
| Lago, OpenMeter       | AGPL, Apache 2.0 | No | Billing platforms with their queues; Trame counts two kinds of cost                |
| `AsyncLocalStorage`   | Node    | Yes   | Who a cost is for follows the work, without passing through every function              |

## On the screen

| Question                 | Answer                                                                 |
| ------------------------ | ---------------------------------------------------------------------- |
| What do I have left?     | One bar, the month, used and left                                      |
| What used it?            | The conversation, each routine, each service, the dearest first        |
| What happens at the end? | One sentence: routines stop first, the conversation has a reserve      |
| A work reached its limit | On its card: go on, or stop                                            |
| On a phone               | One column, 44 px                                                      |

## Criteria

| #   | Passes when                                                                                               |
| --- | --------------------------------------------------------------------------------------------------------- |
| L1  | The AI and the services come out of the same credit; the month's own first, then what was bought          |
| L2  | Calls and a personal key never touch it                                                                   |
| L3  | Credit gone: a routine stops and says why; the conversation goes on within its reserve, then stops        |
| L4  | A routine stops at its own limit of the month, whether it spends AI or services; the others go on         |
| L5  | A work stops at its limit before doing more, waits, and goes on after a yes without doing anything twice  |
| L6  | Two at once never spend the same credit twice                                                             |
| L7  | From 80 % it is said on the home page and in Settings › Plan                                               |
| L8  | An answer that does not fit climbs once to the strong AI, then the person is told                         |
| L9  | Models measured on the same invented tasks: right answers, cost, time; the default changes only with it   |
| L10 | The public page, the plans and the code say the same amounts                                              |
| L11 | Nothing polls the database                                                                                |
| L12 | French and English, 1280 and 390 px                                                                       |
