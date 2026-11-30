# SalePilot — Modular Packaging Plan (superseded)

> **Superseded. Do not build from this document.**
> The current pricing and packaging is **[PRICING.md](PRICING.md)**.

This file described a **core + à-la-carte add-on modules + presets** model: a cheap mandatory Core POS, around
eleven separately-priced modules the customer toggled on and off, and a configurator with a live running total
that sold against "all-in-one POS systems you overspend on".

It was retired in two steps:

1. **Add-ons came off sale.** Per-feature pricing turned out to sell against itself. The modules that mattered
   most were the ones a new shop needed before it had felt any value at all — importing its catalogue,
   accepting mobile money, adding a cashier — so every gate landed as a penalty at exactly the wrong moment,
   and the configurator asked a shopkeeper to make eleven decisions before they could ring up a sale.
   Packaging moved to paid-only tiers that each included every feature and differed on **capacity** (shops,
   staff logins, products, AI).
2. **Capacity-only tiering was replaced by value tiering.** A ladder resting entirely on caps gave a
   shopkeeper nothing to want: the 500-product cap punished SKU-heavy trades rather than richer ones, and the
   shops cap double-charged an owner who already paid a subscription per shop. The tiers are now built out of
   jobs a shopkeeper can name — keeping the books, chasing money owed, knowing what to reorder, reaching a
   customer by SMS — with staff logins as the only remaining capacity dial.

What survived from this document, and is still true:

- **Entitlements as a second axis alongside RBAC.** A route is permitted only if the role allows it *and* the
  store's plan entitles it. Implemented as `requireModule` / `ensureModule`.
- **402 for "not entitled", 403 for "role forbidden".** Still the contract, now split three ways
  (`SUBSCRIPTION_REQUIRED`, `PLAN_LIMIT`, `FEATURE_NOT_IN_PLAN`) — see PRICING.md section 5.
- **Enforce on the server, hide in the client.** Hiding a tile was never protection.
- **A capability catalogue as data, not scattered `if`s.** It lives in `catalog_modules` / `catalog_plans`,
  seeded from the one tier table in `s-back/src/services/plans.ts`.
- **Downgrading must never delete data.** Losing a capability makes its screens unreachable; the rows stay.

What did not survive: per-module prices, the "build your plan" configurator, the competitor-savings framing,
seats/products/locations as purchasable dials, and the Starter / Growth / Full presets.
