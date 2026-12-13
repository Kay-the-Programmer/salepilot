# Talking to your customers: WhatsApp and SMS

A setup guide for shop owners. By the end of it, messages customers send you
land in one inbox your whole counter can answer, and you can text the customers
who are not on WhatsApp at all.

Everything here is done in the **web app** (the one you open in a browser).
The Windows till and the Android app can put a customer on a sale, but the
messaging screens live in the web app only.

---

## 1. What you are setting up, in plain terms

SalePilot talks to customers over two different pipes, and they are set up in
two completely different ways. The most common mistake is treating them as one
job, so start here.

| | **WhatsApp** | **SMS** |
|---|---|---|
| Runs on | **Your own** WhatsApp Business number, through Meta | **SalePilot's** Africa's Talking account |
| What you set up | A Meta app, a number, a token, a webhook | A name, and optionally a sender ID |
| How long it takes | An afternoon, plus Meta's review time | Ten minutes, plus the networks' review if you want a sender ID |
| Included on | Every plan — **Till**, **Shop**, **Branches** | **Shop** and above |
| Who pays for the messages | You pay Meta directly | Included in your subscription |
| Direction | Two-way — they can reply and you see it | One-way — you send, they read |
| Where in the app | **Customers → WhatsApp** | **Customers →** a customer **→ Send Message → SMS** |

**You do not need an Africa's Talking account to send SMS.** SalePilot holds one
account for the whole platform and pays for the messages. What you set up on
the SMS side is only who the message says it is from. The one time you deal
with Africa's Talking yourself is if you want your shop's name on the handset
instead of a shortcode — see §5.

### Three things that need no setup at all

Before you start on any of this, note that these already work today:

- **A receipt on WhatsApp.** Finish a sale with a phone number on it and choose
  the WhatsApp option on the receipt screen. It opens WhatsApp with the receipt
  typed out and the customer's number dialled. Nothing to connect.
- **A purchase order to a supplier on WhatsApp.** Same idea, from
  **Buy stock → the order → Send**.
- **Email to a customer.** The **Send Message** box has an Email tab that works
  on every plan.

These use the WhatsApp already on your phone or computer. They do not put the
reply anywhere SalePilot can see it — that is what §2 to §4 are for.

---

## 2. Before you start on WhatsApp

### Who can do this

Only a **store owner / admin** can connect WhatsApp. Your cashiers and other
staff can read the inbox and reply (that is the point of a shared inbox), but
they cannot see or change the credentials. If you are logged in as staff, the
Connect screen tells you to ask an admin.

### What you need in front of you

1. **A phone number you can dedicate to the business.** This is the part people
   get wrong, so read it twice: a number used on the WhatsApp Cloud API
   **cannot also be in use in the normal WhatsApp or WhatsApp Business app on a
   phone**. If your shop's number is currently on WhatsApp Business on
   somebody's handset, you must delete that WhatsApp account first, or use a
   different number. A spare SIM or a landline that can receive a call works.
2. **The number must be able to receive an SMS or a call right now**, because
   Meta sends a verification code to it.
3. **A Facebook account** you are happy to own the business asset with.
4. **A Meta Business account** for the shop (free). You will be asked to verify
   the business — name, address, a certificate of incorporation or a utility
   bill. Start that early; it is the slowest step.
5. **About an hour**, uninterrupted. Half of it is waiting on Meta.

> Meta charges you for messages directly, on its own card-on-file, not through
> your SalePilot subscription. Customer-service replies inside the 24-hour
> window are free up to Meta's monthly allowance; marketing and utility
> template messages are charged per message at Meta's Zambia rate. Check the
> current rate card in Meta's own pricing page before you plan a big broadcast —
> the rates change, and SalePilot cannot see them.

---

## 3. Connect WhatsApp, step by step

### Step 1 — Create the Meta app

