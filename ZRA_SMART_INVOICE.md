# ZRA Smart Invoice — the bridge

**Built:** 2026-12-11 · **Status:** backend complete and tested; two client pieces outstanding
**Spec:** ZRA *VSDC API Specification* v1.0.7-1 (Aug 2024), 137pp. Every endpoint path, field name
and code in the implementation is quoted from it, not from a third-party connector.

---

## 1. The fact that decides the architecture

> The VSDC is **not** a ZRA cloud API. It is a Java WAR/JAR the taxpayer installs on their **own
> machine**. The spec's own example base URL is `https://localhost:8080/zravsdc`. It holds the API
> keys it fetched at device initialization and attaches them itself — our requests carry no
> credentials at all.

**SalePilot's server cannot reach that address.** `localhost` on our server is our server.

Three ways out, and only one a shopkeeper can do alone:

| | Approach | Verdict |
|---|---|---|
| 1 | Shop exposes the VSDC to the internet — port forwarding, static IP, firewall rule | **Rejected.** This *is* the "get an IT guy" we are removing, and it puts a tax device on the open internet. |
| 2 | Ship a separate agent to install | **Rejected.** Another installer, another updater, another thing to break. |
| 3 | **The till posts it.** SalePilot already runs on that counter | **Chosen.** |

So the server is a **work queue**, not an HTTP client. It records what is owed, hands the till the
job, and stores what the VSDC answered. The till does the HTTP, because it is the only part of the
system in the right building.

A useful side effect: the shop's compliance survives our outage and ours survives theirs. A sale
rings up, joins the queue, and is filed when counter and VSDC are both awake. Neither has to be
awake while the customer is standing there.

---

## 2. What a shopkeeper actually does

1. Sign up at **siportal.zra.org.zm**, press Apply, choose VSDC, attach the Commitment Form v1.3.
2. Wait for ZRA's approval SMS.
3. Install the VSDC from **Device Management** on the counter PC. *(ZRA's Java package. The one
   step we cannot do for them.)*
4. In SalePilot: paste **TPIN**, **Branch ID**, **Device Serial Number**, press **Connect**.

Steps 1–3 are ZRA's and the setup screen lists them verbatim. Step 4 is ours, and everything in
`services/zra/config.ts` exists so that it either works or says in one sentence which of the first
three went wrong. *The difference between "a shopkeeper can do this" and "they need their nephew"
is entirely the quality of the error message.*

Worked examples, all tested:
- TPIN `123` → *"The TPIN must be the 10 digits on your ZRA registration — nothing else."*
- Branch `0` → silently padded to `000`. A spreadsheet ate the zeros; that is a formatting
  accident, not a wrong answer.
- Pressing Connect twice → ZRA's `894 Device already installed` is treated as **success**, because
  it is the state they were trying to reach.

---

## 3. What was built

| File | Does |
|---|---|
| `services/zra/codes.ts` | Endpoints, the fifteen tax buckets, code lists, ZRA refusals in plain words |
| `services/zra/bridge.ts` | The queue: `enqueue` / `claim` / `settle` / `fail` / `requeue` / health |
| `services/zra/payload.ts` | One sale → one `saveSales` body, split by taxation type |
| `services/zra/stock.ts` | The two stock calls the spec names as dependencies of a sale |
| `services/zra/config.ts` | Per-shop setup, credential validation, unclassified-product check |
| `services/zra/enqueueSale.ts` | The hooks, called after a sale or a return commits |
| `controllers/zra.controller.ts` | Setup wizard + the till's end |
| `api/zra.routes.ts` | `/api/zra/*` |

And on the till (`salepilot-desktop`):

| File | Does |
|---|---|
| `data/services/vsdc_client.dart` | Plain local HTTP to the VSDC. Its own Dio, deliberately |
| `data/services/zra_bridge.dart` | The poller: ask for work, post it, report back |
| `features/pos/widgets/zra_status_pill.dart` | ZRA's standing on the top bar, and the panel behind it |

