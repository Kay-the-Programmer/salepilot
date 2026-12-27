/** Chapter 9 — when something is wrong, and where the rest of SalePilot lives. */

export default [
    {
        id: 'help',
        title: 'When something goes wrong',
        icon: 'help',
        summary: 'The problems that actually come up, and what to do about each one.',
        articles: [
            {
                id: 'trouble-sync',
                title: 'Something I did has not appeared on another device',
                summary: 'Almost always the queue, waiting for a connection.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['sync', 'missing', 'not showing', 'offline', 'queue', 'stuck', 'not saved', 'unsent', 'try again'],
                blocks: [
                    { p: "Work done on a device with no connection sits on that device until it can be sent. Until then, no other device knows about it." },
                    {
                        steps: [
                            "Check the sync indicator. If it says something is waiting, that is your answer.",
                            "Get the device onto a working connection and leave the app open for a minute.",
                            "Refresh the other device.",
                        ],
                        only: ['web', 'android'],
                    },
                    {
                        steps: [
                            "Open **Sync diagnostics** from the menu behind your initial on the till (or press **F1**). It lists what has been sent and what is still waiting.",
                            "Get the till onto a working connection and leave the app open for a minute.",
                            "Use the refresh button at the top of the till to pull down the latest from the server.",
                        ],
                        only: ['desktop'],
                    },
                    { p: "If a red **not saved** label shows on the till or in the menu, the server refused something: the books are closed for that day, say. Tap it, or open **My Account** and choose the **not saved** line. Each change is listed with the reason. Put the reason right, then choose **Try again**. It is recorded once, however many times you try, so do not enter it a second time.", only: ['web'] },
                    { p: "Only the shop owner can **Remove** a change that will never go through.", only: ['web'] },
                    { p: "If something has been sitting in the queue for a long time, it may have been refused — an item that no longer exists, say. The diagnostics screen says why.", only: ['desktop'] },
                    { warn: "Do not uninstall the app or clear its data to fix a sync problem. The queue is on the device, and clearing it throws the work away." },
                ],
            },
            {
                id: 'trouble-scanner',
                title: 'The barcode scanner is not working',
                summary: 'Four things to check, in order.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['scanner', 'barcode', 'not scanning', 'camera', 'bluetooth'],
                blocks: [
                    {
                        steps: [
                            "Click or tap somewhere that is not a text box. A plug-in or Bluetooth scanner works by typing, so inside a search field its keystrokes are just text.",
                            "Scan into something else — a notes app, or the search box — to see whether the scanner is sending anything at all. If nothing arrives, it is the scanner or its pairing, not SalePilot.",
                            "Check the product actually has that barcode saved against it. A code SalePilot has never seen will say so.",
                            "For the camera scanner, make sure the app is allowed to use the camera and there is enough light.",
                        ],
                    },
                    { tip: "A scanner that types the code but does not add the item is usually missing its Enter key. Most scanners have a setting, or a configuration barcode in their manual, to add a carriage return after each scan." },
                ],
            },
            {
                id: 'trouble-printer',
                title: 'The receipt printer is not printing',
                summary: 'Paper, pairing, port and width.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['printer', 'not printing', 'blank', 'cut off', 'bluetooth', 'paper'],
                blocks: [
                    {
                        steps: [
                            "Check the obvious: power, paper the right way round, and the lid properly shut.",
                            "Open the printer settings and send a test print. If the test fails, the sale is not the problem.",
                            "For Bluetooth, check the printer is still paired in the device's own Bluetooth settings, and that nothing else is connected to it. Most of these printers accept one connection at a time.",
                            "For a cabled printer, check you have selected the right port.",
                            "If it prints but comes out cut off or half width, your paper width setting does not match your roll. Set it to 58mm or 80mm to match.",
                        ],
                    },
                    { note: "Printer settings belong to the device, so a printer that works on one till says nothing about another. Each device is set up separately." },
                    { p: "If the printer cannot be made to work right now, you can still give the customer their receipt: send it on WhatsApp, or save it as a PDF." },
                ],
            },
            {
                id: 'trouble-numbers',
                title: 'My profit or margin looks wrong',
                summary: 'Four causes, in the order they are usually to blame.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['profit', 'margin', 'wrong', 'numbers', 'cost price', 'reports'],
                blocks: [
                    { p: "When the dashboard does not match what you feel the shop is doing, it is nearly always one of these:" },
                    {
                        bullets: [
                            "**Cost prices missing or stale.** Profit is worked out from them. A product with no cost price looks like pure profit; one with last year's cost looks better than it is.",
                            "**Expenses not recorded.** Gross profit is before rent, wages and transport. If those are not in, the shop looks far healthier than it is.",
                            "**Credit sales confused with cash.** Revenue counts a sale the day the goods left, paid or not. Money owed to you is revenue, but it is not in the drawer.",
                            "**The wrong period.** Check the dates at the top of the report before anything else.",
                        ],
                    },
                    { p: "Work through them in that order. In practice the first two explain almost every case." },
                    { p: "**A product shows a loss because its cost was typed wrong?** Correct the cost on the product. SalePilot then asks whether the old cost was a mistake: choose **Yes, fix past sales** and the reports are put right. If your supplier really changed the price, choose **No, the price changed** and past sales stay as they were. You can also tap **Fix cost** beside the loss in the sales report.", only: ['web'] },
                ],
            },
            {
                id: 'trouble-stock',
                title: 'My stock figure is wrong',
                summary: 'Why it drifts, and how to put it right properly.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['stock', 'wrong', 'count', 'missing', 'negative', 'adjust'],
                blocks: [
                    { p: "Stock drifts for ordinary reasons: a delivery not recorded, breakages nobody wrote down, something sold by hand while the till was off, or a return that went back on the shelf without being refunded in the app." },
                    { p: "Put it right with a stock adjustment, or with a stock take if several lines are out. Record a reason — damage, loss, correction — so the history explains itself later." },
                    { warn: "Do not fix stock by ringing up a sale you did not make, or by refunding one you did not give. Both of those put money into your reports that never existed." },
                    { p: "If one line keeps going wrong, open its stock history. It lists every movement with a date and a name, which is usually enough to see what is happening." },
                ],
            },
            {
                id: 'trouble-signin',
                title: 'I cannot sign in',
                summary: 'The four reasons, and what each looks like.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['sign in', 'login', 'password', 'locked out', 'cannot', 'forgot'],
                blocks: [
                    {
                        bullets: [
                            "**Wrong password.** Use **Forgot password** and set a new one from the link emailed to you.",
                            "**Email not confirmed.** You will be asked for the code that was emailed when you signed up. Use **Resend code** if you no longer have it.",
                            "**Your login was turned off.** Only the shop's owner can turn it back on.",
                            "**The shop is locked.** You will see the lock screen rather than a refusal. The shop's owner needs to pay the subscription.",
                        ],
                    },
                    { p: "If the password reset email does not arrive, check your junk folder, and check you are using the address you actually signed up with." },
                ],
            },
            {
                id: 'elsewhere-desktop',
                title: 'Things you do in the web app instead',
                summary: 'This app is the till and the stockroom. The rest lives in a browser.',
                apps: ['desktop'],
                keywords: ['web app', 'browser', 'elsewhere', 'missing', 'books', 'suppliers'],
                blocks: [
                    { p: "This app is deliberately narrow: it is built to be fast and reliable at a counter, so it holds selling, refunds, receipts, stock, customers and your reports. Everything else is in the SalePilot web app, signed in with the same email and password." },
                    {
                        bullets: [
                            "**The books** — ledger, statements, cash flow, VAT.",
                            "**Suppliers and purchase orders** — placing and receiving orders, supplier bills.",
                            "**Quotes and invoices** — paperwork for business customers.",
                            "**Keeping in touch with customers** — loyalty, statements and the WhatsApp inbox.",
                            "**Staff** — adding logins and setting roles.",
                            "**Settings** — shop details, currency, tax, receipts and payment methods.",
                            "**Plan and billing** — choosing and paying for your plan.",
                            "**Rooms** — rooms and bookings for a lodge.",
                        ],
                    },
                    { note: "It is the same shop, not a copy. Anything changed in the browser shows up here on the next refresh." },
                ],
            },
            {
                id: 'elsewhere-android',
                title: 'Things you do in the web app instead',
                summary: 'This app covers the till, stock and reports. The rest lives in a browser.',
                apps: ['android'],
                keywords: ['web app', 'browser', 'elsewhere', 'missing', 'books', 'suppliers'],
                blocks: [
                    { p: "This app holds what you need on your feet: selling, stock and your reports. The deeper paperwork is in the SalePilot web app, signed in with the same email and password." },
                    {
                        bullets: [
                            "**The books** — ledger, statements, cash flow, VAT.",
                            "**Suppliers and purchase orders** — placing and receiving orders, supplier bills.",
                            "**Quotes and invoices** — paperwork for business customers.",
                            "**Loyalty, WhatsApp and SMS** — keeping in touch with customers.",
                            "**Rooms** — rooms and bookings for a lodge.",
                            "**Restaurant bills** — open table bills for a bar or restaurant.",
                        ],
                    },
                    { note: "It is the same shop, not a copy. Anything changed in the browser shows up here on the next refresh." },
                ],
            },
            {
                id: 'get-help',
                title: 'Get help from a person',
                summary: 'How to reach us, and what to tell us.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['support', 'help', 'contact', 'whatsapp', 'feedback', 'problem'],
                blocks: [
                    { p: "If this guide has not answered it, ask us." },
                    { p: "Open **Support** from the menu for the WhatsApp number to message. The feedback button in the corner of the screen sends us a note from inside the app, which is the quickest way to report something that looks broken.", only: ['web'] },
                    { p: "Message the support number your shop was given when it signed up, or use the Support screen in the web app.", only: ['desktop', 'android'] },
                    { p: "To get a useful answer quickly, tell us four things:" },
                    {
                        steps: [
                            "What you were trying to do.",
                            "What happened instead — the exact words of any message, if there was one.",
                            "Which app you were using, and on what: a browser, the Windows till, or Android.",
                            "The name of the shop.",
                        ],
                    },
                    { tip: "A photo or screenshot of the screen is worth a paragraph of description." },
                ],
            },
        ],
    },
];