1. Go to **developers.facebook.com**, log in, and open **My Apps → Create App**.
2. For the use case, choose the option for **messaging customers on WhatsApp**
   (older dashboards call this the **Business** app type).
3. Give it a name only you will see — "Kay Hardware Messaging" is fine — and
   attach it to your Meta Business account.
4. On the app dashboard, find **WhatsApp** in the product list and add it.

You now have a WhatsApp **Business Account** (a "WABA") inside your business,
and a free **test number** to play with.

### Step 2 — Decide: test number first, or straight to your own number

Both work, and the test number is a good way to see the inbox fill up before
you commit your real number.

- **The test number** sends only to numbers you have added as test recipients
  in the Meta dashboard. If you try to message a customer from it, SalePilot
  shows you an error that says exactly that (Meta error 131030).
- **Your own number** can message anybody, but needs the number registered and
  verified, and a payment method on the account.

### Step 3 — Register your business number

In the app dashboard, under **WhatsApp → API Setup** (newer dashboards:
**WhatsApp Manager → Phone numbers**):

1. Choose **Add phone number**.
2. Enter the business name customers will see, the number in full
   international form (**+260 97 …**), and the category.
3. Verify by the code Meta sends to that number.
4. Meta reviews the **display name**. It usually passes in minutes, but it can
   take a day, and it is rejected if the name is nothing like your registered
   business name.
5. Add a payment method to the WhatsApp Business Account, or messages stop
   after the free allowance.

### Step 4 — Copy the two IDs

Still on **WhatsApp → API Setup**, note:

- **Phone number ID** — a long number beside the phone number you just added.
  This is *not* the phone number itself. SalePilot needs this one.
- **WhatsApp Business Account ID** (the WABA ID) — optional for SalePilot, but
  worth keeping.

### Step 5 — Make a permanent access token

The dashboard offers you a temporary token at the top of the API Setup page.
**Do not use it.** It dies after 24 hours and your inbox stops with it. Make a
System User token instead — it never expires:

1. Open **business.facebook.com → Business settings**.
2. **Users → System users → Add**. Name it (e.g. "SalePilot"), role **Admin**.
3. With the system user selected, **Add assets** → choose your **app** and your
   **WhatsApp Business Account**, and give it full control of both.
4. **Generate new token** → pick your app → set the expiry to **Never** → tick
   these two permissions:
   - `whatsapp_business_messaging`
   - `whatsapp_business_management`
5. Copy the token. It starts with `EAA…` and it is shown **once**. Paste it
   straight into SalePilot in the next step; do not park it in WhatsApp or
   email to yourself.

### Step 6 — Paste it into SalePilot

1. Open the **Customers** app and go to **WhatsApp**.
2. Choose **Connect** (the last tab in the row).
3. Fill in:
   - **Phone Number ID** — from Step 4. Required.
   - **Business Account ID (WABA)** — optional.
   - **Display Phone Number** — the number as you want staff to see it,
     e.g. `+260 97 123 4567`. Cosmetic only.
   - **Access Token** — the `EAA…` token from Step 5. Required the first time.
     It is stored encrypted and never shown again; the box reads
     `•••••••• (saved — type to replace)` from then on.
   - **App Secret** — from **business.facebook.com → your app → App settings →
     Basic → App secret** (press **Show**). Also stored encrypted.
4. Leave the **Connection** switch on.
5. **Save connection**.

> **The App Secret is what lets you RECEIVE.** Sending uses the access token;
> receiving does not. Meta signs every incoming message with the secret of
> *your* app, and SalePilot refuses a message it cannot verify. Leave this box
> empty and you get the cruellest version of a broken integration: your
> messages go out perfectly, the customer's reply is marked delivered on their
> phone, and your inbox stays empty with nothing on screen to explain it. The
> Connect screen warns you when it is missing.

The badge at the top of the Messaging screen should change to **Connected**.
That means SalePilot can send. It cannot receive yet — that is the webhook.

### Step 7 — Point Meta's webhook at SalePilot