Tables: `zra_config`, `zra_filings`; columns `products.zra_item_class_code`,
`products.zra_tax_type`, `customers.zra_tpin`, `zra_config.sdc_id`,
`zra_config.mrc_no`.

### Decisions worth knowing

- **`zra_filings.sale_id` is UNIQUE.** Filing one sale as two invoices overstates the shop's
  turnover to the revenue authority — worse than not filing at all.
- **Queueing happens *after* the sale's transaction commits.** The sale is the shop's record of
  trade and must never roll back because a tax queue misbehaved. If queueing fails the sale stands
  and the filing is visibly missing, which a person can fix.
- **A connection failure retries, with a backoff; a data refusal does not retry at all.** "The VSDC
  was off" fixes itself. "This product has no classification code" will fail identically forever
  and belongs in front of a person. Burying the second in a retry loop is how a shop discovers at
  quarter end that nothing was filed. The backoff doubles from a minute to an hour, so a VSDC
  address that is simply wrong is not knocked on every thirty seconds all week.
- **A rejected filing is REBUILT on retry, not re-sent.** The usual cause is a product with no ZRA
  code; the owner adds the code and presses Retry. Re-sending the stored body would re-send the
  missing code with it, so the retry could never succeed and the screen could only ever say "try
  again".
- **A filing we know ZRA will refuse is never sent.** An unclassified product, or a total that does
  not reconcile, is queued as rejected with the reason in the shopkeeper's words — naming the
  product — rather than spending a round trip to be told the same thing in worse words.
- **The declared total IS the money in the drawer.** The whole payload is rebuilt from the sale's
  own rows and then reconciled against what the till charged. A residual ngwee (the till rounds per
  tax class, an invoice rounds per line) is taken off the largest taxable line; a gap beyond
  rounding holds the filing back with the discrepancy written out in kwacha.
- **The tax bucket comes from `tax_class`, the class that priced the sale** — not from a second
  field that could be edited apart from it. `products.zra_tax_type` is only an override, for the
  buckets SalePilot's pricing has no word for (reverse VAT, tourism levy, the excise and insurance
  levies). Likewise the RATE comes from the sale's own frozen `tax_breakdown`, so the tax declared
  and the tax printed cannot drift apart.
- **The tender is declared, not assumed.** A mobile money sale files as `06`, a card sale as `05`,
  an unpaid one as CREDIT whatever the tender says. Filing everything as cash misdeclares how the
  shop was paid, which is one of the things Smart Invoice exists to see.
- **A refund is a credit note, and it waits.** SalePilot records a refund as a `returns` row, not as
  another sale, so the return's own id becomes the credit note's `cisInvcNo`. It can only be filed
  once the ORIGINAL has been filed, because a credit note is identified by the original `rcptNo`
  and the `sdcId` that issued it — neither exists until the VSDC has answered.
- **Not behind `requireModule`.** Compliance is not an upsell. A shop that must file must be able
  to, on whatever they pay us. Pinned by a test on the cheapest tier.

### Verified from the spec

- `/initializer/selectInitInfo` — `{tpin, bhfId, dvcSrlNo}` (10 / 3 / ≤100 chars)
- `/trnsSales/saveSales` — MANDATORY; returns `{rcptNo, intrlData, rcptSign, vsdcRcptPbctDate,
  sdcId, mrcNo, qrCodeUrl}`. **`rcptNo` must be printed** — it is the ZRA invoice number a credit
  note must reference, so a filing is refused without one rather than marked done.
- **Fifteen tax buckets, every one required** ("pass 0.0 if not applicable"), each with a
  `taxblAmt*`, a `taxAmt*` and a `taxRt*`: `A` Standard · `B` MTV · `C1` Exports ·
  `C2` Zero-rating LPO · `C3` Zero-rated by nature · `D` Exempt · `Rvat` Reverse VAT ·
  `E` Disbursements · `F` Service charge · `Ipl1` / `Ipl2` Insurance Premium Levy ·
  `Tl` Tourism Levy · `Ecm` Excise Coal · `Exeeg` Excise Electricity · `Tot` Turnover Tax.
