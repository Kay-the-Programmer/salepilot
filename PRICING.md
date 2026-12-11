# SalePilot — Pricing & Plans

**Status:** Proposal, ready to act on. Supersedes `MODULAR_PACKAGING_PLAN.md` (à-la-carte add-ons) and the
"paid-only capacity tiers" model that replaced it.
**Market:** Zambia first. Prices in **ZMW (K)**, charged **per shop, per month**.
**Canonical tier table in code:** `s-back/src/services/plans.ts`. Everything else mirrors it.

---

## 0. Revision — 2026-12-10

Re-cut so that **every tier is a job a shopkeeper can name, every bullet is something that is built
and enforced, and the price follows the value rather than the feature count.**

| | Was | Now | Why |
|---|---|---|---|
| Till | K149 | **K149** | Unchanged. It undercuts the cheapest credible local rival (K180) and the three-device freedom is worth ~K400 locally. Say that on the card. |
| Shop | K399 | **K399** | Price unchanged, **value raised**: rooms and guest ordering moved down into it. A guesthouse or a bar is a Shop-sized business and should not have been pushed to the top tier for one capability. |
| Branches | K549 | **K599** | It now delivers the cross-shop console, which exists and was being given away unadvertised. The old price was set when the tier's only real difference was unlimited logins. |

Three things were wrong, and all three were about **promises not matching what the code does**:

1. **The top tier's headline was undeliverable on paper and delivered in practice.** "For shops you
   own but are not standing in" with no console named. The console was built. Fixed both ends: it is
   advertised and it is gated.
2. **The customer-ordering channel was free.** QR codes on tables, a menu on the guest's phone, the
   order arriving at the till — that is a sales channel that takes orders when no staff member is
   standing there. It was ungated on every tier. Now `guest_ordering`, from Shop up.
3. **Rooms were gated on the wrong axis.** A six-room guesthouse was forced to the top tier because
   `lodge` sat on Branches, when what it needed had nothing to do with branch count. Moved to Shop.

**The rule applied to every bullet:** if `requireModule` or a seat check does not enforce it, it does
not appear on a card. Removed on that basis: nothing — the old lists were honest about what was
built. Added on that basis: the cross-shop console, guest ordering, rooms at Shop, and role
scorecards, all of which ship today.

### Where the ladder now steps

- **Till → Shop (+K250)** buys *money*: who owes you, your books, what to reorder — and *guests*:
  tables, menus and rooms.
- **Shop → Branches (+K200)** buys *distance*: every shop on one screen, and a login for everyone
  who runs one.

Each step is a different job rather than a bigger number, which is what makes the step easy to
explain and hard to argue with.

### Not changed, and deliberately

- **Till stays at K149.** Value says it is underpriced — a local rival is K180 plus about K200 per
  extra PC, so the same shop pays ~K380 elsewhere. But at this stage volume and trust matter more
  than ARPU, and the earlier note stands: raise it after the first 50 paying shops.
- **No percentage-of-sales pricing.** It matches value best and shopkeepers hate it. Not worth the
  friction.

---

## 1. The shape of the pricing

Three paid tiers. A 14-day trial with everything unlocked, then you pay. No free tier.

> The trial was **3 days** in every deployed environment (the code default said 7; `TRIAL_DAYS=3` overrode
> it everywhere). That is changed here — see the trial-length row in section 3.

| | **Till** | **Shop** ⭐ | **Branches** |
|---|---|---|---|
| Plan id (unchanged) | `plan_basic` | `plan_pro` | `plan_enterprise` |
| **Price** | **K149 / shop / month** | **K399 / shop / month** | **K599 / shop / month** |
| Yearly (20% off) | K1,430 / yr | K3,830 / yr | K5,750 / yr |
| Who it is for | One counter, one till. Tuck shop, salon, bottle store, takeaway, boutique. | A shop with staff on shifts and money owed to it. Mini-mart, hardware, pharmacy, restaurant, bar. | Someone who owns shops they are not standing in. |
| Staff logins (owner included) | **3** | **8** | **Unlimited** |
| Products | Unlimited | Unlimited | Unlimited |
| Shops | As many as you like — each shop is its own subscription | ← | ← |
| Ask SalePilot (AI) questions | 100 / month | 1,000 / month | 5,000 / month |
| **The books** | — | ✓ | ✓ |
| **Invoices & money owed** | — | ✓ | ✓ |
| **Buying suggestions** | — | ✓ | ✓ |
| **SMS to customers** | — | ✓ | ✓ |
| **Rooms & bookings** (lodge / guesthouse) | — | — | ✓ |
| Support | Email | Priority (WhatsApp) | Priority + we set the shop up with you |