This is what makes it two-way. Without it you can send, but a customer's reply
goes nowhere.

The **Connect** screen shows you both values with a copy button. Take them from
the screen rather than typing them — but **save the connection first**. The
verify token is generated in your browser and only reaches the server when you
save, so a token copied before saving is one the server has never seen, and
Meta's check fails with a bare `Forbidden`. The screen warns you while that is
the case.

- **Callback URL** — `https://api.salepilot.space/api/whatsapp/webhook`
- **Verify Token** — a random string SalePilot generated for your store
  (something like `sb_k3n9xq2fp`). The refresh button makes a new one; if you
  do that after Meta is set up, you have to update Meta too.

Then, in the Meta app dashboard:

1. Go to **WhatsApp → Configuration**.
2. Beside **Webhook**, choose **Edit**.
3. Paste the **Callback URL** and the **Verify Token**, and choose
   **Verify and save**. Meta calls SalePilot immediately to check the token; if
   you saved the Connect screen first, it passes.
4. Still under Webhook, choose **Manage**, and **subscribe to the `messages`
   field**. This single tick is the difference between a working inbox and an
   empty one — it is the most commonly missed step in the whole guide.

### Step 8 — Prove it works

1. From your own phone, send a WhatsApp message to the shop's number.
2. In **Customers → WhatsApp → Chats**, it should appear within seconds. If
   that phone number is already a customer, the chat is filed against them —
   SalePilot matches on the last nine digits, so `0977…` and `+260977…` are the
   same person.
3. Reply from the app. The reply should arrive on your phone.
4. Whoever is logged in on the till also gets a notification that a message
   came in.

If a message arrives on the shop's phone but not in SalePilot, it is the
webhook: either step 7.4 was missed, or the Connection switch is off.

---

## 4. Using WhatsApp once it is connected

**Customers → WhatsApp** has six tools:

- **Chats** — the shared inbox. Every conversation, anybody with permission can
  answer, and the whole thread stays against the customer record. This is the
  point of connecting it rather than using somebody's personal phone: the next
  person to serve that customer can read what was already said.
- **Compose** — one message to one customer.
- **Broadcast** — the same message to many, with `[Name]` and `[Store]` filled
  in per person. WhatsApp only; SMS is one at a time.
- **Campaigns** — scheduled and automatic sends: a one-off blast, a weekly or
  monthly offer, or an automation that fires on an event (welcome a new
  customer, win back somebody who has gone quiet after N days, follow up after
  a purchase). Capped at 250 recipients per run.
- **Templates** — your own saved wording, so a reminder reads the same whoever
  sends it. **These are SalePilot's own snippets, not Meta's templates.** The
  two are unrelated, and the next section is about why that matters.
- **Connect** — the credentials from §3.

### The 24-hour rule, which will bite you eventually

WhatsApp does not let a business message whoever it likes whenever it likes.

- A customer messages you → a **24-hour window** opens → you can send any
  free-form text you want in that window. The inbox, Compose and text
  broadcasts all live here.
- Outside that window, **free text is rejected by Meta.** SalePilot will show
  you the rejection rather than pretend it sent.

To message a customer who has not written to you — a promotion, a "your order
is ready" to somebody who never messaged first — you need an **approved
template**, which is Meta's wording, approved by Meta, not yours:

1. In **WhatsApp Manager → Message templates**, create the template. Pick the
   right category (Marketing / Utility), write the body with `{{1}}`, `{{2}}`
   where the variable bits go, and submit it. Approval is usually quick.
2. In SalePilot, **Campaigns → New**, switch the message mode to **Template**,
   and enter:
   - the **template name** exactly as Meta has it, e.g. `weekend_promo`
   - the **language code**, e.g. `en_US`
   - the **parameters**, separated by `|` — they fill `{{1}}`, `{{2}}` in order.
3. Pick the audience and schedule it.

