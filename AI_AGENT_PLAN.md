# SalePilot AI — the autonomous agent

**Status:** proposal, nothing built
**Written:** 2026-12-10
**Decision it asks for:** build, shelve, or build a cut-down version

---

## 0. The two surfaces (settled)

| Surface | What it is | Where it lives |
|---|---|---|
| **Insights** | The deterministic agent. 31 actions, SQL-backed, byte-identical answers, no model. | `s-back/src/services/agent/`, `/api/agent` |
| **SalePilot AI** | The model. Open questions, generation, and — this document — autonomous work. | `s-back/src/controllers/ai.controller.ts`, `/api/ai` |

Insights answers *what is true*. SalePilot AI *decides and acts*. They are not competitors and the
split should be visible in the UI, not just the code.

---

## 1. The honest answer on "as good as ChatGPT"

You cannot build that, and you should not try. ChatGPT, Claude and Gemini are foundation models
costing billions to train. Nothing in this plan changes that.

What you **can** build is an agent that beats all three *at running a Zambian shop*, for one reason:

> They have the reasoning. You have the data, the tools and the right to act.

ChatGPT cannot see that SKU-212's supplier price rose 14% in October while the shelf price never
moved. It cannot send the WhatsApp that collects an overdue invoice. It cannot write a purchase
order. You can do all three today — the plumbing already exists. The agent is a **frontier model
wearing your tool belt**, and that is a genuinely defensible product.

Anyone who sells you "our own AI model" at this scale is selling a wrapper. Sell the wrapper
honestly: the tools and the data are the moat.

---

## 2. Why this is cheaper to build than it looks

Three things that usually take months already exist and are directly reusable:

1. **The tool belt.** The 31 Insights actions are already typed, permissioned, parameterised and
   store-scoped. Each becomes a model-callable tool for free. `registry.ts:catalogueFor()` already
   emits exactly the shape a tool schema needs.
2. **The safety model.** `runner.ts` already does `resolve → gate → plan → confirm → apply`, with
   the plan hashed so what gets applied is what was shown. An agent that proposes a price change
   inherits that unchanged. **This is the hard part of agent safety and it is done.**
3. **The hands.** WhatsApp send (`whatsapp.service.ts`), campaigns, poster generation, PO drafting
   and invoicing are all live. The agent needs no new outbound channel.

What is genuinely missing is the **loop** — multi-step tool calling with grounded context — and
**scheduling**.

---

## 3. Unit economics

### Inputs

| Input | Value | Confidence |
|---|---|---|
| ZMW/USD | ~19 | Medium. The kwacha rallied hard through 2026 (18.07 in June, a 34-month high). Volatile — re-check before committing. |
| Till / Shop / Branches | K149 / K399 / K549 | Certain (`plans.ts`) |
| In USD | ~$7.84 / ~$21.00 / ~$28.90 | Follows the FX above |
| Gemini 3 Flash input | ~$0.50 / M tokens | High |
| Gemini 3 Flash output | ~$3.00 / M tokens | **Low** — published snapshots ranged $1.50–$4.50. Verify. |

### Cost of one autonomous run

A real agentic run is 4–8 tool calls, with results accumulating in context:

```
system prompt + 31 tool schemas      ~4,000 tokens
business context                     ~2,000
5 tool results, accumulating        ~39,000  (the loop re-sends history)
                                    ────────
input total                         ~45,000  × $0.50/M = $0.0225
output (reasoning + the write-up)    ~3,000  × $3.00/M = $0.0090
                                              ─────────
                                              ≈ $0.031  ≈ K0.59
```

**About 3 US cents, or 60 ngwee, per autonomous run.** Context caching on the static prefix
(prompt + tool schemas) should take this to ~2¢.

### The finding that changes the design

| Mode | Runs/store/month | Cost/store/month | % of Branches revenue |
|---|---|---|---|
| Nightly "night manager" | 30 | **$0.93** | 3% |
| Three times daily | 90 | $2.79 | 10% |
| Current allowance, if every request were agentic | 5,000 | **$155** | **536%** |

**Autonomy is cheap. Unbounded chat is what bankrupts you.** A scheduled agent runs on a timetable
you control; a chat box runs on the customer's patience. This inverts the usual intuition and it is
the single most important number in this document.

It also means the **existing allowances are already mispriced**. At Branches, 5,000 simple chat
calls at ~$0.004 each is $20 against $28.90 of revenue — 69% of the subscription spent on tokens
before hosting, support or payment fees. That is a live problem independent of this project.

> **Action regardless of whether you build the agent:** re-cut the `aiRequests` allowances. 5,000 is
> not defensible at K549.

---

## 4. What the agent should do

Ranked by whether it makes money, which is the only ranking that matters.

### Tier 1 — recovers cash, attributable to the kwacha

**1. The debt chaser** ← *build this first*
Reads `finance.overdue_invoices` and `finance.receivables`, decides who to chase and in what order
(size × age × relationship), drafts a WhatsApp in the owner's voice, sends on approval, watches for
payment, escalates or stops. Reports: *"chased 14, recovered K12,400."*

Why first: direct, attributable, uses only existing plumbing, and the value statement writes itself.
Receivables in a Zambian retail SME are routinely 10–20% of monthly turnover. Recovering a fifth of
that dwarfs any subscription.

**2. Margin repair**
Cross-references supplier cost history against shelf prices, finds every item whose margin eroded or
inverted, proposes a corrected price list with the reasoning per line, applies on approval through
the existing plan/confirm gate. Reports: *"K3,100/month of margin restored."*