- The suffixes are Pascal-cased, not the code upper-cased: **`taxblAmtRvat`, not `taxblAmtRVAT`**.
  A field spelled wrong is a required field missing.
- **`taxblAmtTot` is the Turnover Tax BUCKET, not the invoice total.** The invoice totals are
  `totTaxblAmt` / `totTaxAmt` / `totAmt`.
- **A line reports under its levy family**, not under a generic tax field: `vatCatCd` +
  `vatTaxblAmt` + `vatAmt`, and the same shape for `ipl*`, `tl*` and `excise*`. There is no
  `taxTyCd` or `taxblAmt` on a sale line. The STOCK line, confusingly, does use `taxblAmt`.
- **`prc` is the tax-INCLUSIVE unit price**, and a line's `totAmt` is tax-inclusive too; ZRA's own
  sample divides the tax back out of them to reach `vatTaxblAmt`.
- Code lists: receipt type `S` sale / `R` reversal / `D` adjustment · payment `01` cash … `08` bank
  transfer · progress `02` approved / `05` refunded · stock `11` outgoing sale / `03` incoming
  return · credit-note reasons `01`–`07`.
- Envelope `{resultCd, resultMsg, resultDt, data}`; `000` is success. Dates `yyyyMMddHHmmss`.

Third-party connectors on the internet use names like `/SalesInformation/SaveSales`. Those are
their own wrappers. The paths above are ZRA's.

### Where the spec contradicts itself

Flagged rather than silently resolved, because each needs confirming in UAT:

| Field | The conflict | What we send, and why |
|---|---|---|
| `orgInvcNo` | Attribute table writes `orgIncNo`; both JSON samples write `orgInvcNo` | `orgInvcNo` — a sample is a request someone ran |
| `prchrAcptcYn` | Table says "Pass Y"; both samples send `"N"` | `N` — matches the samples, and is also the true answer: a till receipt is not a purchase the buyer has confirmed |
| `rfdDt`, `rfdRsnCd` | Table marks both Required and says "null when not a refund"; the credit-note sample leaves them null **on a credit note** | Set on a credit note. A credit note with no refund date is one missing its date |
| `salesSttsCd` | §6.10 lists `05` Refunded; both samples send `02` Approved, credit note included | `02` — a credit note is itself an approved document |
| `cashDcAmt` | The sample puts a discount here and leaves the buckets at their pre-discount figures, so the invoice does not reconcile | `0`. The discount goes on the LINES, so the buckets declare what the customer paid |

### Known limits, stated plainly

- **One tax bucket per line.** ZRA's item schema can carry VAT and a levy on the same line
  (`vatCatCd` alongside `tlCatCd`), which is what a lodge room night genuinely does: 16% VAT and
  1.5% tourism levy. SalePilot's pricing engine computes one rate per line, so declaring both would
  mean inventing a figure the till never charged.
- **Turnover Tax is not filed.** It has a header bucket but no line-level fields at all — no
  `totCatCd`, no per-line amount — so a TOT line cannot be declared truthfully through this
  endpoint. A turnover-tax business is not VAT-registered and is not required to use Smart Invoice.
- **A second filing of one sale is possible if the device id is unknown.** If a till posts an
  invoice and dies before reporting back, the filing times out and another till may take it. The
  guard is the `/trnsSales/selectInvoice` lookup on `attempts > 1`, which the poller now does — but
  that lookup needs the device's own SDC id, and a shop initialised before `zra_config.sdc_id`
  existed has none until its first filing succeeds. In that one window the lookup is skipped and
  logged, and the invoice is posted.
- **The server cannot verify initialization.** It cannot reach the VSDC, so a till could claim a
  success that never happened. The one check available is applied: a `000` must come with the
  taxpayer name ZRA matched, since only a real VSDC returns it.