> Templates are also the only honest way to do marketing on WhatsApp. Blasting
> free text to people outside the window does not reach them, and repeatedly
> trying it is how a number gets its quality rating lowered and its sending
> limit cut.

### What customers see

Your business name and the number you registered — not a SalePilot number, and
not a staff member's personal phone.

---

## 5. SMS with Africa's Talking

### How it actually works here

Every shop on SalePilot shares one Africa's Talking account. We hold the
credentials and we pay for the messages, which is why SMS is part of the
**Shop** plan rather than something you top up. There is nowhere in the app to
enter an Africa's Talking API key, and that is deliberate — you are not meant
to have one.

What is yours is the **identity on the message**. Left alone, a customer gets a
text from a shortcode they do not recognise, which is a wasted message. Two
things fix that, and you can do the first one in the next sixty seconds.

### Step 1 — Put your name on your texts (everyone, right now)

1. Open **Settings → Store details**.
2. Find **Name on text messages**.
3. Type the name you want customers to see — up to **20 characters**.
4. Save.

SalePilot now puts that in front of every text you send, on the server, so
nobody can forget it:

> **Kay Hardware:** Your order is ready for collection.

Two things worth knowing about the prefix:

- **It costs characters.** A text is 160 characters. A 13-character name plus
  the colon and space leaves you 145. The message box counts down and tells you
  how many are left and whether you have spilled into a second message.
- **It is not added twice.** If you type the shop name at the start of the
  message out of habit, SalePilot notices and leaves it alone.

If you leave the field empty, your trading name from **Store name** is used, so
no text goes out anonymous.

### Step 2 — A sender ID instead of a shortcode (optional, slower)

A **sender ID** is your name shown as the sender on the handset — the message
arrives *from* `KAYHW` rather than from a number. It looks far more legitimate,
and it costs you none of your 160 characters, because SalePilot stops adding
the prefix once you have one.

Only the mobile networks can grant one, and this is the one place you deal with
Africa's Talking yourself:

1. **Create your own free Africa's Talking account** at africastalking.com and
   choose Zambia.
2. Go to **SMS → Sender IDs** (in some dashboards, **Alphanumerics**) and
   request your ID. It can be up to **11 characters**, letters and numbers only
   — no punctuation, no emoji.
3. You will be asked for a **letter of authorisation** on your company
   letterhead, saying the business authorises the use of that name. Africa's
   Talking then submits it to **MTN, Airtel and Zamtel** separately.
4. Wait. Each network approves on its own timetable — reckon on days, sometimes
   a few weeks. A name close to your registered business name passes; a name
   that belongs to somebody else (a bank, a well-known brand) does not.

Once the networks have granted it:

5. Back in SalePilot, **Settings → Store details → Sender ID (optional)**, type
   the exact string the networks approved, and save.
6. The field now reads *"awaiting approval"*. That is correct and expected: your
   save is a **request**, not a switch. SalePilot checks that the ID is really
   registered before using it, because an unregistered sender ID is rewritten
   or dropped by the networks — and because nothing about the box itself would
   stop a shop typing a bank's name into it.
7. We verify and approve it. The field then reads *"Approved — texts arrive from
   'KAYHW' instead of a shortcode"*, and the name prefix stops being added.

If it comes back **rejected**, it means we could not confirm the registration.
Finish the registration with the networks through Africa's Talking, then ask
again.

> While a request is in review, your existing arrangement keeps working: a shop
> that already has an approved ID and asks to change it carries on sending
> under the old one until the new one is granted.

### Step 3 — Send one

1. Open **Customers**, find the customer, and choose **Send Message**.
2. Pick the **SMS** tab. It is picked for you if they have a phone number and
   no WhatsApp.
3. Type the message. Under the box you get:
   - how it will be signed — the prefix, or your sender ID
   - how many characters are left
   - a warning when the text has grown into **2 messages**, which is two charges
4. Send. The result tells you whether the network accepted it.