Annual billing is 20% off (`ANNUAL_DISCOUNT_PERCENT`). Grace after expiry is 3 days (`SUBSCRIPTION_GRACE_DAYS`)
— a till must not die mid-trading-day over a mobile-money payment that has not cleared.

### What the step up actually buys

Each paid capability is here because it does a job the shopkeeper can name, not because it was easy to
switch off.

**Till → Shop.** Four jobs:

1. **"I need to know what my staff did on the till."** 3 logins becomes 8. Every sale, refund, discount and
   cash-up is already attributed to the person who was on the till; a shop running two or three shifts needs
   a login per person for that to mean anything. A shop with 8 people on the register is a bigger shop — this
   is the one capacity dial that genuinely tracks size.
2. **"I want to stop paying someone to write up my books."** The Accounting Hub: double-entry ledger, manual
   journals, chart of accounts, supplier bills on account, recurring costs, statements, cash flow, a VAT
   return, and a period lock so last month cannot be quietly edited. Locally this is sold as a separate
   product at several hundred Kwacha a month on top of a POS — it is the most under-priced thing SalePilot
   currently gives away.
3. **"The contractor owes me and I can't remember how much."** Quotations, invoices, customer accounts with
   credit limits, and statements of what is outstanding. A hardware shop or a supplier to schools and NGOs
   lives on this. A cash-only tuck shop never opens the screen.
4. **"I keep running out of the things that actually sell."** Reorder suggestions off real reorder rules and
   sales velocity, grouped into draft purchase orders per supplier. Plus SMS, so a customer can be told their
   account is due or their order is in.

**Shop → Branches.** One job: *"I own shops I am not standing in."* No ceiling on logins, so a branch manager
and every member of their team gets their own, the biggest AI allowance, and we sit with the owner to get the
shops set up. Note the honest gap in §4: the cross-shop console is not built yet, so Branches is **not**
marketed on it today.

---

## 2. What is deliberately NOT gated

Gating any of this would break the thing a shopkeeper bought SalePilot to do — ring up a sale and know where
the money went. Every one of these is on **Till** at K149:

| Included on every tier | Why it can never be a paid extra |
|---|---|
| **The till**: two-tap checkout, split payments, held sales, refunds, receipts (print, Bluetooth, WhatsApp) | This is the product. A POS you cannot sell on is not a cheap POS. |
| **Working when the network drops** | The single most-cited reason a Zambian shop keeps a cash box as backup. Sales queue offline and sync with idempotency keys. Charging for it would be charging for Zambia. |
| **Unlimited products**, bulk import, barcodes, stock takes | The old 500-product cap punished the *shape* of a business, not its size: a hardware shop has 3,000 SKUs on day one and may turn over less than a grocery with 300. Worse, it bit during onboarding — the moment before any value has been felt. Abolished. |
| **Knowing your true margin**: cost price, COGS, gross profit, dead stock, the sales dashboard | If a shopkeeper cannot see real profit, they cannot tell whether SalePilot is worth K149. Gating the one number that proves the value makes the trial dishonest. |
| **Till sessions, blind cash counts, X/Z reports, manager PIN overrides, the activity log** | Loss prevention and accountability. Selling safety to the shops least able to absorb a loss is indefensible. |
| **Suppliers, purchase orders, goods received** | Buying stock is half of retail. The *suggestions* are paid; raising and receiving an order by hand is not. |
| **Customers, loyalty, store credit, the WhatsApp inbox** | WhatsApp is how Zambian shops already talk to customers. It is also unsellable as-is: connecting it needs Meta dashboard work a one-till shop cannot do alone, so charging for it would sell support calls. |
| **Mobile money at the counter** (Airtel / MTN via the shop's own Lenco account) | Charging a shop for the ability to be paid is the worst possible gate. It was a paid add-on once. It should never be again. |
| **Restaurant and bar mode**: menu, tables, open bills, made-to-order items | A bar's open bill *is* ringing up a sale. We do not charge extra for being a restaurant — hospitality shops arrive at Shop naturally, through waiter logins and the books. |
| **Selling a room night at the till** — if a lodge puts "Standard Room" in its catalogue and rings it up by hand, that is an ordinary sale on any tier | Same reason as the row above. What is paid for is the *booking layer*, not the charge. See the next row. |
| **Tax handling**: tax classes, tax-inclusive pricing, VAT rate | Compliance is not a luxury. (The *VAT return itself* sits in the books — that is reporting, not ringing up a sale.) |
| **Every app, on every device** — web, Windows till, Android till | Charging per device is what the local competition does (about K200 per extra PC). Not charging is a selling point. |

---

## 3. Honest read on the tiers we had

### Gates that were right

- **Staff logins.** The one capacity dial that genuinely tracks how big a business is. Kept, and widened: Till
  goes from "owner + 1" to **3 logins**, because "owner + one cashier" made the receipt's *attended by*, the
  till sessions and the manager overrides useless for a shop running two shifts — and a shop at exactly 2
  will share a login rather than pay 2.5× for a third.
- **Lapsed means locked.** No free tier behind the trial, and a 3-day grace. Correct, and tested.
- **Billing stays reachable from inside the lock.** A locked shop can still read the plans, see
  notifications, load its session and switch business. Without this a shop can never pay its way back in.
- **Rooms and bookings (`lodge`), on Branches.** This is the first vertical feature with a gate, and it needs
  the argument stated because the row above it in section 2 says we do not charge extra for being a
  restaurant. The difference is what is actually being sold. A bar's open bill is a parked cart: it *is*
  ringing up a sale, so gating it would gate the till. A lodge's booking layer is not — it is availability
  across dates, a room that is never let twice, and a stay that is committed days before any money moves.
  That is a job a lodge owner can name, which is the test this whole ladder is built on. Charging the room
  itself is still free: a lodge that puts "Standard Room" in its catalogue and rings it up by hand gets an
  ordinary sale on Till, with revenue and tax and a receipt, exactly like any other shop.

  **Open question.** Branches is sold as *"for shops you own but are not standing in"*, which is a different
  axis from lodging — a six-room guesthouse would move from K149 to K549 for a reason the tier's own copy
  does not explain. Watch the first lodges: if they stall at Shop, `lodge` belongs on `plan_pro`, and that is
  one line in `s-back/src/services/plans.ts` plus its mirror in `utils/entitlements.ts`.

### Gates that were wrong

- **The 500-product cap on Basic.** The single worst gate in the product. It fired during catalogue import —
  before any value had been felt — and it punished SKU-heavy verticals (hardware, pharmacy, spares) that are
  not necessarily richer. It forced a K99 → K249 upgrade for a reason the shopkeeper experiences as a
  penalty, which is exactly how you train someone to churn. **Abolished.** The enforcement code stays as a
  no-op (`products: -1`), so a Super Admin can reinstate a cap per plan without a deploy if abuse appears.
- **The shops cap — this one was double-charging.** Billing is already **per store**: every shop gets its own
  trial, its own renewal and its own Lenco charge (`stores.subscription_plan`, and the renewal sweep in
  `subscription.service`). On top of that, a second shop was refused unless the owner was on the K599 tier.
  So a two-shop owner paid the top price *and then paid again per shop*. **Abolished.** Multi-shop revenue is
  already N× — that is the right model, and it needed no cap to collect it.
- **"Unlimited AI".** An open-ended Gemini allowance on a fixed monthly price is a cash leak with no ceiling.
  Capped at 5,000/month on Branches — generous enough that no real shop notices, bounded enough that one
  scripted client cannot run up the bill. Till goes 50 → 100, because 50 was a tease rather than a feature.
- **"Every feature in every tier."** Honest, and briefly necessary after the add-on retreat, but it left the
  ladder resting entirely on arbitrary caps — the thing the founder is right to be unhappy about. A price
  ladder has to be built out of jobs.

### Things we were giving away that people pay for elsewhere

| Given away free today | What it is worth locally |
|---|---|
| **Full double-entry accounting** — ledger, journals, P&L, cash flow, VAT return, supplier bills, period lock | A local vendor sells POS at about K180/mo and POS **+ accounting** from about K830/mo. Accounting is the biggest single piece of value in SalePilot and it was bundled into a K99 plan. → **Shop** |
| **Quotations, invoices, customer accounts, statements** | The reason a hardware shop or an NGO supplier buys software at all. → **Shop** |
| **Reorder suggestions** | Was already a paid add-on (`auto_reorder`, K80) before the pivot made it free. → **Shop** |
| **SMS to customers** | Costs us real money per message, and was priced at K90. Giving it away unmetered is a direct cash leak. → **Shop** (and it still needs a per-message allowance — see §4) |

### Priced wrong for the market

Zambian POS vendors, late 2026: cheapest credible monthly around **K180**; mainstream POS **K300–K500/mo**
plus about **K200 per extra PC**; POS + accounting from about **K830/mo**; Odoo around **K550/mo per user**;
one vendor rents hardware at K150–400 **per week**. A freemium mobile POS starts premium features near K120.

- **Basic at K99 was underpriced and read as unserious.** It sat below the cheapest credible local rival for
  software a shop runs all of its money through, and it set a mental anchor that made every later price feel
  like a rise. **K149** still undercuts the market's cheapest while sounding like a real product. And for the
  600-SKU shop that the product cap used to force onto K249, this is a **price cut**.
- **Pro at K249 was underpriced for what it contains.** With the books and receivables now named and
  supported, **K399** still comes in at under half the local POS-plus-accounting bundle while beating
  mainstream POS on scope. It is a 60% rise on paper and a fair price in reality.
- **Enterprise at K599 was wrong in kind, not in amount.** The word "Enterprise" tells a two-branch grocer in
  Kabwata to go away. Renamed **Branches**, repriced to **K549/shop**, and sold on the one thing that
  customer actually needs: no ceiling on logins and help getting set up.
- **Per-device pricing is the gap to attack.** The local norm is about K200 per extra PC. SalePilot runs on
  web, Windows and Android for one price. Say it on the pricing page.

### Founder decisions I have taken a view on

| Decision | My call | The trade-off |
|---|---|---|
| Till price | **K149** | K199 would land nearer the mainstream and probably convert about as well, since the real barrier at this size is trust, not K50. K149 buys a clean "under K150" headline and undercuts the cheapest local rival. Raise it after the first 50 paying shops, not before. |
| Trial length | **14 days, up from 3** | The code said 7, but **every env file set `TRIAL_DAYS=3`**, so the trial a real shop actually got was three days. That is not enough to import a catalogue, train a cashier and trade through one weekly cycle — the paywall arrived before anything had been felt. 14 delays first cash by under two weeks and costs nothing but a trial store. Changed in `.env`, `.env.example` and `.env.production.example` as well as the code default; `TRIAL_DAYS=3` reverts it. |
| Third tier at all | **Keep Branches** | Its enforced difference from Shop is unlimited logins, the AI allowance and support. That is thinner than a top tier should be until the cross-shop console ships (§4). Two tiers would be more honest today; three gives a top anchor and a place to put the console. Reconsider if Branches does not sell. |
| Volume discount for shops 2+ | **Not built. Recommended next.** | Every shop paying full price is simple and already works, but a five-branch owner paying 5 × K549 will negotiate. "Shops 2 and up are 30% off" is the right answer; it needs a computed charge in `initiatePayment` and the renewal sweep, which is billing-correctness work and should not be rushed in alongside a re-tiering. |
| Grandfathering existing payers | **Check before deploying this.** | Plan prices live in `catalog_plans` and the renewal sweep charges the *current* plan price, so publishing these prices silently raises the next bill of anyone already paying. If there are paying stores, snapshot the agreed price on the store at checkout and have the renewal charge that. If there are none (pre-launch), deploy and move on. |

---

## 4. Known gaps — do not sell these yet

- ~~**The cross-shop console does not exist.**~~ **Corrected 2026-12-10: it does, and it had for some
  time.** `GET /stores/mine/summary` returns every shop's net revenue, its previous period, its daily
  trend, transaction count, stock value, low-stock count and customer count — plus the consolidated
  `totals` across all of them — and `MultiStoreApp.tsx` renders it. This note was the reason the top
  tier was sold on "unlimited logins and support" while the thing it is actually for sat unadvertised
  and ungated. **Now gated behind `multi_shop` and leading the Branches feature list.**
- **No SMS allowance — still open, and now the biggest unpriced cost.** `/sms/send` is behind the Shop
  tier, but messages are unmetered: a shop on Shop can send unlimited SMS at our cost. Unlike the AI
  meter, there is no ceiling at all. Next: a monthly bundle per tier plus top-ups.
- **No online storefront on this server.** The storefront lives outside `s-back` and its tile is not in the
  launcher, so there is nothing to price and nothing to enforce. Left out of the tiers entirely.
- **No ZRA Smart Invoice support.** Competitors advertise certification, and compliance is one of the few
  things a Zambian business will pay for without being persuaded. This is the highest-value thing missing
  from the price list.
- **Marketing / Facebook Suite stays off sale** behind the existing coming-soon flag, as before.

---

## 5. How this is enforced

One table, mirrored outwards. Nothing re-states a price or a capacity by hand.

```
s-back/src/services/plans.ts           <- THE tier table: price, copy, capacity, capabilities
   |- services/plan-limits.ts             capacity per tier (seats / products / shops / AI)
   |- services/plan-modules.ts            capabilities per tier + trial and grace lengths
   |- services/catalog.service.ts         seeds & repairs catalog_plans / catalog_modules
   \- services/subscription.service.ts    fallback plans for the pricing API

salepilot/utils/entitlements.ts            <- web mirror (meters, disabled buttons, locked tiles)
salepilot_mobile_v2/.../plan_limits.dart   <- Android mirror
```

The **server is authoritative**. Clients mirror the table only so a button can be greyed out before the round
trip; nothing is trusted from the client.

Three kinds of 402, so the UI can respond differently, plus 403 for role:

| Code | HTTP | Means | What the shopkeeper sees |
|---|---|---|---|
| `SUBSCRIPTION_REQUIRED` | 402 | Trial or subscription lapsed past grace | Full-screen lock, one button to billing |
| `PLAN_LIMIT` | 402 | Paid up, but at a ceiling (logins) | Soft nudge: what ran out, and that a bigger plan raises it |
| `FEATURE_NOT_IN_PLAN` | 402 | Paid up, but this capability is on a higher tier | Soft nudge naming the capability and the tier that includes it |
| — | 403 | Role forbids it (RBAC) | A permissions error, not an upsell |

A `FEATURE_NOT_IN_PLAN` on a plain `GET` is never shown: the app fetches the ledger at start-up for everyone,
and a tier boundary must not throw a modal in a shopkeeper's face at login. Only an action they took gets a
nudge.

Entitlement follows the money, not a cached column:

```
entitled(store, capability) =
      explicit Super Admin grant        (store_settings.enabled_modules - hand one feature to one shop)
   OR capability is core                (everything in section 2)
   OR (paid up AND on trial)            (the trial unlocks everything, so they can taste it)
   OR (paid up AND the tier includes it)
```

`enabled_modules` is only written at checkout and cleared on a lapse, so it is treated as a grant on top —
never as the source of truth. A shop that has paid must never go half-working because a column drifted.

### Where the gates sit

| Capability | Server-enforced at | Tier |
|---|---|---|
| `books` | `/accounting/*` (ledger, journals, accounts, supplier bills, statements, VAT return, takings, health, period lock), `/recurring-expenses` | Shop |
| `receivables` | `/sales-documents/*` | Shop |
| `auto_reorder` | `/purchase-orders/reorder-suggestions` | Shop |
| `sms_messaging` | `/sms/send` | Shop |
| `ai_assistant` | `/ai/*` — metered per tier, not gated | All |
| seats | `POST /users` | 3 / 8 / unlimited |
| `multi_shop` | *nothing yet — see section 4* | Branches |
| `lodge` | `/lodge/*` (rooms, availability, bookings, check-in/out, room revenue) — one `requireModule` on the router | Branches |

`/expenses` stays ungated: recording what the shop spent is cash hygiene, not accounting.
`/accounting/summary` likewise. The reports that used to sit behind `advanced_reports` — product sales,
personal-use adjustments — are now core, because they are how a shopkeeper sees their true margin.

### Retired

`unlimited_products`, `team_members`, `quick_import`, `whatsapp_messaging`, `payment_gateway`,
`advanced_reports` and `social_marketing` are no longer capabilities anyone can buy or lose. Their rows are
retired in the catalogue by a one-time correction (`value_tiers_v1`) rather than deleted, so an
already-seeded database stops offering them and a Super Admin's own edits are left alone.

---

## 6. Migration

1. **Check for paying stores first.** `SELECT id, subscription_plan, subscription_status FROM stores WHERE
   subscription_status = 'active'`. If any exist, grandfather them (section 3) before publishing the new
   prices.
2. Deploy the server. `ensureCatalogSeeded` applies `value_tiers_v1` on boot: it rewrites the three tiers'
   names, prices, copy, capacity and capability sets, and retires the dead module rows.
3. Plan **ids are unchanged** (`plan_basic` / `plan_pro` / `plan_enterprise`), so every existing store row,
   payment record and Super Admin screen keeps working. Only the names, prices and what each tier includes
   move.
4. Nobody loses a feature mid-cycle: existing stores keep whatever `enabled_modules` grant they hold, and the
   tier check only ever adds to it.