**Tested:** `npm run test:zra` — 79/79 against the dev stack, covering the full field set, the
bucket arithmetic on a discounted tax-inclusive mixed basket, the rebuild-on-retry, the credit note,
the stock follow-ups, the backoff, the probe, the device id and the plan-independence.

### Two pre-existing bugs the audit turned up

Both were blocking, both are in the sale path rather than in ZRA, and both are fixed:

1. **A tax-inclusive shop could not record a discounted sale at all.** `sales.discount` stored the
   figure the cashier typed while `subtotal`, `tax` and `total` stored the net ones, so the row
   failed its own definition (`subtotal − discount + tax ≠ total`) and the sale's journal entry did
   not balance — a 500 at the counter. Every other field in that INSERT was already the
   authoritative one; this was the one that was not.
2. **A return with no `addToStock` flag 500'd.** The column is `NOT NULL` and the controller passed
   the absent value straight through as null. Absent now means "do not put it back", which is the
   safe reading: wrongly restocking damaged goods sells something that is not there.

---

## 4. The till's poller

Built, in `salepilot-desktop`. **Windows only, and that is not an omission:** the VSDC is a Java
application on the shop's own counter PC, so the machine that can file is a Windows till. Giving
the phone or the web app a poller would mean giving it a VSDC it cannot reach.

The loop, every 30 seconds:

```
GET  /api/zra/work
  → { vsdcUrl, salesPath, lookupPath, tpin, bhfId, invcSdcId,
      queue: { pending, claimed, filed, rejected },
      filings: [{ id, saleId, kind, payload, followUps, attempts }] }

for each filing:
  if attempts > 1:  POST `${vsdcUrl}${lookupPath}` first — it may ALREADY be at ZRA
  POST `${vsdcUrl}${salesPath}` with filing.payload
  on success, POST each followUp: `${vsdcUrl}${followUp.path}` with followUp.body

POST /api/zra/work
  ← { filingId, resultCd, resultMsg, data }              the VSDC answered
  ← { filingId, resultCd: '000', data, followUpError }   invoice through, stock call was not
  ← { filingId, transportError }                         the VSDC could not be reached
```

The till holds **no** ZRA configuration. The address, the TPIN, the branch and the device id all
arrive with the work, so moving a shop to a new VSDC takes effect on every till's next poll with
nothing to reinstall.

### Which till files

A shop can have three tills and one VSDC. A till that claims a filing it cannot post has taken
that filing out of the right till's reach until the claim expires, so the question "is the VSDC on
this computer?" has to be answered before any claiming.

It is **asked, not configured**. An unflagged till calls `GET /api/zra/work?limit=0` — a probe that
returns the configuration and claims nothing — then does a plain `GET` on the VSDC address. Any
HTTP answer at all, a Tomcat 404 included, proves the port is open and Java is up. The answer is
remembered per machine *and per shop* (`zra_fiscal_device_<storeId>` in prefs: `true`, `false`, or
absent for "not known yet"), and the operator can overrule it from the status panel.

This also covers the owner who set ZRA up in the web app rather than on the till: nothing on that
machine was ever told anything, and it works it out anyway.

### The duplicate guard, and why `sdc_id` is stored

A filing with `attempts > 1` has been handed out before, so the till that had it may have posted it
and lost power before it could report back. Posting it again would declare one sale to ZRA twice.

So a second attempt calls `/trnsSales/selectInvoice` first. That endpoint requires four fields —
`tpin`, `bhfId`, `invcSdcId`, `cisInvcNo` — and `invcSdcId` is the **device's** SDC id, which
nothing was storing. The audit left this as a documented gap; it is now closed: `sdc_id` and
`mrc_no` are read from the initialization response (`sdicId`, `mrcNo`), with every accepted filing
able to fill them in for a shop initialised before the column existed. Where the id is genuinely
still unknown the lookup is **skipped and logged**, not faked — and the comment says so, because
the alternative being taken is a second filing.