Every text is kept in that customer's history, exactly as the customer received
it, prefix included.

### What SMS does not do

- **It is one-way.** If a customer replies to a text, the reply does not come
  into SalePilot. Use WhatsApp for conversations; use SMS for notices.
- **No broadcasts or campaigns.** One customer at a time. Broadcast and the
  campaign scheduler are WhatsApp only.
- **Web only.** Not on the Windows till or the Android app.

### Phone numbers

Type them however you like. A local `0977 123 456` is turned into
`+260977123456` before sending; a number already in `+…` form is left alone.
Zambia is the default — if you trade elsewhere, tell support, because that
default is set on the server.

---

## 6. Which channel for which job

| You want to… | Use | Why |
|---|---|---|
| Send a receipt | WhatsApp from the receipt screen | No setup, and they keep it |
| Answer a question a customer asked | WhatsApp inbox | Free inside the 24-hour window, and it is a conversation |
| Tell somebody their order is ready | SMS, or a WhatsApp template | Reaches a phone with no internet and no data |
| Chase money owed | SMS | Gets read; put the amount and the date in the first line |
| Announce a promotion to everybody | WhatsApp **Campaign** with an approved template | The only route Meta allows for cold marketing |
| Win back customers who stopped coming | WhatsApp **Campaigns → Automation → win-back** | Runs itself; ten of your own quiet regulars beat a thousand strangers |

Three habits worth keeping:

- **Ask before you add somebody to a marketing list.** A customer who gave you
  a number so you could tell them their order was ready did not ask for your
  weekend promotion.
- **One message, one point, first line.** Both channels are read on a lock
  screen.
- **Never send between 21:00 and 07:00.** Nothing in the app stops you. Your
  customers will.

---

## 7. When it does not work

### WhatsApp

| What you see | What it means | Fix |
|---|---|---|
| Badge says **Not connected** | No Phone Number ID or no token saved | §3, Step 6 |
| Badge says **Connected**, but switched off | The Connection switch is off | **Connect** → switch on → **Save** |
| *"WhatsApp authentication failed… (code 190 / 200 / 10)"* | The token is wrong, expired, or lacks the two permissions | Make a fresh **System User** token with expiry **Never** (§3, Step 5) and paste it in again. A 24-hour temporary token always ends up here. |
| *"Recipient not allowed… (code 131030)"* | Your app is still in test mode | Add that number as a test recipient in Meta, or register your own number and take the app live |
| Sending outside 24 hours fails | The free-text window has closed | Use an approved template through **Campaigns** |
| You can send, but replies never arrive | Either no **App Secret** is saved, or the webhook is not subscribed | Add the App Secret in **Connect** (the screen says if it is missing), then re-do §3, Step 7 and make sure **`messages`** is subscribed |
| Meta's **Verify & save** fails with `Forbidden` | The verify token was copied before the connection was saved | **Save connection**, reload, copy the token again |
| Messages arrive for the wrong store, or not at all after a number change | The Phone Number ID in SalePilot no longer matches the one Meta is sending for | Re-copy the Phone Number ID and save |

### SMS

| What you see | What it means | Fix |
|---|---|---|
| *"SMS messaging is a premium add-on"* | You are on **Till** | Move to **Shop** under **Settings → Plan & billing** |
| *"SMS isn't configured on the server yet"* | The platform's Africa's Talking credentials are missing | Not something you can fix — contact support |
| *"Sandbox mode — messages reach the simulator"* | The server is pointed at Africa's Talking' test account | Contact support; nothing you send will reach a real phone |
| *"SMS not delivered"* with a network status | The network rejected the number or the sender | Check the number; if you have a pending sender ID, it is not in use yet |
| Customer says the text came from a shortcode | No name set, or a sender ID that is still pending | §5, Step 1 |
| The character count jumped and you are being charged twice | A curly quote or an emoji | A single smart quote pasted from Word drops the limit from 160 to 70. Retype the message plainly. |

