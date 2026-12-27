/** Chapter 8 — staff, settings, billing. The owner's chapter. */

export default [
    {
        id: 'staff',
        title: 'Staff and security',
        icon: 'staff',
        summary: 'Who can sign in, what they are allowed to do, and how to see what they did.',
        articles: [
            {
                id: 'add-staff',
                title: 'Give a member of staff their own login',
                summary: 'One login each. Never a shared one.',
                apps: ['web', 'android'],
                keywords: ['staff', 'user', 'team', 'login', 'add', 'employee', 'cashier'],
                blocks: [
                    {
                        steps: [
                            "Open **Staff** and go to **Team**.",
                            "Choose to add a member. Put in their name, their email address and a phone number.",
                            "Choose their role — see the next article for what each one can do.",
                            "Save. They can sign in with that email address and the password you set.",
                        ],
                        only: ['web'],
                    },
                    {
                        steps: [
                            "Open **More** and choose **Staff**.",
                            "Add a member: their name, email address and phone number.",
                            "Choose their role.",
                            "Save. They can sign in with that email address and the password you set.",
                        ],
                        only: ['android'],
                    },
                    { warn: "Never let two people share one login. Every sale, refund, discount and cash-up is recorded against whoever was signed in, and a shared login makes all of that worthless — you can no longer answer the simplest question about a short drawer." },
                    { note: "How many staff logins you can have depends on your plan. When you reach the limit, SalePilot tells you rather than silently refusing." },
                    { p: "To stop somebody using the shop — they have left, or they are suspended — turn their login off rather than deleting them. Their history stays attached to them, which is the point of having it." },
                ],
            },
            {
                id: 'roles',
                title: 'What each role can do',
                summary: 'Three roles, each matched to a job in the shop.',
                apps: ['web', 'android'],
                keywords: ['role', 'permission', 'access', 'admin', 'staff', 'manager'],
                blocks: [
                    { p: "A role decides what somebody sees when they sign in. Give the smallest role that lets them do their job — not because you distrust them, but because a cashier should not have to walk past your books to reach the till." },
                    {
                        bullets: [
                            "**Admin** — full access to the whole shop: staff and roles, sales, stock, reports, settings and billing. This is the owner, and anybody you trust completely.",
                            "**Inventory Manager** — full control of stock and products, purchase orders and stock takes. No settings and no billing.",
                            "**Staff** — the day-to-day: ring up sales at the till, see stock levels, basic access to customers. No reports and no settings.",
                        ],
                    },
                    { p: "A role is not the same as an approval. A member of staff can still do something above their level — a big discount, a refund — if a manager approves it at the moment it happens." },
                ],
            },
            {
                id: 'till-pin',
                title: 'Till PINs and switching cashier',
                summary: 'A four to six digit PIN, so a handover takes seconds.',
                apps: ['web'],
                keywords: ['pin', 'cashier', 'switch', 'handover', 'shift'],
                blocks: [
                    { p: "Typing an email address and password at every shift change is too slow for a counter, so each person has a short PIN as well." },
                    {
                        steps: [
                            "Open **Switch cashier** from the till menu.",
                            "Choose **Set my PIN**.",
                            "Type a PIN of four to six digits and confirm it.",
                        ],
                    },
                    { p: "From then on a handover is: **Switch cashier**, type the PIN, and the till belongs to the next person. Their name goes on every receipt they print and every sale they ring." },
                    { warn: "A PIN identifies a person. Do not tell anybody yours, and do not use 1234 or your year of birth." },
                ],
            },
            {
                id: 'manager-approvals',
                title: 'Manager approvals',
                summary: 'Let staff do the exceptional thing, with somebody accountable for it.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['approval', 'override', 'manager', 'pin', 'discount', 'refund', 'limit'],
                blocks: [
                    { p: "There are a few things a shop does not want a cashier doing alone: a large discount, a refund, paying cash out of the till, or opening the drawer with no sale. SalePilot does not block them — it asks a manager." },
                    { p: "Your shop sets the limits: how much discount is allowed without asking, how big a refund, and so on. Below the limit nothing is asked. Above it, an approval box appears, a manager types their approval PIN, and the action goes through." },
                    {
                        bullets: [
                            "An approval is good for that one action only. It cannot be kept and spent again.",
                            "It is bound to the amount it was given for. A manager allowing 20% off has not allowed 90%.",
                            "It is recorded in the activity log with the manager's name, the cashier's name and what was approved.",
                        ],
                    },
                    { note: "The server decides whether an approval is needed, not the till. That is why the rule holds the same on the counter till, on a phone and in a browser, and why it cannot be switched off from a device." },
                    { p: "A manager's approval PIN is not the same thing as a till PIN. If your managers have not got one yet, ask SalePilot support to set it up." },
                ],
            },
            {
                id: 'audit-trail',
                title: 'See who did what',
                summary: 'The activity log, and when to read it.',
                apps: ['web', 'android'],
                keywords: ['audit', 'activity', 'log', 'history', 'who', 'changed'],
                blocks: [
                    { p: "Open **Staff** → **Activity** for a dated list of everything that happened in the shop: sales, refunds, price changes, stock adjustments, approvals, logins, settings changes.", only: ['web'] },
                    { p: "Open **Activity log** from **More** for a dated list of everything that happened in the shop: sales, refunds, price changes, stock adjustments, approvals and settings changes.", only: ['android'] },
                    { p: "Each line says who, what and when. You cannot edit it and neither can anybody else, which is what makes it worth having." },
                    { p: "Read it when a number does not look right. Nearly every mystery in a shop — stock that has gone, a price nobody remembers changing, a refund that was not discussed — is a line in this log." },
                ],
            },
            {
                id: 'account-security',
                title: 'Your password and your account',
                summary: 'Change your password, and sign out devices you no longer have.',
                apps: ['web', 'android'],
                keywords: ['password', 'security', 'account', 'profile', 'sign out', 'lost phone'],
                blocks: [
                    { p: "Open **My Account** to change your name, your phone number or your password.", only: ['web'] },
                    { p: "Open your **Profile** from the circle with your initials to see your account details.", only: ['android'] },
                    {
                        steps: [
                            "Choose **Change password**.",
                            "Type your current password, then the new one twice.",
                            "Save.",
                        ],
                        only: ['web'],
                    },
                    { p: "Changing your password signs you out everywhere else. That is deliberate: if you are changing it because a phone was lost or somebody saw you type it, you want every other device cut off at the same moment. You stay signed in where you are." },
                    { p: "Lost a phone or a till, but your password is still safe? Open **My Account** and choose **Sign out everywhere**. It signs you out on every phone, till, browser and connected app, including the one you are holding, so you will need to sign in again. A device with no connection is signed out when it next connects. Your staff stay signed in.", only: ['web'] },
                    { tip: "Use a password you do not use anywhere else. The email account it is tied to is how somebody would reset it, so protect that too." },
                ],
            },
        ],
    },
    {
        id: 'settings',
        title: "Your shop's settings",
        icon: 'settings',
        summary: 'Shop details, currency, tax, receipts and how the till behaves.',
        articles: [
            {
                id: 'store-details',
                title: 'Shop details',
                summary: 'What prints at the top of every receipt and invoice.',
                apps: ['web', 'android'],
                keywords: ['settings', 'shop', 'store', 'name', 'address', 'tpin', 'logo'],
                blocks: [
                    { p: "Open **Settings** and go to **Store details**. This is your shop's identity, and it appears on every receipt, invoice and statement you give anybody.", only: ['web'] },
                    { p: "Open **More**, then **Settings**, and go to the store section. This is your shop's identity, and it appears on every receipt you give anybody.", only: ['android'] },
                    {
                        bullets: [
                            "**Shop name** — the trading name a customer would recognise.",
                            "**Phone and email** — how a customer reaches you about a receipt.",
                            "**Address** — where you are.",
                            "**TPIN** — your tax number. Required on a receipt if you are registered.",
                            "**Logo** — appears on PDF invoices and quotes.",
                        ],
                        only: ['web'],
                    },
                    { note: "A thermal till printer prints text only, so your logo appears on PDF documents but never on a paper till receipt. That is the printer, not a setting.", only: ['web'] },
                ],
            },
            {
                id: 'currency-and-tax',
                title: 'Currency and tax',
                summary: 'The symbol, the rate, and whether shelf prices include tax.',
                apps: ['web', 'android'],
                keywords: ['currency', 'kwacha', 'symbol', 'tax', 'vat', 'rate', 'inclusive'],
                blocks: [
                    { p: "Under **Financials** you set the currency symbol, its code, and whether the symbol sits before or after the number. You also set your tax rate, and whether your shelf prices already include tax.", only: ['web'] },
                    { p: "In the financials section you set the currency symbol and code, your tax rate, and whether your shelf prices already include tax.", only: ['android'] },
                    { p: "**Shelf prices include tax** is the setting that matters most. In most Zambian retail the price on the shelf is what the customer pays, so tax is worked backwards out of it rather than added at the till. Get this right before you trade." },
                    { p: "**Store credit** can also be turned on here, which lets you give a refund as credit the customer spends later rather than cash out of the drawer.", only: ['web'] },
                ],
            },
            {
                id: 'receipt-settings',
                title: 'What your receipt says',
                summary: 'The footer message, and a preview of the real thing.',
                apps: ['web', 'android'],
                keywords: ['receipt', 'footer', 'thank you', 'message', 'preview', 'paper'],
                blocks: [
                    { p: "Under **Receipts** you set the thank-you message that prints at the bottom, and you see a preview of an actual receipt as it will come out of your printer at your paper width.", only: ['web'] },
                    { p: "In the receipts section you set the thank-you note that prints at the bottom, and you see a preview of a real receipt at your paper width.", only: ['android'] },
                    { tip: "Put something useful in the footer rather than only thanks — your WhatsApp number, or your returns policy. It is the one piece of paper every customer takes home." },
                ],
            },
            {
                id: 'pos-settings',
                title: 'How the till behaves',
                summary: 'Till style, payment methods and checkout options.',
                apps: ['web', 'android'],
                keywords: ['pos', 'till', 'checkout', 'payment methods', 'settings', 'mobile money'],
                blocks: [
                    { p: "Under **POS & checkout** you decide how the till works:", only: ['web'] },
                    { p: "In the POS section you decide how the till works:", only: ['android'] },
                    {
                        bullets: [
                            "**Till style** — a shop's product grid, or a restaurant's menu with open bills.",
                            "**Customer payment methods** — the tiles a cashier sees when taking money. Turn off what you do not accept so nobody has to look at it all day.",
                            "**Supplier payment methods** — the ways you pay your own suppliers.",
                            "**Store credit** — whether a refund can be given as credit.",
                        ],
                        only: ['web'],
                    },
                    { p: "You also choose what the methods are called. If everybody in your area says one particular name for mobile money, use that — a cashier should recognise the tile without reading it.", only: ['web'] },
                ],
            },
            {
                id: 'notification-settings',
                title: 'Alerts and notifications',
                summary: 'What SalePilot tells you about, and where.',
                apps: ['web'],
                keywords: ['notifications', 'alerts', 'push', 'low stock', 'email'],
                blocks: [
                    { p: "Under **Notifications** you choose what you are told about — stock running low, a big sale, a payment received — and whether it comes as a push notification, an email, or only inside the app." },
                    { p: "The bell at the top of every screen opens **Notifications**, which holds everything that has been sent, so nothing is lost if you miss an alert." },
                    { tip: "Turn off anything you have learned to ignore. A notification you dismiss without reading is training you to dismiss the one that mattered." },
                ],
            },
        ],
    },
    {
        id: 'billing',
        title: 'Plan and billing',
        icon: 'billing',
        summary: 'What each plan includes, how to pay, and what happens if you do not.',
        articles: [
            {
                id: 'plans',
                title: 'What the three plans include',
                summary: 'Till, Shop and Branches — the ladder is about jobs, not limits.',
                apps: ['web', 'android'],
                keywords: ['plan', 'pricing', 'till', 'shop', 'branches', 'upgrade', 'features'],
                blocks: [
                    { p: "There are three plans, priced per shop per month. The current prices are in **Settings** → **Plan & billing**.", only: ['web'] },
                    { p: "There are three plans, priced per shop per month. The current prices are on the **Subscription** screen.", only: ['android'] },
                    { p: "Everything needed to ring up a sale and know what it was worth is in the cheapest plan: the till, selling offline, stock of any size, true margin, the sales dashboard, cash-up, suppliers and purchase orders, customers and loyalty, the WhatsApp inbox, mobile money at the counter, restaurant mode and the tax engine. You never lose the ability to trade by being on the smallest plan." },
                    {
                        bullets: [
                            "**Till** — one counter, one till. A tuck shop, a salon, a bottle store, a takeaway. Three staff logins.",
                            "**Shop** — adds the books, invoices and the money owed to you, buying suggestions and SMS. Guests can order from a QR code on their table, and a guesthouse can run its rooms. Eight staff logins. For a shop with staff on shifts and customers who owe it money.",
                            "**Branches** — puts every shop you own on one screen: each one's takings, its trend and its stock value, with the totals across all of them. No limit on staff logins. For somebody who owns shops they are not standing in.",
                        ],
                    },
                    { p: "Paying for a year costs less than paying monthly. Every plan includes a monthly allowance of **SalePilot AI** questions, larger on the bigger plans. **Insights** — the questions answered straight from your own figures — is on every plan." },
                ],
            },
            {
                id: 'pay-for-plan',
                title: 'Pay for your plan',
                summary: 'Choose a plan and pay by mobile money or card.',
                apps: ['web', 'android'],
                keywords: ['pay', 'subscription', 'billing', 'mobile money', 'card', 'renew', 'annual'],
                blocks: [
                    {
                        steps: [
                            "Open **Settings** → **Plan & billing** (or tap the trial banner).",
                            "Choose the plan you want and whether to pay monthly or yearly.",
                            "Choose **Pay** and follow the checkout — mobile money or card.",
                            "Once the payment clears, everything in that plan unlocks straight away.",
                        ],
                        only: ['web'],
                    },
                    {
                        steps: [
                            "Open **More** and choose **Subscription**.",
                            "Choose the plan you want and whether to pay monthly or yearly.",
                            "Follow the checkout — mobile money or card.",
                            "Once the payment clears, everything in that plan unlocks straight away.",
                        ],
                        only: ['android'],
                    },
                    { p: "The same screen shows when your plan next renews and every payment you have made, which is where to look if you need a record of what you have paid." },
                    { note: "Each shop is billed separately. If you run two shops, each has its own plan and its own renewal date." },
                ],
            },
            {
                id: 'locked-out',
                title: 'If the shop gets locked',
                summary: 'What a lock means and how to get out of it.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['locked', 'expired', 'suspended', 'payment failed', 'grace', 'cannot sell'],
                blocks: [
                    { p: "A shop whose payment is overdue gets a warning banner first, then a short grace period where everything keeps working. A till is never cut off in the middle of a trading day over a payment that has not cleared yet." },
                    { p: "If it is still unpaid after the grace period, the shop is locked. Every screen refuses, because the server refuses — there is nothing useful behind a till whose every tap would fail. The only screen left open is the one that lets you pay, because that is the way out." },
                    { p: "Paying unlocks it immediately. Nothing is lost: your products, your sales, your customers and your books are exactly as you left them." },
                    { note: "A shop can also be locked because an operator suspended it, which looks the same from inside. The message on the lock screen says which it is." },
                    { warn: "Before a lock, make sure anything held on a device has been sent. Check the sync indicator while you can still see it." },
                ],
            },
        ],
    },
];