A recovered invoice does **not** re-post its stock calls. The previous holder may have got through
them, and a stock movement declared twice is a false declaration, where a stock record that may be
missing is a discrepancy the shop can see and correct. The gap is reported as a `followUpError`
against a filing that stays *filed*.

### Other decisions in the poller

- **The VSDC gets its own Dio**, not the app's `ApiClient`. Three reasons, and the first is the one
  that matters: `ApiClient` attaches the SalePilot session token to every request, and the VSDC is
  a third-party process that has no business holding it, localhost or not. (A test asserts the
  absence.) Also: `AppPrefs.normalizeApiBaseUrl` upgrades `http` to `https` for anything that is
  not a private host, and a VSDC relays to ZRA before answering, so it needs a longer timeout.
- **An HTML answer is a wrong address, not a bad invoice.** Tomcat's own error page comes back as a
  transport failure, so the filing waits for the address to be fixed instead of being marked
  permanently rejected and needing a person to undo it.
- **Once the VSDC stops answering, the rest of the armful is handed back unposted.** Each one is
  still *reported* as a transport failure, which clears its claim and sets its backoff; staying
  quiet would leave them locked to this till for five minutes.
- **A refusal is reported with ZRA's own code and nothing invented.** The server decides what a
  refusal means — including refusing to settle a `000` that carries no `rcptNo`.
- **Backoff on an unreachable VSDC**: 2, 4, then 8 minutes, so a wrong address is not knocked on
  every thirty seconds all day, while a VSDC that comes back after lunch is noticed in minutes.
- **The status pill renders nothing at all when the shop does not file with ZRA.** Most SalePilot
  shops are not VAT-registered, and a permanent reminder of a tax regime that does not apply to
  them is noise on a screen where every pixel is someone's working day.

`flutter test test/zra_bridge_test.dart` — 30 checks, driven against two real local servers (one
standing in for SalePilot, one for the VSDC) rather than mocks, because almost everything that can
go wrong here is about which request went where.

## 5. Outstanding

**1. DONE 2026-12-18 (ESC/POS on web + Windows):** the till waits up to 4 s for the filing, then
prints a ZRA SMART INVOICE block (SDC ID, Invoice No = rcptNo, MRC, internal data, signature, QR of
qrCodeUrl); if the VSDC has not answered it prints "Invoice No pending — ask for a reprint", and any
reprint carries the number. Still open: the browser-dialog / PDF receipt paths and Android.

~~**1. The receipt still does not print the `rcptNo`.** The poller fetches it and
`GET /api/zra/receipt/:saleId` serves it, but no receipt template prints it yet, and until one does
the shop is filing correctly and still handing over a non-compliant slip. There is a sequencing
question inside this, not just a layout one: the spec requires the number *on* the receipt, and the
number does not exist until the VSDC answers — which is after the customer has their change. The
honest shapes are to hold the print until the filing lands (slow, and impossible while the VSDC is
down) or to print a receipt the customer can re-fetch with the number on it. That decision needs
making before the layout work.

**2. The setup screen — BUILT (2026-12-18).** `/zra` in the web app (Owner menu → ZRA Smart
Invoice), `components/zra-app/`. A six-step wizard (register → install VSDC → TPIN/branch/serial →
connect → product codes → go live) that resumes per shop, then a status screen (on/off switch,
filed/waiting/refused, retry, rates). Connect posts the init request to the VSDC **from the
browser** on the till PC; if the VSDC sends no CORS headers it falls back to a one-line PowerShell
command and a paste box. Product codes are set many at a time via `GET /api/zra/products` and
`POST /api/zra/products/classify`. Still open: the Windows till could run the init itself, which
would remove the PowerShell fallback entirely.

**3. Before going live:** run against ZRA's **sandbox** portal (sandboxportal.zra.org.zm) and pass
their user acceptance testing. The five spec contradictions in the table above are the specific
things to confirm there, along with the credit-note path, which is now coded and unit-covered but
has never met a real VSDC.