Insights can already *flag* a below-cost item. It cannot decide what the new price should be —
that needs judgement about elasticity, competitors and what the customer will tolerate.

**3. Dead stock liquidator**
Finds capital stuck on shelves, proposes markdowns or bundles, writes the WhatsApp blast and the
poster (both already built), measures what cleared. Reports: *"released K8,900 of stuck capital."*

### Tier 2 — prevents loss

**4. Stockout preventer.** Forecasts from sales velocity + seasonality + lead time, drafts the PO.
Value is real but estimated, not measured — sell it as insurance, not as recovered cash.

**5. The shrinkage investigator.** This is the one that will sell on word of mouth. Insights reports
a cash variance. The agent *investigates*: correlates variances with shifts, voids, discounts,
refunds and the manager-override log, then writes a case file a human can act on. Catching one
cashier paying for years of subscription is a story owners tell each other.

### Tier 3 — saves time, not money

Bookkeeping cleanup, supplier negotiation prep, customer win-back. Worth building eventually.
**Do not lead with these.** "Saves you time" does not close a sale to someone counting kwacha;
"recovered K12,400" does.

---

## 5. Is it worth building? — the realistic part

### Where the money is

Price it as an add-on, not bundled. Bundling buries the value and wrecks the tier margins.

| | |
|---|---|
| Add-on price | **K249/month** (~$13) on top of Shop or Branches |
| Cost to serve | ~$1–3/store/month |
| Gross margin | **77–92%** |
| Break-even for the shopkeeper | one chased invoice |

The pricing argument has to be empirical, not rhetorical: **run it free for 30 days in report-only
mode**, where it does the work and shows what it *would* have recovered, then charge. If it cannot
clear K249 of value in a month at a given shop, that shop should not be sold it — and you will know
which ones those are.

### Where it is not

**This is not a revenue feature at your current scale, and that is the thing to be clearest about.**

The economics above are per-store. The build is 10–12 focused weeks. The arithmetic:

| Paying stores | Attach at 25% | Monthly add-on revenue | Verdict |
|---|---|---|---|
| 20 | 5 | K1,245 (~$65) | Not worth 12 weeks |
| 100 | 25 | K6,225 (~$328) | Marginal |
| 500 | 125 | K31,125 (~$1,640) | Clearly worth it |

I do not know your current paying-store count — it is the one input I could not get from the code,
and **it decides this question**. Under roughly 100 paying stores, 12 weeks spent on acquisition,
onboarding or retention will almost certainly return more than 12 weeks spent here.

The honest case for building it early is not revenue. It is:

- **Differentiation.** No Zambian POS competitor has this. It is the thing that gets you into a
  conversation with a 10-branch chain.
- **Retention.** An agent holding a shop's receivables history is very hard to leave.
- **Price anchoring.** Its existence makes K549 look reasonable.

Those are real, but they are strategic, not cash. Decide on that basis rather than on a revenue
model that will not materialise until you have hundreds of stores.

### The risks worth naming

1. **Trust, once.** An agent that sends a rude debt reminder to a good customer, or drops a price to
   nonsense, ends the feature permanently. Everything outward-facing stays approve-before-send until
   a shop has watched it work for weeks. The `handoff` effect already exists for exactly this.
2. **Output pricing is unverified.** If output is $4.50/M rather than $3.00, costs rise ~45%. Still
   viable, but verify before committing.
3. **FX.** Your prices are in kwacha and your costs are in dollars. A kwacha slide raises token costs
   against fixed revenue. At 2026's volatility this is not theoretical.
4. **"AI" is cheapening.** The word is losing its power to sell. Lead with *"it collects your
   debts"*, not *"it has AI"*.

---

## 6. Build plan

| Phase | Work | Time |
|---|---|---|
| **0** | Split the surfaces: **Insights** and **SalePilot AI** in the UI | 1 day |
| **1** | Tool belt — the 31 actions as model-callable tools, behind the existing permission + plan/confirm gate | 1–2 wks |
| **2** | The loop — multi-step tool calling, grounded context, a transcript of every step | 2 wks |
| **3** | Scheduled autonomy — the nightly run, a findings digest, per-store on/off | 1–2 wks |
| **4** | The debt chaser, end to end, including the WhatsApp approval flow | 2–3 wks |
| **5** | **Value reporting** — "recovered K X this month". Without this there is nothing to sell | 1 wk |
| **6** | Margin repair + dead stock liquidator | 2–3 wks |

**10–12 weeks.** Phases 0–3 are the platform; 4–6 are products on top of it.

A cheaper probe, if the store count says wait: **build Phase 4 alone, hard-coded, no agent loop.**
A scripted debt chaser using one model call to draft each message is perhaps 1–2 weeks, and it
tests the only question that matters — *will a shopkeeper pay for recovered cash?* — before you
commit to the platform. If the answer is no, you saved ten weeks. If it is yes, you build the
platform knowing it sells.

That is the recommendation.

---

## 7. Open inputs

1. **How many paying stores are there today?** Decides §5 entirely.
2. Verify the Gemini output price and pick the model deliberately (Gemini 3.5/3.6+ exist; some carry
   introductory pricing through 2026-12-31).
3. Confirm the ZMW/USD rate at the moment you set the add-on price.
4. Re-cut the `aiRequests` allowances — needed whatever is decided here.
