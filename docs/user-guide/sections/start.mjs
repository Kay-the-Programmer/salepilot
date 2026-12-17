/** Chapter 1 — getting in and finding your way around. */

export default [
    {
        id: 'start',
        title: 'Start here',
        icon: 'start',
        summary: 'What SalePilot is, how to get your shop set up, and how to find your way around.',
        articles: [
            {
                id: 'what-is-salepilot',
                title: 'What SalePilot is',
                summary: 'A till, a stockroom and a set of books for your shop, on whatever device you have.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['intro', 'overview', 'start', 'about'],
                blocks: [
                    { p: "SalePilot runs the everyday work of a shop. You ring up sales on the till, it takes the items out of your stock as you sell them, it remembers who your customers are and what they owe you, and it keeps a record of the money so that at the end of the week you can see what you actually made." },
                    { p: "Everything is one shop's worth of information, shared by every device you sign in on. A sale rung up on the Windows till shows in the reports on your phone. A product you add on your phone appears at the counter. You do not copy anything between them." },
                    {
                        bullets: [
                            "**The web app** runs in a browser on any computer or phone, and holds every part of SalePilot.",
                            "**SalePilot for Windows** is the counter till: selling, refunds, receipts, printers and stock. It is built to keep working when the internet does not.",
                            "**SalePilot for Android** is the till and the stockroom in your pocket, plus your reports.",
                        ],
                    },
                    { note: "Whichever one you are reading this in, this guide only describes the things **this** app can do. The last chapter says where to go for the rest." },
                ],
            },
            {
                id: 'find-your-way',
                title: 'Find your way around',
                summary: 'A few places for everyday work, one Owner section for the rest, and more that appears as your shop grows.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['menu', 'launcher', 'apps', 'navigation', 'where', 'find', 'owner', 'settings', 'hidden', 'missing'],
                blocks: [
                    { p: "Tap **Menu** to see where you can go. The list is short on purpose: the places a shop works in every day, then an **Owner** section for everything you set up once." },
                    {
                        bullets: [
                            "**Till** — sell and take payment. **Quotes & invoices** live here too.",
                            "**Stock** — what you have and what is running low. **Buy stock** (suppliers and orders) lives here.",
                            "**Today** — how the shop is doing. Record **Spent money** here. Once you are selling, a **Things to look at** card lists what needs you.",
                            "**Customers** and **Books** — these appear when your shop needs them (see below).",
                            "**Owner** — settings, staff, your plan, your shops, the activity log, help and feedback.",
                        ],
                    },
                    { p: "**Something missing?** A new shop starts with Till, Stock and Today. **Customers** appears once you save your first customer at the till, and **Books** after two weeks of selling. To see everything straight away, tap **Show them now** at the bottom of the menu. Searching the menu always finds every part of SalePilot." },
                ],
            },
            {
                id: 'create-account',
                title: 'Create your account and your shop',
                summary: 'Sign up, confirm your email, then name your shop.',
                apps: ['web', 'android'],
                keywords: ['sign up', 'register', 'account', 'new', 'shop', 'store'],
                blocks: [
                    { p: "Setting up has two halves: an account, which is you, and a shop, which is the business. One account can own more than one shop later on, so do not worry about getting that part right now." },
                    {
                        steps: [
                            "Open the app and choose **Create an account** (or **Register**).",
                            "Put in your name, your email address, your phone number and a password. Use an email address you can open right now.",
                            "Submit the form. SalePilot sends a code to that email address.",
                            "Open your email, copy the code and type it into the app. If it has not arrived after a minute, check the junk or spam folder, then use **Resend code**.",
                            "Now name the shop: the trading name customers would recognise, the kind of business it is, and the currency you sell in.",
                            "Finish, and you land on your shop.",
                        ],
                    },
                    { note: "You cannot sign in until the email code is confirmed. This is deliberate — the email address is how you get back in if you ever forget your password, so it has to be one that works." },
                    { p: "You can sign up with a Google account instead, which skips the password and the email code. Choose **Continue with Google** and pick the account you want to use." },
                    { tip: "Set the currency correctly at the start. It appears on every receipt, report and invoice, and changing it later does not go back and restate what you already sold." },
                ],
            },
            {
                id: 'signing-in',
                title: 'Signing in',
                summary: 'Your email and password, or your Google account.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['login', 'sign in', 'password', 'google'],
                blocks: [
                    {
                        steps: [
                            "Type the email address you signed up with and your password, then choose **Sign in**.",
                            "If you signed up with Google, choose **Continue with Google** instead and pick that account.",
                        ],
                    },
                    { p: "Forgotten the password? Choose **Forgot password**, type your email address, and SalePilot sends you a link to set a new one. The link works once and expires, so use it when you are ready to type a new password." },
                    { p: "If the password is right but it still refuses you, read the message carefully. There are only a few reasons it says no: the email address has not been confirmed yet, the shop's subscription has lapsed, or an owner has turned your login off." },
                    { note: "Staff logins are created by the shop's owner, not by signing up. If you are staff, ask the owner to add you and they will give you your email and first password.", only: ['desktop'] },
                    { note: "Staff logins are created by the shop's owner in **Staff**, not by signing up. If you are staff, ask the owner to add you.", only: ['web', 'android'] },
                ],
            },
            {
                id: 'first-hour',
                title: 'Your first hour: set the shop up',
                summary: 'The five things to do before you sell anything.',
                apps: ['web', 'android'],
                keywords: ['setup', 'first', 'checklist', 'getting started'],
                blocks: [
                    { p: "You can start selling with nothing set up at all, but half an hour spent on these five things makes every number that comes afterwards worth reading." },
                    {
                        steps: [
                            "**Shop details.** Open **Settings** and fill in the shop name, phone number, address and, if you are registered for tax, your TPIN. This is what prints at the top of a receipt.",
                            "**Currency and tax.** Still in Settings, check the currency symbol and set your tax rate. If your shelf prices already include tax, say so here — it changes how every total is worked out.",
                            "**Your products.** Add what you sell, with the price you sell it at and the price you pay for it. The cost price is what lets SalePilot tell you your profit instead of just your takings.",
                            "**Your opening stock.** Put in how many of each you have right now. From then on SalePilot keeps count as you sell.",
                            "**Your staff.** If other people will use the till, add a login for each of them in **Staff** so that every sale is recorded against the person who rang it up.",
                        ],
                    },
                    { tip: "Do not try to load every product on the first day. Put in the twenty things that sell most, start trading, and add the rest as they come up." },
                ],
            },
            {
                id: 'getting-around-web',
                title: 'Finding your way around',
                summary: 'One launcher, many small apps.',
                apps: ['web'],
                keywords: ['navigation', 'menu', 'apps', 'launcher', 'switch'],
                blocks: [
                    { p: "SalePilot is not one big screen with a hundred menus. It is a set of small apps, each doing one job, and you move between them from the launcher." },
                    {
                        steps: [
                            "Choose **Menu** (the grid icon) in the side rail, or the menu button at the top on a phone.",
                            "The apps are grouped by the job they do — Sell, Stock, Customers, Money, Setup. Type in the search box to find one by name or by what it does.",
                            "Choose an app and it opens. Your four most-used apps sit at the top under **Suggested**.",
                        ],
                    },
                    { p: "What you see depends on your role and your plan. A cashier sees the Till and little else; an owner sees everything their plan includes." },
                    {
                        bullets: [
                            "**Till** — sell and take payment.",
                            "**Stock** — what you have and what is running low.",
                            "**Customers** — the customer list, loyalty and WhatsApp.",
                            "**Sales Reports** — how the shop is doing.",
                            "**Buy Stock** — suppliers and the orders you place.",
                            "**Books** — money in, money out, statements and VAT.",
                            "**Expenses** — record what you spend for the shop.",
                            "**Quotes & Invoices** — price offers and bills for customers.",
                            "**Staff** — who can sign in and what they may do.",
                            "**Settings** — shop details, till and receipts.",
                        ],
                    },
                    { tip: "Each app keeps its own side rail of sections. You rarely need to go back to the launcher while you are working inside one." },
                ],
            },
            {
                id: 'getting-around-desktop',
                title: 'Finding your way around',
                summary: 'The till is the home screen; everything else hangs off the account menu.',
                apps: ['desktop'],
                keywords: ['navigation', 'menu', 'screens'],
                blocks: [
                    { p: "This app opens on the till, because that is what it is for. The catalogue of what you sell fills the screen, and the sale you are building sits down the right-hand side." },
                    { p: "Everything else is behind your name in the top right corner. Choose it to open the account menu:" },
                    {
                        bullets: [
                            "**Inventory** — stock levels, products, stock takes and deliveries.",
                            "**Sales history** — today's and earlier sales, and a second copy of any receipt.",
                            "**Process return** — money back out of the till.",
                            "**Exchange items** — swap goods for other goods.",
                            "**Record payment** — take money against an invoice or an account.",
                            "**Record expense** — petty cash out of the till.",
                            "**Receipt options** — whether a receipt prints by itself after each sale.",
                            "**Receipt printer** — connect and test the printer.",
                            "**Sync diagnostics** — what has been sent to the server and what is still waiting.",
                            "**Keyboard shortcuts** — the keys that save the most time.",
                            "**User guide** — this guide.",
                        ],
                    },
                    { tip: "The refresh button next to your name pulls down the latest products and prices. The time under it tells you when the catalogue was last updated." },
                ],
            },
            {
                id: 'getting-around-android',
                title: 'Finding your way around',
                summary: 'Three tabs at the bottom, your account at the top.',
                apps: ['android'],
                keywords: ['navigation', 'tabs', 'menu'],
                blocks: [
                    { p: "There are three tabs along the bottom, and they are the three things you do most:" },
                    {
                        bullets: [
                            "**Reports** — how the shop is doing, and the sales and expenses behind it.",
                            "**POS** — the till: ring up a sale and take payment.",
                            "**Inventory** — your products and your stock levels.",
                        ],
                    },
                    { p: "At the top of the screen, the bell shows alerts, and the circle with your initials opens your account. From there you reach **Profile**, and from Profile: **Settings**, **Staff Management**, **Audit Trail**, **Manage Subscription** and this **User guide**." },
                    { p: "The small cloud symbol beside the shop name is the sync indicator. It tells you whether everything you have done has reached the server yet." },
                ],
            },
            {
                id: 'trial-and-plan',
                title: 'Your free trial, and what happens after it',
                summary: 'Everything is unlocked while you try it. Then you choose a plan.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['trial', 'plan', 'subscription', 'pay', 'expired'],
                blocks: [
                    { p: "A new shop starts on a free trial with every feature switched on, so you can see the whole thing before deciding what you need. Nothing is charged and no card is held." },
                    { p: "As the trial nears its end you will see a banner at the top of the screen counting the days left. Tap the banner (or open **Settings** → **Plan & billing**) to see your plan, the price, and how long you have.", only: ['web'] },
                    { p: "As the trial nears its end you will see a banner at the top of the screen counting the days left, and the owner can choose a plan in the web app or on Android.", only: ['desktop'] },
                    { p: "As the trial nears its end you will see a banner at the top of the screen counting the days left. Open **Manage Subscription** from your Profile to see your plan and the days remaining.", only: ['android'] },
                    { p: "When the trial ends you pay for one of three plans. There is also a short grace period after a payment is due, so a till never dies in the middle of a trading day over a payment that has not cleared yet." },
                    { warn: "If payment is not made after the grace period, the shop is locked: the till will not take a sale, because the server refuses every request. Paying unlocks it immediately, with nothing lost." },
                ],
            },
            {
                id: 'install-apps',
                title: 'Install SalePilot on your till or your phone',
                summary: 'Get the Windows till and the Android app.',
                apps: ['web'],
                keywords: ['install', 'download', 'windows', 'desktop', 'android', 'apk', 'pwa'],
                blocks: [
                    { p: "The web app works in a browser and needs nothing installed. But a counter till is better off as a proper installed app: it opens faster, it fills the screen, and it is better at carrying on when the internet drops." },
                    { p: "**On a Windows counter.** Open **Settings** → **POS & checkout** → **Till on Windows** (also in **Help & Guide**) and download the installer, then run it on the till machine. Sign in with the same email and password you use here." },
                    { p: "**On a phone or tablet.** Open **My Account** and choose **Install app** if you see it; your browser adds SalePilot to the home screen. On Android you can also install the Android app from the same **Desktop App** screen." },
                    { note: "Installing does not create a second shop or a second set of data. It is the same shop seen from another device." },
                ],
            },
        ],
    },
];
