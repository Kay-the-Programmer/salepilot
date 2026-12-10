# Reports for Staff and Inventory Managers

Status: **awaiting approval** · drafted 2026-12-10

---

## Part 1 — What is actually broken

Three different failures, often reported as one.

### 1. Web, `staff` — hard denial, not a crash
`salepilot/utils/rbac.ts`:

```
'dash':    ['admin', 'inventory_manager'],
'reports': ['admin', 'inventory_manager'],
```

A cashier is not in that list, so:
- the **Sales Reports** tile is filtered out of the app switcher (`standaloneApps.ts` reads `ROLE_PAGES`),
- a direct `/dash` URL is bounced to their default page by the route guard in `Dashboard.tsx:225 hasAccess()`.

Staff on the web have no reporting surface at all.

### 2. Mobile, `staff` — the red error screen
`salepilot_mobile_v2/lib/features/shell/presentation/admin_shell_page.dart:23` —
`_destinations` is a plain static list with **no role filter**, so `Reports` is the
first bottom-nav tab for every role.

`reports_repository.dart:51` rethrows any `ApiException` that is not a connectivity
failure. `GET /reports/dashboard` is gated on `canManageInventory` →
`requirePermission('inventory:manage')`, which `staff` does not hold, so the 403
lands in `dashboardAsync.error` and the screen renders:

> **Failed to load** — 403 Forbidden

That is the break the user is describing. The tab is offered and then fails.

### 3. Both clients, `inventory_manager` — a dashboard full of zeros
An inventory manager *does* hold `inventory:manage`, so `/reports/dashboard`
returns 200. What they do not hold is `sales:read` or `customers:read`:

| call | guard | inventory_manager |
|---|---|---|
| `GET /sales` | `requirePermission('sales:read')` | **403** |
| `GET /customers` | `requirePermission('customers:read')` | **403** |
| `GET /products` | `requirePermission('inventory:read')` | 200 |

On web, `Dashboard.tsx:247` uses `Promise.allSettled` and maps a rejection to `[]`,
so the 403s become empty arrays and every locally-derived card — Avg. Sale,
Customers, Recent Activity, Top Selling Products, Sales Trend — reads **zero on a
shop that sold all day**. On mobile the `/reports/sales` sub-tab 403s outright.

### Two things found in passing that bear on the design

4. **An existing margin leak.** `/reports/product-sales` and `/reports/daily-sales`
   are gated on `canPerformSales`, so a **staff token can already pull per-product
   cost, profit and margin** for any date range (`reports.routes.ts:84,37`). No
   staff-facing UI consumes it — `ProductSalesReport` is mounted only inside
   `BizSales`, which lives behind `/dash` — so today the line is drawn in the UI,
   not in the API.
5. **Desktop has no role gating at all.** `salepilot-desktop` computes revenue and
   profit from the local DB for whoever is signed in; there is no `AppRole` check
   anywhere in `lib/`. Its `/reports/dashboard` call swallows the 403 and falls back
   to local figures, so a cashier on a Windows till sees store profit today.

### Why `/reports/dashboard` cannot simply be opened up
One fat payload (`reports.controller.ts:433`): COGS, gross margin, net margin,
net income, expenses breakdown, inventory **cost** value, store credit owed.
Handing that to a cashier is handing them the books.

---

## Part 2 — The design

Three pieces. The server decides; the clients render.

### A. One new scoped endpoint, not a widened one

```
GET /reports/scorecard?scope=mine|store&startDate=&endDate=
```

- Guard: `requireAnyPermission('reports:sales', 'reports:dashboard', 'inventory:read')`
- Returns **only the metric keys the caller is entitled to**, after the server
  resolves `per-role default ∩ role permissions ∩ owner's toggles`.
- An absent key means "hidden" — clients render known keys and skip the rest, so a
  card can be switched off without an Android or Windows release.
- `/reports/dashboard` is **unchanged** and stays on `inventory:manage`. Admins and
  inventory managers keep the full dashboard they have today.

New file `s-back/src/controllers/scorecard.controller.ts`, new
`s-back/src/api/scorecard.routes.ts` (or an added route in `reports.routes.ts`).

### B. A card catalogue, in one place

`s-back/src/auth/reportCards.ts` — the single source of truth, mirrored in
`salepilot/utils/reportCards.ts` and in Dart, exactly the way `rbac.ts` is mirrored
today:

```ts
{ key, label, group, requires: Permission[], sensitive: boolean,
  defaultOn: Partial<Record<Role, boolean>> }
```

`sensitive` marks a card that shows cost, profit or margin. The owner can switch a
card **off** freely; they can only switch one **on** if the role holds its
permissions, so the toggles can never hand a cashier the books by accident.

### C. Owner control, on the screen that already describes roles

- New column, following the `override_thresholds` precedent:
  `ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS role_report_cards JSONB;`
- Shape: `{ "staff": { "my_sales": true, "store_takings": false }, "inventory_manager": { ... } }`
  Absent key = the catalogue default, so an existing shop needs no migration of data.
- Written through its **own** endpoint, `GET`/`PUT /settings/role-reports`, owner-gated
  via `requireStoreOwner`. **Not** a field on `PUT /settings` — see Risk 2: gating one
  field inside that payload would make every non-owner admin's settings save fail.
  The field is also kept OUT of the `GET /settings` payload so no client can echo it back.
  A non-owner admin sees the switches **read-only**, with a line saying the owner sets them.
