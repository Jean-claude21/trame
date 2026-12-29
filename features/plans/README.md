# Plans

Free and Plus: what each gives, the period paid, the purchases (spec 064, D-062).

- `domain.ts`: the limits, the offers, and how a period grows. Prices and limits live here only.
- `sellPlans(true)` (server start) turns the limits on. An installation without a store has none.
- Other features ask, inside their own transaction: `checkAppsIn`, `checkSpacesIn`, `checkPeopleIn`,
  `needPlusIn`. Nothing existing is ever removed or closed: only adding is refused (`plan_*` codes).
- A space follows its owners: one of them has Plus, the space has it. Administrators always have it.
- `callSeconds` and `callSpent`: the month's minutes, then the ones bought, which never expire.
- `credit.ts` (spec 093): what Trame's own services cost. Held before the call, settled after, given back when it
  fails; the month first, then what was bought. `service_uses` keeps every call, its price and its cost.
- `Store` (port): opens a checkout, reads a signed event. `localStore` stands in during development.
- A sale counts once (`plan_orders.sale`), whatever the store sends again.
- No automatic renewal: `startPlanClock` writes once a day to who is near the end, then at the end.

Routes: `GET /v1/me/plan`, `POST /v1/me/plan/checkout`, `POST /v1/store/events` (the store's).
