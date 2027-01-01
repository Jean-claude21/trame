# Plans

Free and Plus: what each gives, the period paid, the purchases (spec 064, D-062).

- `domain.ts`: the limits, the offers, and how a period grows. Prices and limits live here only.
- `sellPlans(true)` (server start) turns the limits on. An installation without a store has none.
- Other features ask, inside their own transaction: `checkAppsIn`, `checkSpacesIn`, `checkPeopleIn`,
  `needPlusIn`. Nothing existing is ever removed or closed: only adding is refused (`plan_*` codes).
- A space follows its owners: one of them has Plus, the space has it. Administrators always have it.
- `callSeconds` and `callSpent`: the month's minutes, then the ones bought, which never expire.
- `credit.ts` (specs 093, 105): one credit for Trame's AI and its services, the month first, then what was bought.
  A service is held before the call and settled after (`service_uses`); the AI is counted after (`ai_uses`, a day).
- `cause.ts`: who a cost is for (a routine, a work) follows what runs. Three limits: the work, the routine, the month.
- What runs by itself stops at 100 %; the conversation has a reserve of a tenth.
- `Store` (port): opens a checkout, reads a signed event. `localStore` stands in during development.
- A sale counts once (`plan_orders.sale`), whatever the store sends again.
- No automatic renewal: `startPlanClock` writes once a day to who is near the end, then at the end.

Routes: `GET /v1/me/plan`, `POST /v1/me/plan/checkout`, `POST /v1/store/events` (the store's).