- Edited on **`/team/roles`** (`components/team-app/TeamRoles.tsx`), which is already
  the admin-only "what each role can do" screen and today is read-only. Each role
  card grows a "Reports they see" list of switches.
- Staff and inventory managers never need to read the map: the scorecard endpoint
  resolves it server-side.

---

## Part 2.5 — Owner vs. a second admin

**Today the app cannot tell them apart, in any client.**

`stores.owner_id` exists in the database and is set at registration. It is used for
the `/businesses` list, the billing contact, plan limits (how many shops you own)
and store deletion — and it is enforced as *authorisation* in exactly **one** place
in the whole backend: `users.controller.ts:311`, which stops you switching into a
store you do not own.

It is **never sent to any client**. `isOwner` / `ownerId` appears nowhere in
`salepilot`, `salepilot_mobile_v2` or `salepilot-desktop`. The login payload
(`auth.controller.ts:95`) carries `role`, `currentStoreId`, verification and
subscription fields — no owner flag. So all three clients treat
`role === 'admin'` as "the owner", and a second admin is indistinguishable from the
real one in the UI and in every API guard except store switching.

Since the original ask was for the cards to be managed *by the store owner*, the flag
has to exist for that sentence to mean anything. It is cheap: `protect` already
`LEFT JOIN stores`, so it is one extra column in one `SELECT` plus an optional
field on the user model. Hence Step 0.

### Why not just let any admin do it?
That was the alternative, and it is defensible: `PUT /settings` is already
`adminOnly`, and an admin can today change the tax rate, the payment methods, the
business mode and the **manager-override thresholds** — the discount and refund
limits a cashier may not exceed without approval. Those live in the same table and
the same screen family, and are arguably more sensitive than which cards a cashier
sees. Doing it that way would ship nothing new.

I have gone with owner-gated anyway, because the flag is nearly free and because
"the owner decides what the team sees" is the sentence the feature is for. Settings
writes are already audited (`settings.controller.ts:359`), though only as a generic
*"Store settings were updated."* with no field diff — so a change is attributable to
a person but not to a field. Worth tightening later; not in this change.

### Why the key is `owner_id`, not the registration email
`stores.owner_id` is already set to the registering user's id
(`stores.controller.ts:185`), so "the account that first registered the shop" is
*already* the definition — it is the storage key that differs. Keying on the email
instead would be worse on four counts:

1. **It is a two-step escalation any admin can perform.** `PUT /users/:id` is
   `adminOnly` and does `email = COALESCE($2, email)`; `users.email` is globally
   UNIQUE. So an admin changes the owner's email away, which frees the registered
   address, then sets their own to it — and becomes the owner. With an id there is
   nothing to forge: `owner_id` is written once, at registration.
2. **If it meant the *shop's* contact email (`store_settings.email`), worse still.**
   That is a plain field on `PUT /settings`, edited from the Settings screen by any
   admin. One field flip would hand over ownership.
3. **An email is a lookup handle, not an identity.** Google sign-in matches accounts
   by email (`auth.controller.ts:601`) and *creates a new `customer` account* when it
   finds no match. A row id never changes; an email does.
4. **It is more work for the same answer.** `users.email` is UNIQUE, so an email
   resolves to exactly one user id anyway — it means joining on a mutable text
   column (with case-folding to get right) to reach a row already reachable by
   primary key.

### Three pre-existing gaps this question exposes, named but not fixed here
- A store admin can **demote the owner to staff**. `updateUser` does
  `role = COALESCE($3, role)` with no owner guard.
- A store admin can **delete the owner's account**, as long as one other admin
  remains — the only check is "cannot delete the only admin account in this store".
- A store admin can **change the owner's email address**. Because Google sign-in
  looks accounts up by email and creates a fresh `customer` account on a miss, this
  locks the owner out of their own shop rather than merely renaming them. This is the
  one attack an id-keyed owner is still exposed to, so it is the first of the three
  worth closing.

All three are outside the scope of a reports change, and fixing them properly means
deciding what else becomes owner-only across billing, team and deletion. Worth its
own piece of work; say the word and I will write it up separately.

---

## Part 3 — Which cards

### Staff (cashier) — "My Day"
Never cost, never margin, never store-wide profit. `scope=mine` filters on
`sales.attended_by_id`, which the sales table already carries.