---

## Appendix A — for whoever runs the SalePilot server

Shop owners can skip this.

### Environment variables

SMS, on the backend (`s-back/.env`):

| Variable | Notes |
|---|---|
| `AT_API_KEY` | Africa's Talking API key. Without it every send answers `503 SMS_NOT_CONFIGURED`. |
| `AT_USERNAME` | The AT username. The literal value `sandbox` switches the whole platform to the simulator endpoint, and the composer warns every store. |
| `AT_SENDER_ID` | Platform-wide fallback sender. A store with its own **approved** ID overrides it per message. |
| `AT_DEFAULT_COUNTRY_CODE` | Default `260`. Applied to any number typed without a country code. |

WhatsApp, on the backend:

| Variable | Notes |
|---|---|
| `WHATSAPP_APP_SECRET` | **Fallback only.** Each store saves its own Meta app secret on the Connect screen (`whatsapp_config.app_secret`, encrypted), and that is what its webhooks are verified against; this value covers the superadmin support desk and stores that have not saved one. Also read as `APP_SECRET`. When neither a store secret nor this exists for a payload, the check is skipped — set it in production. |
| `WHATSAPP_GRAPH_API_VERSION` | Defaults to `v21.0`. Bump it when Meta deprecates a version — no code change needed. |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Optional platform-wide verify token, accepted in addition to each store's own. |
| `WHATSAPP_FREE` | Defaults to on, which is why WhatsApp is included on every tier. Set it to `false` (plus `VITE_WHATSAPP_FREE=false` on the web app) to charge for it once onboarding is self-serve. |

### Approving a sender ID

**Super Admin → Stores →** the store **→ SMS Sender**. The panel shows the
store's display name, its approved ID and any pending request, with
**Approve / Reject / Revoke**. Only a superadmin can move a value into the
approved column; a store's own save only ever fills the pending one.

Verify the registration with Africa's Talking before approving. The whole point
of the two-step is that an unregistered alphanumeric sender is dropped by the
networks, and that nothing in the input box stops a shop requesting a name it
has no right to.

### Where to look when a store reports a problem

- `sms_messages` — one row per attempt, with the provider's message id, cost,
  status, the sender used and the prefix applied. The stored body is what the
  customer actually received.
- `whatsapp_config` — per-store credentials (token encrypted with
  `ENCRYPTION_KEY`), `is_enabled`, and the store's webhook verify token.
- `whatsapp_conversations` / `whatsapp_messages` — threads and delivery state
  (`sent → delivered → read`, or `failed`), keyed on Meta's `wamid.…`.
- Backend logs: `[AfricasTalking]` prints the username, sandbox flag, sender and
  a masked key once per boot. An inbound WhatsApp message for an unrecognised
  `phone_number_id` logs a warning and is dropped — that is almost always a
  store that pasted the wrong ID.

---

## Appendix B — what this does not do yet

Stated plainly so nobody promises it to a customer:

- **A shop cannot bring its own Africa's Talking account.** SMS runs on the
  platform's account; there is no per-store API key. A shop that wants its own
  AT billing cannot have it today.
- **Inbound SMS is not collected.** No Africa's Talking inbound webhook exists,
  so replies to a text are lost.
- **Meta templates cannot be created from inside SalePilot.** You create and
  submit them in WhatsApp Manager and then refer to them by name.
- **No SMS broadcast or SMS campaign.** Campaigns are WhatsApp only.
- **Messaging is web-only.** The Windows till and the Android app have no inbox,
  no composer and no SMS.
- **The AI auto-reply is not exposed to shops.** `auto_reply_enabled`,
  `greeting_message` and `away_message` exist in the data and the AI service
  works, but the only screen that sets them is the superadmin support desk.
- **Connecting WhatsApp needs a Meta dashboard.** That is the reason it ships
  included rather than sold: a one-till shop cannot do §3 unaided, and charging
  for it would be charging for support calls.