**Ranges are capped at Today / This shift / This week** — no All Time, no This Year.
That is the right product answer (a cashier's scorecard is about their shift) and it
also sidesteps Risk 3, the unattributed sales in every shop's back catalogue.

| # | Card | Source | Default |
|---|---|---|---|
| 1 | **My sales** — value I took this period | `sales` where `attended_by_id = me` | **On** |
| 2 | **My transactions** + items sold | same | **On** |
| 3 | **My average basket** | same | **On** |
| 4 | **My till session** — float, cash in, cash out, and expected-vs-counted *only after close* | `cash_sessions` (`cash:operate`) | **On** |
| 5 | **Store takings** — the shop's total for the period, **revenue only, no profit** | `/reports/scorecard?scope=store` | **Off** |
| 6 | **My top items** — units only, no revenue | `sale_items` | **On** |
| 7 | **My payment mix** — cash / mobile money / card split | `sales.payment_method` | **On** |
| 8 | **Credit I gave** — unpaid + partially-paid sales I took, so they chase their own debtors | `sales.payment_status` | **On** |
| 9 | **Returns I processed** — count and value | `returns` — **needs a new `processed_by_id` column**; see Risk 4 | **On** |
| 10 | **My week** — this period vs the one before, value and count | derived | Off |
| 11 | **Low stock** — count and the list, **no cost** | `products` + `services/reorder.ts` | **On** |
| 12 | **My open tabs** — hospitality shops only | `open_bills` | **On** |

Card 5 is the one real judgement call: some owners are happy for a cashier to see
the day's take, many are not. Defaulting it **off** means no shop leaks anything it
did not already, and the owner opts in.

### Inventory manager — "Stock Health"
These are the sales-side numbers they need to order properly, without the money.

| # | Card | Source | Default |
|---|---|---|---|
| 1 | Stock on hand — units + product count | already in the dashboard payload | **On** |
| 2 | Low stock / out of stock counts | `products` | **On** |
| 3 | **Needs reordering** — count from the shared reorder rule | `services/reorder.ts` | **On** |
| 4 | **Units sold per product** — *quantity only; revenue and profit are separate, sensitive cards* | `sale_items` | **On** |
| 5 | **Fastest / slowest movers** by units | `sale_items` | **On** |
| 6 | **Dead stock** — nothing sold in N days | `sale_items` + `products` | **On** |
| 7 | **Days of cover** — on-hand ÷ average daily units | derived | **On** |
| 8 | Open purchase orders — count, awaiting delivery | `purchase_orders` | **On** |
| 9 | Goods received this period | `purchase_orders` | **On** |
| 10 | Last stock-take variance — units short / over | `stock_takes` | **On** |
| 11 | Sales by category — units | `sale_items` + `categories` | **On** |
| 12 | Stock value at cost / retail, potential profit | dashboard payload | **On** *(see below)* |
| 13 | Revenue, gross profit, margins, expenses | dashboard payload | **On** *(see below)* |

**Important on 12 and 13:** an inventory manager sees all of that *today*. Their
defaults are therefore set to **exactly what they see now**, so nothing regresses on
upgrade — and the new switches are what let an owner take the money cards away if
they want to. Staff defaults are conservative because everything is new to them.

---

## Part 4 — Build order

Ordered so that **every step leaves the system working**, the two HIGH risks are
closed before the change that would expose them, and no client is touched until the
API it depends on is both safe and shipped. Scope reflects Part 7: staff first, the
owner's per-cashier view alongside it, inventory-manager cards deferred.

### Phase A — Backend (nothing visible changes yet)

**A1. Harden the two leaky report endpoints** — *first, because it is the
prerequisite for A8 and it ships safely on its own.*
Strip `cost`, `profit` and margin from `/reports/product-sales` and
`/reports/daily-sales` for callers without `reports:dashboard`. No client changes:
the only consumer, `ProductSalesReport`, sits behind `/dash` where admins hold the
permission. Closes **Risk 1**'s API half.

**A2. Owner identity** — `isStoreOwner`.
Add `s.owner_id` to the `SELECT` in `protect` (already `LEFT JOIN stores`, so no
extra round trip) and set `req.user.isStoreOwner`. `owner_id IS NULL` → any admin
counts, so no shop is locked out. A `superadmin` in store mode counts as owner.
Surface it on the four auth responses. Add `requireStoreOwner` to `rbac.ts`.
Behaviour-neutral until A6 uses it.

**A3. Schema** — two additive nullable columns, via the existing `addColumn` helper.
- `store_settings.role_report_cards JSONB` — the owner's switches.
- `returns.processed_by_id TEXT` — **Risk 4**: returns carry no user today.

**A4. The card catalogue** — `src/auth/reportCards.ts`: the card list, which
permissions each needs, whether it is money-sensitive, per-role defaults, and the
resolver `cardsForRole(role, ownerToggles)` enforcing
`default ∩ role permissions ∩ owner toggles`. Pure, no I/O, unit-testable.

**A5. The scorecard endpoint** — `GET /reports/scorecard`.
`scope=mine` (filtered on `attended_by_id`) **and `groupBy=cashier`** in the same
step — Part 7 Value 2: one SQL shape, two audiences. Reuses `LINE_REVENUE`,
`LINE_COST` and `periodBounds` so a cashier's figure can never disagree with the
owner's. Returns only permitted keys. Ungated by module, matching `/reports`.

**A6. The owner's toggles** — `GET`/`PUT /settings/role-reports`, owner-gated.
Its own route, **not** a field on `PUT /settings`, and kept out of the `GET /settings`
payload — **Risk 2**.

**A7. Tests** — `npm run test:scorecard`: per-role key sets, the owner-cannot-grant
rule, `scope=mine` isolation between two cashiers, staff gets 200 not 403, a
non-owner admin is refused the toggles, and no cost/profit key reaches a staff token
from any of the three endpoints.

### Phase B — Clients (A1 must already be shipped)

**B1. Web** — add `staff` to `PAGE_ACCESS['dash']`/`['reports']`; branch
`DashboardApp` on `reports:dashboard` so `section` is ignored for a role without it
(**Risk 1**'s UI half — no URL may reach `BizSales`); new `RoleScorecard`; owner
switches on `/team/roles`; mirror the catalogue in `utils/reportCards.ts`.

**B2. Android** — role-filter `_destinations` in `admin_shell_page.dart`, and make
`reports_repository` treat 403 as "no dashboard" instead of rethrowing. Either fixes
the red screen; both means a stale build cannot reproduce it. New scorecard
repository + page, cached with an "as of" stamp (**Risk 9**).

**B3. Windows** — same scorecard, plus gate the profit figures in
`dashboard_controller.dart` on role, which the desktop does not do at all today.

**B4. Verify** — backend suites against docker; then each role on web and Android
against docker, checking the **network response** for sensitive keys, not just the DOM.

### Build log — Phase A (2026-12-10)

Done: A1–A7, all green against local docker.

| suite | result |
|---|---|
| `test:scorecard` (new) | **40/40** |
| `test:capabilities` | 20/20 |
| `test:sub-payment` | 7/7 |
| `test:refund` | 12/12 |
| `test:cookies` | 23/23 |
| `test:revocation` | 17/17 |
| `test:financial` | 16/16 |
| `test:entitlements` | 58/58 |
| `test:expenses` | 19/19 |

212 assertions, nothing failing. The regression picks are the suites that touch
what Phase A changed: settings (capabilities), the login payload (sub-payment),
the returns insert (refund), `protect` (cookies, revocation).

**Not committed and not deployed.**

Two deviations from the plan as written, both for the better:

- **`scope=mine|store` became a card, not a parameter.** The shop's takings are
  the `store_takings` card, so the owner's switch governs them — one gate
  instead of two, and the client cannot ask for a figure it was not granted.
- **`ensureStoreSettingsRow` was extracted** from `getSettings`. The first test
  run caught a 500: `updateRoleReports` hand-rolled a short INSERT for a shop
  with no settings row and died on `tax_rate NOT NULL`. There is now one place
  that knows which `store_settings` columns are mandatory, and the first-read
  path and the owner's toggles share it. That also fixed a second failure — the
  first-access read path returned `role_report_cards` because only the ordinary
  read path had been stripped.

### Deferred, with reasons (Part 7)
- **Inventory-manager cards** — zero such accounts exist in production. The
  catalogue and endpoint land now so these become config, not code.
- **The till-session card and the shrinkage view** — no drawer has ever been closed
  in production, so both would render empty. Blocked on the close/Z-report flow,
  which is its own issue.

---

## Part 5 — Risk to existing stores

Nine things checked against the live code. Two would have broken shops in production.

### Risk 1 — HIGH: unblocking staff on the web exposes per-product profit
`Dashboard.tsx:1585` reads the dashboard section **straight off the URL** with no
capability check:

```ts
const dashSection = (dashParts[2] === 'sales' ? 'sales' : ... )
```

The only guard is `dashAllowedPages.includes('reports')`. So the moment `staff` is
added to `PAGE_ACCESS['reports']`, a cashier typing `/dash/sales` gets `BizSales`,
which mounts `ProductSalesReport`, which calls `/reports/product-sales` — an endpoint
staff **can already call** (`canPerformSales`) and which returns `cost`, `profit` and
margin per product.

The fix that unblocks staff is the fix that leaks the margins. Mitigation is both
halves, in this order:
- **Step 2 ships before Step 3.** Strip cost/profit from `/reports/product-sales` and
  `/reports/daily-sales` for callers without `reports:dashboard`.
- `DashboardApp` branches on `reports:dashboard` and ignores `section` entirely for a
  role without it, so there is no URL that reaches `BizSales`.

### Risk 2 — HIGH: an owner-gated field inside `PUT /settings` breaks admin saves
The original plan put `role_report_cards` on `PUT /settings` and gated the field on
`requireStoreOwner`. That would have been a production break: the web Settings screen
round-trips the settings object it read from `GET /settings`, so a **non-owner admin
saving the tax rate** would be sending `roleReportCards` too, get rejected, and be
unable to save settings at all.

Fixed in Part 2 C: its own `GET`/`PUT /settings/role-reports`, and the field stays out
of the `GET /settings` payload. `PUT /settings` is untouched.

*(Related pre-existing hazard, found while checking this and not fixed here: the
`ON CONFLICT DO UPDATE` in `settings.controller.ts:265` uses `EXCLUDED.x` for ~14 core
fields — name, address, phone, email, tax_rate, currency, payment_methods, the Lenco
keys. Only the newer fields are `COALESCE`-guarded, each with a comment saying an older
screen must not blank them. So a client that PUTs a partial settings object **already**
wipes those columns today. Worth its own fix.)*

### Risk 3 — MEDIUM: every shop's back catalogue is unattributed
`sales.attended_by_id` was added by `ALTER TABLE` (`init_db.ts:605`), so sales from
before that migration are `NULL`. Both insert paths set it now
(`sales.controller.ts:213` and `:523`), so going forward attribution is complete — but a
cashier picking a long range would see their own total read far below the shop's.
Mitigated by capping staff ranges at Today / shift / week.

**Pre-flight query, to know what each shop is actually sitting on:**
```sql
SELECT store_id,
       COUNT(*) AS sales,
       COUNT(attended_by_id) AS attributed,
       MIN(timestamp) FILTER (WHERE attended_by_id IS NOT NULL) AS attribution_begins
FROM sales GROUP BY store_id ORDER BY sales DESC;
```

### Risk 4 — MEDIUM: one promised card cannot be built from existing data
`returns` carries **no user column** (`init_db.ts:674`) — only `cash_session_id`. Returns
are audited (`'Return Processed'`), but the row itself does not say who took it, so
"Returns I processed" is not buildable as the plan claimed.
- Add a nullable `processed_by_id`, following the `attended_by_id` precedent.
- For history, fall back to `returns JOIN cash_sessions ON cash_session_id → opened_by_id`,
  which attributes any return taken at an open till.

### Risk 5 — MEDIUM: some existing shops may have a wrong or missing owner
The backfill (`init_db.ts:228`) is `UPDATE stores s SET owner_id = u.id FROM users u
WHERE s.owner_id IS NULL AND u.current_store_id = s.id AND u.role IN ('admin','superadmin')`.
Two ways that lands badly on a shop created before `owner_id` existed:
- **Several admins point at one store** → Postgres picks an arbitrary one, so a
  second admin may already be recorded as owner.
- **No admin currently points at the store** — likely for a multi-shop owner, since
  `users.current_store_id` holds only one value → `owner_id` stays `NULL`.

Hence the "`owner_id IS NULL` → every admin counts as owner" fallback in Step 0, so no
shop is locked out. **Audit before shipping, and correct by hand rather than guessing:**
```sql
SELECT s.id, s.name, s.created_at, s.owner_id, u.email AS owner_email,
       (SELECT COUNT(*) FROM users a
         WHERE a.current_store_id = s.id AND a.role = 'admin') AS admins_here
FROM stores s LEFT JOIN users u ON u.id = s.owner_id
WHERE s.owner_id IS NULL OR u.id IS NULL
   OR (SELECT COUNT(*) FROM users a WHERE a.current_store_id = s.id AND a.role = 'admin') > 1
ORDER BY s.created_at;
```

### Risk 6 — LOW/MEDIUM: an inventory-manager card would 402 on the entry tier
`/purchase-orders/reorder-suggestions` is gated on `MODULES.AUTO_REORDER`
(`purchase-orders.routes.ts:29`), which **Till (K149) does not include** — only Shop and
Branches do (`plans.ts:177,203`). So the "Needs reordering" card would fail on every
Till shop. Turned into an upsell rather than quietly reimplemented — see Value 4.

### Risk 7 — LOW: owner flag staleness. Non-issue.
`protect` caches the user row for 60s (`AUTH_USER_CACHE_TTL_MS`, default 60000). Both
store-switch paths already call `invalidateUserCache`, and `switchStore` itself checks
`owner_id = userId`. Worst case the flag is 60 seconds stale on a change that happens
roughly never.

### Risk 8 — NONE: no paywall regression
`/reports` is mounted with **no** `requireModule` (`api/index.ts:65`), deliberately — the
comment at the top of `reports.routes.ts` says gating these made the trial dishonest. The
scorecard inherits that, so no cashier meets a paywall where they previously met nothing.
Every paid tier has staff seats (Till 3, Shop 8, Branches unlimited), so this lands on
all of them.

### Risk 9 — LOW: offline figures under-report
A device computing "my sales" from its local cache only knows sales taken **on that
device**. `salepilot-desktop`'s own controller already has a comment about exactly this
trap. So: scorecard figures are server-computed only, with the cached copy shown stamped
"as of <time>" rather than silently.

---

## Part 6 — Where the value is

### Value 1 — It makes a promise the pricing page already makes
The Shop tier's feature list says *"Up to 8 staff logins, **each accountable on the
till**"* (`plans.ts:157`). `sales.attended_by_id` is captured on every sale today and is
used for exactly one thing: printing a name on a receipt. Accountability is sold and
billed; this is the screen that delivers it.

### Value 2 — The owner's half is the bigger prize, and it is nearly free
The same aggregation, grouped by cashier instead of filtered to one, gives the owner a
**per-cashier view**: takings, transaction count, average basket, **discount given**
(`sales.discount` + `attended_by_id`) and till variance (`cash_sessions.variance`,
already stored rather than recomputed). That is the report small retailers ask for first
and the app has nowhere to show it. One SQL shape, two audiences — so it should be built
as `groupBy=cashier` on the same endpoint, not as a second feature later.

### Value 3 — A shrinkage view, entirely from data already captured
`cash_sessions` stores `expected_cash`, `counted_cash` and `variance` from a **blind**
count; manager overrides are PIN-approved and audited by name. Put beside per-cashier
discounts and refunds, that is a real "who is worth a closer look" view. Owner-only,
no new capture, and nothing in the product surfaces it today.

### Value 4 — Turn Risk 6 into the upsell it should be
Rather than reimplementing reorder suggestions for free (which would hollow out a paid
module) or hiding the card, a Till-tier inventory manager sees the **count** of items
below their reorder point — that maths is `services/reorder.ts`, already free and
already on the stock screen — with the ranked suggestion list behind the existing
contextual-upsell paywall. An honest upsell at the moment of need, on a surface that
did not exist before.

### Value 5 — The range cap is a better product, not a workaround
Today / this shift / this week is what a cashier's own scorecard should show anyway.
It happens to make Risk 3 disappear.

### Value 6 — The toggles are a sales feature, not just a permission
"Choose what your staff can see" is a concrete answer to the objection that stops
owner-operators from ever creating a second login — *"I do not want my girl seeing my
profit."* Right now the honest answer is "staff see no reports at all"; after this it is
a screen the owner controls.

---

## Part 7 — What production actually says (audited 2026-12-10)

Read-only audit run against `salepilot_prod` on the GCP VM. Nine live shops, 21
non-superadmin logins, 23 sales. Small, so treat the volumes as indicative — but the
*structural* findings below do not depend on volume.

### The headline: owners are handing out `admin` because `staff` does not work

| login | role | shop | sales taken |
|---|---|---|---|
| kanyantapythias79@ | admin | Shopflex | 16 |
| nai@ | admin | Shopflex | 5 |
| **martha.staff@bcam.com** | **admin** | B’CAM PUB N GRILL | 2 |
| every other admin (8) | admin | — | 0 |
| **every `staff` login (9)** | staff | **none — no shop attached** | **0** |

Three people have ever sold. All three hold `admin`. One of them has the word
**staff in her own email address** and was given an admin account anyway.

Meanwhile all **9** `staff` logins have `current_store_id = NULL` — not attached to any
shop, never used — and they are plainly leftovers (a `cloudtestlabaccounts.com` Play
pre-launch tester, seeded `name.12345@gmail.com` addresses, the developer's own account).

**There are zero `inventory_manager` accounts in production. None has ever been created.**

So the feature is not "staff want better reports". It is: **the `staff` role is unusable
enough that a real shop minted an admin for a shop assistant** — handing her full
profit, margins, books, settings and team management. A blocked reports screen is a
plausible reason why. Fixing it is what makes the role safe to actually use.

### Risk-by-risk, against real data

| Risk | Audited result |
|---|---|
| **3** — unattributed back catalogue | **Dissolved.** 23/23 sales attributed, 100%. First sale 2026-11-19, which is after the `attended_by_id` migration — there is no legacy NULL history in production. I over-weighted this. |
| **5** — missing / wrong owner | **Clean.** 0 shops with no owner, 0 dangling, all 9 owners are admins and all 9 sit inside the shop they own. Step 0's derivation works for every live shop; keep the NULL fallback as insurance, but it will not fire today. |
| **4** — returns attribution | **Confirmed, and worse.** Only 1 of 3 returns carries a `cash_session_id`, so the fallback join covers a third. `processed_by_id` is needed. |
| **6** — reorder card 402s | **Confirmed, and bigger.** 8 of 9 shops are on `plan_basic` (Till): 5 trial, 3 past_due. Only 1 shop is on an active paid plan at all. **89% of shops lack AUTO_REORDER.** |
| **2 (value)** — per-cashier view | **Validated.** Shopflex has 2 distinct sellers across 21 sales; B’CAM has owner + Martha. There is something to compare on the busiest real shop today. |
| **owner vs admin** | **Live in 22% of shops.** 2 of 9 shops already have a second admin who is not the owner — and in B’CAM's case that second admin is a shop assistant. The distinction is not hypothetical. |

### A separate problem the audit exposed: nobody closes the till

Both cash sessions in production are still **`open`** — one since **2026-11-19**, three
weeks. `counted_cash`, `expected_cash` and `variance` are NULL on every row; no session
has ever been closed.

Consequences for this plan:
- Staff card 4 ("my till session — expected vs counted after close") would render
  permanently blank.
- **Value 3, the shrinkage view, has no data to stand on.** Built today it is an empty
  screen.

This is its own product bug, not a reporting one — if two shops open a drawer and never
close it, the close/Z-report flow is either hard to find or too heavy. Worth fixing
before anything is built on top of variance data.

### What this changes in the plan

1. **Build the staff scorecard. It has the evidence behind it** — a real shop routed
   around the role, and that is the problem worth solving.
2. **Build the owner's per-cashier view in the same step** (`groupBy=cashier`). It is
   validated by Shopflex, and it is what gives an owner the confidence to demote
   Martha from admin to staff.
3. **Defer the inventory-manager half.** Zero accounts exist, so every card in that
   table is a guess. Ship the catalogue and the endpoint so IM cards are a config
   change later, but do not build 13 cards for a role nobody has created. This drops
   Risk 6 out of scope entirely for now.
4. **Drop the till-session card and the shrinkage view from scope** until drawers are
   actually being closed. Raise the close flow as its own issue.
5. **Keep the staff range cap** — on product grounds now, not as a risk mitigation,
   since Risk 3 turned out to be empty.
6. **Risk 1 and Risk 2 are unchanged and still the two that matter.** Neither depends
   on data volume; both are structural.

---

## Scope notes

- Nothing here changes what `admin` or `superadmin` see.
- Nothing here changes the subscription tiers or module gates; the scorecard sits
  inside the existing plan gating for reports.
- The `role_report_cards` default is "absent", so a shop that never opens
  `/team/roles` behaves as described in the Default columns above.
- Phases 1–4 are the ask. Phase 5 (desktop) can be split off if you would rather
  ship web + Android first — say so and I will stop after Step 4 and Step 6's web
  and Android checks.


### Build log — Phase B1, web (2026-12-10)

Done. Files: `utils/reportCards.ts` (catalogue mirror + response types),
`components/dash-app/RoleScorecard.tsx`, `components/dash-app/ByCashierPanel.tsx`,
`components/team-app/RoleReportCards.tsx`; edits to `DashboardApp`,
`DashboardShell`, `BizSales`, `TeamRoles`, `TeamApp`, `standaloneApps.ts`,
`utils/rbac.ts`.

**Four things the plan did not foresee, all found by running it:**

1. **`canReadDashboard` needs TWO permission keys, not one.** The plan said
   branch on `reports:dashboard`. But `GET /reports/dashboard` is guarded on
   `inventory:manage` — a holdover from when it was an inventory report. Today
   every role holds both or neither, so they agree; a role given one without the
   other would have rendered the full dashboard and filled it with zeros from a
   403, which is failure #3 all over again. The helper now requires both, so the
   dashboard is only shown to someone who can load it.

2. **`GET /settings/role-reports` was gated on `settings:read`, which STAFF
   HOLD** — the till needs the currency, tax rate and receipt header. So a
   cashier could fetch the whole management surface. No money in it, but the
   only consumer is the admin-only Team app. Now `adminOnly`, with an assertion
   (`a cashier cannot even read the role configuration`). Suite: 40 → 41.

3. **`CONFIGURABLE_ROLES` dropped `inventory_manager`.** They hold both
   dashboard keys, so they get the full Business Dashboard and never see a
   scorecard — their switches moved nothing. A dead control is worse than no
   control. Their defaults stay in the catalogue; re-adding the role is a
   one-line change if they ever get a scorecard.

4. Two copy/layout bugs only the browser showed: the subtitle read "How your
   this week is going" (a noun-phrase label slotted into a sentence), and the
   switches wrapped under their labels instead of sitting at the right.

**Verified against local docker**, seeded shop with an owner, a second admin and
a cashier, five sales:

- Cashier `/dash`: own sales $1,130 over 3 transactions, 5 items, correct top
  items, payment mix (cash $830 / mobile money $100), $200 credit outstanding,
  Cooking Oil flagged low. Shop total is $2,325 — the cashier is shown their
  own, as intended.
- **`/dash/sales` renders the scorecard, not BizSales.** Risk 1 closed by
  observation, not by argument. Nav shows one item, brand reads "My Figures".
- **Direct API probe on the cashier's token:** `/reports/product-sales` 200 with
  no cost or profit key; `&sortBy=profit` returns byte-identical output (the
  re-sort works); `/reports/dashboard` 403; `/reports/by-cashier` 403;
  `/settings` carries no `roleReportCards`.
- Login payload carries `"isStoreOwner":true` for the owner.
- Owner `/dash/sales`: "Who took the money" lists Mary $1,130 (3 sales, $20
  discounted, 1 on credit), Demo Owner $910 ($50 discounted), Second Admin $285
  — summing to the $2,325 headline.

**Still open:** B4 cross-check (done — see the closing tally). Nothing committed.


### Build log — Phase B2, Android (2026-12-10)

Done, in `salepilot_mobile_v2`. New: `features/reports/domain/role_scorecard.dart`,
`features/reports/data/scorecard_repository.dart`,
`features/reports/application/scorecard_controller.dart`,
`features/reports/presentation/scorecard_page.dart`,
`features/reports/presentation/reports_home.dart`,
`test/role_scorecard_test.dart`. Edited: `app_router.dart`, `app_role.dart`,
`admin_shell_page.dart`, `reports_repository.dart`.

**The tab is relabelled, not removed.** The plan said role-filter
`_destinations`. Wrong call once the scorecard exists: the tab now leads
somewhere worth going, and taking it away would cost a cashier that. It reads
"My figures" for them and "Reports" for an owner. The list itself is never
filtered — `navigationShell.goBranch(index)` is positional, so dropping an
entry for one role would send that role to another role's branch. There is a
test for exactly that.

**The branch is a separate screen, not a flag inside `ReportsPage`.**
`ReportsHome` picks `ReportsPage` or `ScorecardPage` on
`AppRole.canReadDashboard` (the Dart mirror of the web's `canReadDashboard`).
Two screens that share no data: a single screen with the money conditionally
hidden is how a margin leaks — one widget on the wrong branch and it is on
somebody's phone. The route is unchanged, so deep links, the shell's tab index
and the restore-last-route logic all keep working.

**No offline recomputation, deliberately.** `ReportsRepository` can rebuild a
dashboard from cached sales when the phone drops; it can only do that because
an admin's cache holds every sale in the shop. A cashier's does not, and a
figure assembled on the phone from whatever happens to be cached is one nobody
can reconcile against the drawer. `ScorecardRepository` serves the last answer
the server gave, stamped — "No connection, so these are as of 20 minutes ago".

**The 403 is still translated** even though `ReportsHome` should mean nobody
reaches it: `"Forbidden: requires permission inventory:manage"` was being
rendered to shopkeepers in a red box, and a routing mistake must not bring it
back.

**Verified:**

- `test/role_scorecard_test.dart` 19/19; full suite **461/461**; `dart analyze lib`
  clean for every file touched (6 pre-existing infos elsewhere).
- **Live payload checked against the Dart model, key by key**, with a cashier's
  token on local docker: `mySales.revenue`, `myTransactions.{transactions,units}`,
  `myBasket.averageBasket`, `myTopItems[].{name,units}`,
  `myPaymentMix[].{method,amount,count}`, `myCreditGiven.{sales,outstanding}`,
  `myReturns.{returns,refunded}`, `storeTakings.{revenue,transactions}`,
  `lowStock.{count,outOfStock,items[].{name,stock,threshold}}` — all present, all
  parsed, and a regex over the whole body finds no `cost`, `profit`, `margin` or
  `cogs` key.
- Tests pin the parts that break silently: a card listed in `metrics` but absent
  from `cards` is NOT shown (an owner withdrawing a card must take effect on an
  old build), an unknown future card key is inert rather than fatal, pg numerics
  arriving as strings still parse, and a zero prior period gives no percentage
  rather than a 100% rise.

**Not run on a device or emulator.** Widget behaviour is covered by the model
and label tests, not by a screenshot.


### Build log — Phase B3, Windows (2026-12-10)

Done, in `salepilot-desktop`. New: `data/models/role_scorecard.dart` (a copy of
the phone's model, deliberately identical), `features/dashboard/
scorecard_controller.dart`, `features/dashboard/scorecard_screen.dart`,
`test/role_scorecard_test.dart`. Edited: `data/models/user.dart`,
`core/app_prefs.dart`, `features/dashboard/dashboard_controller.dart`,
`features/dashboard/dashboard_screen.dart`, `features/pos/pos_screen.dart`.

**Correction to this plan's own premise.** B3 was written as "gate the profit
figures in dashboard_controller.dart", on the assumption Windows had a live
leak. It does not, because **`DashboardScreen` is not wired into navigation at
all** — `lib/app.dart` routes only to the login, the till and the stockroom,
and nothing anywhere constructs `DashboardScreen`. It is leftover code. So the
exposure was latent, not live: no cashier can open that screen today.

It was still worth gating, and the gate is real. Unlike the web and the phone,
this app COMPUTES its dashboard from the local database: revenue, profit,
`marginPct`, inventory value. `/reports/dashboard` refusing a cashier does not
stop it — `remoteDashboardTotalsProvider` swallows the 403 and the screen falls
back to local figures silently. Anyone wiring that screen up later would have
shipped the shop's margins to the till, and nothing in the Dart would have
objected. The check now sits at the top of `build`, before any of it.

**The scorecard is reachable, and that part is new value.** It is in the till's
Account menu as **"My figures"**, shown only to roles without
`canReadDashboard`. Not to an admin: `/reports/scorecard` grants an admin no
cards at all (verified — `cards: []`), because an admin's figures screen is the
web dashboard. Offering them the item would open an empty page.

**Nothing on that screen is computed locally, deliberately.** This terminal
knows its own sales, not the ones rung up on the web till, another counter or
the online shop — and a local sale row carries `attendedBy` (a NAME, for the
receipt) but no cashier id, so there is nothing reliable to scope by. The
screen shows the server's answer, or the last one it gave, stamped: "No
connection, so these are as of 20 minutes ago." A till is offline often enough
that this matters, and an unlabelled stale figure next to the cash in the
drawer is worse than no figure.

`AppPrefs` gained a two-method raw string cache for that, kept deliberately
tiny — anything that grows belongs in the drift DB.

**Verified:** `test/role_scorecard_test.dart` 17/17; `dart analyze lib` clean
across the whole app. The tests pin deny-by-default on an unknown role (getting
that backwards puts the shop's margins on a stranger's screen), that a cashier
still rings sales and sees stock (the gate is about money, not the job), that a
card in `metrics` but absent from `cards` is not shown, and that `profit` and
`cost` keys in a payload are simply never read.

**Not run as a Windows build.** Widget behaviour is covered by model, role and
label tests, not by a screenshot.


### Closing tally (2026-12-10)

| suite | result |
|---|---|
| `s-back` `test:scorecard` (new) | **41/41** |
| `s-back` regression x8 | 172/172 |
| `salepilot_mobile_v2` `role_scorecard_test` (new) | **19/19** |
| `salepilot_mobile_v2` full suite | **461/461** |
| `salepilot-desktop` `role_scorecard_test` (new) | **17/17** |
| `salepilot-desktop` full suite | **429/429** |
| web + backend `tsc --noEmit` | clean |
| `dart analyze lib` x2 | clean for every file touched |

One definition of who may see the shop's money, mirrored in four places and
enforced in one:

| | key | effect for `staff` |
|---|---|---|
| server | `reports:dashboard` + route guards | 403 on `/reports/dashboard`, `/reports/by-cashier`; cost and profit stripped from `/reports/product-sales` |
| web | `canReadDashboard` (utils/rbac.ts) | `/dash` and `/dash/sales` render RoleScorecard |
| phone | `AppRoleX.canReadDashboard` | `/reports` renders ScorecardPage; tab reads "My figures" |
| Windows | `AppUser.canReadDashboard` | DashboardScreen refuses; "My figures" in the till menu |

**Nothing is committed in any of the four repos, and nothing is deployed.**
Deployment order matters: A1 (the `/reports/product-sales` strip) and the
`adminOnly` read guard must ship BEFORE the web build that opens `/dash` to
staff. They are in the same backend change, so a backend-then-clients
deployment is enough.

**Not done, and deliberately:** the inventory-manager cards (they hold both
dashboard keys, so they see the full dashboard and no scorecard), the
till-session card and the shrinkage view (no drawer has ever been closed in
production), and device/emulator runs of either Flutter app.
