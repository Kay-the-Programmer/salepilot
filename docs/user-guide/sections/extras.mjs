/** Chapter 7 — paperwork, rooms, venues and more than one shop. */

export default [
    {
        id: 'docs',
        title: 'Quotes and invoices',
        icon: 'docs',
        summary: 'Price offers, bills, delivery notes — the paperwork a business customer expects.',
        articles: [
            {
                id: 'quote-vs-invoice',
                title: 'When to use a quote and when to use an invoice',
                summary: 'A quote is an offer. An invoice is a bill for something you have done.',
                apps: ['web'],
                keywords: ['quote', 'quotation', 'invoice', 'proforma', 'difference'],
                blocks: [
                    { p: "Customers who are not paying cash at a counter want paperwork, and there is an order to it." },
                    {
                        bullets: [
                            "**A quotation** is an offer: this is what it would cost. It commits nothing, moves no stock and changes no books.",
                            "**An invoice** is a bill: you have supplied the goods or the service and this is what is owed.",
                            "**A delivery note** says what was handed over, with no prices on it.",
                            "**A receipt** confirms money was received.",
                        ],
                    },
                    { note: "Making a quote or an invoice in the **Quotes & Invoices** app does not touch your stock or your books. Only issuing the invoice does — and that goes through the same route as a till sale, so a sale is a sale however it was made." },
                ],
            },
            {
                id: 'make-a-quote',
                title: 'Make a quote',
                summary: 'Price up a job and send it as a PDF.',
                apps: ['web'],
                keywords: ['quote', 'quotation', 'pdf', 'send', 'price'],
                blocks: [
                    {
                        steps: [
                            "Open **Quotes & Invoices** and choose **Quotation**, then create a new one.",
                            "Choose the customer, or type a name for somebody not in your list yet.",
                            "Add lines: pick products from your stock, or type a one-off line with its own description and price.",
                            "Set how long the quote is valid for, and add any terms.",
                            "Save, then download or share the PDF.",
                        ],
                    },
                    { p: "The quote carries your shop's name, address, phone, TPIN and your logo. Upload the logo once and it appears on every document from then on." },
                    { tip: "Quote with an expiry date. It protects you when your own costs go up, and it gives the customer a reason to decide." },
                ],
            },
            {
                id: 'quote-to-invoice',
                title: 'Turn a quote into a sale',
                summary: 'When the customer says yes.',
                apps: ['web'],
                keywords: ['invoice', 'issue', 'accept', 'convert', 'sale'],
                blocks: [
                    {
                        steps: [
                            "Open the accepted quote.",
                            "Choose to issue it as an invoice. The lines come across as they are.",
                            "Confirm. SalePilot records it as a sale: stock comes down, revenue and tax are recorded, and the amount goes onto the customer's account as owed.",
                            "Send the invoice to the customer.",
                        ],
                    },
                    { p: "From that point it behaves like any other sale on account. Record payments against it as they come in, and it appears in **Customers owe you** until it is settled." },
                    { warn: "Issue the invoice when you have actually supplied the goods or done the work, not when the quote is accepted. Issuing takes the stock out and counts the revenue." },
                ],
            },
        ],
    },
    {
        id: 'hospitality',
        title: 'Restaurant, bar and cafe',
        icon: 'hospitality',
        summary: 'A menu instead of a product grid, and bills that stay open on the table.',
        articles: [
            {
                id: 'turn-on-hospitality',
                title: 'Switch the till to restaurant mode',
                summary: 'One setting changes the till, and adds the Menu app.',
                apps: ['web'],
                keywords: ['restaurant', 'bar', 'cafe', 'hospitality', 'menu', 'till style', 'tables'],
                blocks: [
                    { p: "A bar does not sell the way a hardware shop does. Drinks go on a tab, a table orders three times over an hour, and the bill is printed before anybody pays." },
                    {
                        steps: [
                            "Open **Settings** and go to **POS & checkout**.",
                            "Set **Till style** to restaurant, bar or cafe.",
                            "Save.",
                        ],
                    },
                    { p: "The till now sells from menu sections rather than a flat product grid, lets you keep bills open and add to them, and can print a bill before payment. The **Menu** app appears in the launcher." },
                    { note: "Switching changes nothing you have already sold. You can switch back, and a shop that has added a coffee counter does not need to re-register." },
                ],
            },
            {
                id: 'build-menu',
                title: 'Build your menu',
                summary: 'Sections, dishes and drinks.',
                apps: ['web'],
                keywords: ['menu', 'sections', 'dishes', 'drinks', 'food', 'upload'],
                blocks: [
                    { p: "Open the **Menu** app. A menu is sections — Starters, Mains, Beers, Soft Drinks — and the items in each. The sections become the tabs across the top of the till, in the order you put them in." },
                    {
                        steps: [
                            "Create your sections first, in the order you want them on the till.",
                            "Add each item to its section with its price.",
                            "Mark anything made to order as such, so it is not treated as something you can run out of.",
                        ],
                    },
                    { p: "If you already have your menu written down, **Upload menu** can take it and build the sections and items for you, which is far faster than typing a hundred lines." },
                    { note: "A menu item is still a product underneath, so everything else in SalePilot — sales reports, margin, the books — treats a plate of nshima exactly as it treats a bag of sugar." },
                ],
            },
            {
                id: 'sold-out',
                title: 'Mark something sold out',
                summary: 'The kitchen runs out of the fish. One tap, and nobody can order it.',
                apps: ['web'],
                keywords: ['sold out', 'finished', '86', 'off the menu', 'run out', 'unavailable', 'out of stock'],
                blocks: [
                    { p: "Food made to order has no stock to count, so nothing else can say you have run out of it. **Sold out** is how you say it." },
                    {
                        steps: [
                            "Open the **Menu** app and find the item.",
                            "Tap the **On** button on its row. It turns red and reads **Sold out**.",
                            "When you have it again, tap it once more.",
                        ],
                    },
                    { p: "A sold-out dish stays exactly where it is on your menu, with its price and its photograph. Customers scanning a table code see it marked **Sold out** and cannot add it, and if somebody is holding an older copy of the menu on their phone, their order is refused and tells them which dish is finished." },
                    { tip: "When you open in the morning, **Everything back on** at the top of the Menu app puts back whatever you ran out of the night before, in one tap." },
                    { note: "It does not stop your own staff ringing it up on the till — if you find one more portion in the back, you can still sell it. Sold out is about what customers can order for themselves." },
                ],
            },
            {
                id: 'open-bills',
                title: 'Open a bill, add to it, settle it',
                summary: 'The way a table or a tab actually works.',
                apps: ['web', 'desktop'],
                keywords: ['bill', 'tab', 'table', 'open', 'settle', 'print bill', 'rounds'],
                blocks: [
                    { p: "A bill is a running order with a name on it — Table 4, or a customer's name at the bar. Unlike a held sale, it lives on the server, so any waiter on any device can add to it or settle it." },
                    {
                        steps: [
                            "Take the order on the till as usual.",
                            "Instead of charging, choose **Save to table** (or **Add to** the bill it came from) and give it a name.",
                            "The till clears and you walk away. The bill stays open.",
                            "To add a round, open the bill, add the items and save again.",
                            "When they ask for the bill, print it from the open bill.",
                            "When they pay, settle the bill: it becomes a normal sale with the payment on it.",
                        ],
                        only: ['web'],
                    },
                    {
                        steps: [
                            "Take the order on the till as usual.",
                            "Instead of charging, choose the save-to-bill button and give the bill a name.",
                            "The till clears and you walk away. The bill stays open.",
                            "To add a round, choose **Open bills**, pick the bill, add the items and save again.",
                            "When they ask for the bill, use **Print bill**.",
                            "When they pay, settle it: it becomes a normal sale with the payment on it.",
                        ],
                        only: ['desktop'],
                    },
                    { warn: "Bills are shared, so they need a connection. With no network you can still ring up and take money, but you cannot open or settle a bill — that is the price of a bill that two waiters can work on at once." },
                    { tip: "Name bills the way your floor is laid out — table numbers, not customer names — and anybody can pick up anybody else's section." },
                ],
            },
            {
                id: 'table-codes',
                title: 'Let customers order from their table',
                summary: 'Print a code per table. They scan it, join, and order.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['qr', 'code', 'scan', 'table order', 'menu', 'member', 'birthday', 'points'],
                blocks: [
                    { p: "A customer at a table can scan a code, read your menu on their own phone, and send their order straight to your till. Before they can order they give you their name, their number and their birthday, which makes them a member of your shop." },
                    {
                        steps: [
                            "Open the **Menu** app and go to **Table codes**.",
                            "Switch **Take orders from the table** on.",
                            "Add a code for each table — **+ 10 tables** does ten at once.",
                            "Choose **Print them all**, cut the cards out and stand one on each table.",
                        ],
                        only: ['web'],
                    },
                    {
                        steps: [
                            "Open the menu behind your initial at the top right of the till and choose **Table codes & offers**.",
                            "Switch **Let customers order from their table** on.",
                            "Add a code for each table — **+ 10 tables** does ten at once.",
                            "Print them, cut the cards out and stand one on each table.",
                        ],
                        only: ['desktop'],
                    },
                    {
                        steps: [
                            "Open **Profile** and choose **Table codes & offers**.",
                            "Switch **Let customers order from their table** on.",
                            "Add a code for each table — **+ 10 tables** does ten at once.",
                            "Choose **Print all** to share or print the cards, then stand one on each table.",
                        ],
                        only: ['android'],
                    },
                    { p: "**What a member gets.** Points on everything they pay for, exactly as if you had put them on the sale yourself, and a discount on an order they send in around their birthday. You set that discount under **Birthday reward** — how much, and how many days either side of the day itself." },
                    { p: "**Offers.** Anything you publish shows on the menu every member sees when they scan in. An offer is an announcement, not a discount: only the birthday reward comes off an order by itself. If you have SMS set up you can text an offer to the members who agreed to hear about them." },
                    { note: "Members are ordinary customers in your customer list — the same records the till, their history and your messages use. Nothing about them lives in a separate place." },
                    { tip: "Renaming or reprinting a code does not change it, so a card already taped to a table keeps working. **Retire** a code to stop it working without losing the orders it took." },
                    { warn: "Switch it off and a scanned code shows nothing at all. That is the way to close table ordering for the night without peeling cards off the tables." },
                ],
            },
            {
                id: 'table-order-queue',
                title: 'Take an order a customer sent in',
                summary: 'The queue at the till: accept, decline, and sell it.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['table order', 'queue', 'accept', 'decline', 'qr', 'order'],
                blocks: [
                    { p: "Orders customers send in from their tables arrive in one list, oldest first, with the table, who sent it, what they asked for and any reward they have been promised." },
                    {
                        steps: [
                            "Open **Orders** from the till menu and stay on the **Table orders** tab. Online-shop orders are on the **Online orders** tab beside it. Keep it open during service — the count beside it is how many tables are waiting.",
                            "Read the order and choose **Accept onto Table 4**. Its lines go on that table's bill, joining a bill already open for that table rather than starting a second one.",
                            "When they ask to pay, recall the bill as usual and settle it. The member and their reward are already on the sale.",
                        ],
                        only: ['web'],
                    },
                    {
                        steps: [
                            "The code button in the top bar shows how many orders are waiting. Open it.",
                            "Read the order and choose **Accept onto the bill**. Its lines go on that table's bill, joining one already open for that table.",
                            "When they ask to pay, open **Open bills**, bring the bill to the till and charge it. The member and their reward are already on the sale.",
                        ],
                        only: ['desktop'],
                    },
                    {
                        steps: [
                            "The code button beside the search box shows how many orders are waiting. Tap it.",
                            "Read the order and tap **Accept**. Its lines come onto the till at the prices the customer was shown, with the member and their reward already on the sale.",
                            "Take payment as usual. The order is marked sold against that sale.",
                        ],
                        only: ['android'],
                    },
                    { p: "**If you cannot serve it**, choose **Decline** and say why — \"kitchen is closed\", \"we've run out\". The customer reads it on their own phone, so nobody sits waiting for food that is not coming." },
                    { note: "Nothing is sold until you settle it. An accepted order is an order you have taken on, and it becomes a sale the moment the money is taken — that is when stock moves and the member earns their points." },
                    { warn: "Table orders are shared between tills, so they need a connection. Without one you can still ring up and take money as normal; you just cannot see or accept the queue." },
                ],
            },
        ],
    },
    {
        id: 'rooms',
        title: 'Rooms and bookings',
        icon: 'rooms',
        summary: 'For a lodge or a guesthouse: rooms, who is in them, and what they earn.',
        articles: [
            {
                id: 'set-up-rooms',
                title: 'Set up your rooms and rates',
                summary: 'Room types, then the rooms themselves.',
                apps: ['web'],
                keywords: ['rooms', 'lodge', 'guesthouse', 'rate', 'room type', 'setup'],
                blocks: [
                    { p: "The **Rooms** app is for a lodge or guesthouse. It is part of the Shop plan and the Branches plan." },
                    { p: "There are two layers. A **room type** is a kind of room with a nightly rate — Standard Double, Executive. A **room** is a physical room of that type, with its number." },
                    {
                        steps: [
                            "Open **Rooms** and go to **Rooms**.",
                            "Create your room types with their nightly rates.",
                            "Add each actual room and say which type it is.",
                        ],
                    },
                    { note: "A room type is a product underneath, filed under a Rooms category and not stock-tracked. That is why a night's stay turns up in your ordinary sales reports and your books without any separate bookkeeping." },
                ],
            },
            {
                id: 'take-booking',
                title: 'Take a booking',
                summary: 'Who, which room, which nights.',
                apps: ['web'],
                keywords: ['booking', 'reservation', 'nights', 'guest', 'check in'],
                blocks: [
                    {
                        steps: [
                            "Open **Rooms**. The floor shows a tile for every room with tonight's guest and state.",
                            "Choose a free room, or go to **Bookings** and create one.",
                            "Put in the guest, the arrival date and how many nights.",
                            "Save.",
                        ],
                    },
                    { p: "SalePilot will not let the same room be booked twice over the same night, however two people try to do it at once. Check-out day is free, so somebody can arrive the same morning another guest leaves." },
                ],
            },
            {
                id: 'check-in-out',
                title: 'Check a guest in and out',
                summary: 'The front desk, and settling the stay.',
                apps: ['web'],
                keywords: ['check in', 'check out', 'front desk', 'arrivals', 'departures', 'settle'],
                blocks: [
                    { p: "**Bookings** is the front desk, split into who is arriving, who is in house, who is leaving, and who never turned up." },
                    {
                        steps: [
                            "On the day, find the guest under arriving and check them in.",
                            "When they leave, check them out and settle the stay.",
                            "Settling puts the nights through as a sale, so tax, the books and the reports all count it the same way they count anything else you sell.",
                        ],
                    },
                    { p: "**What rooms earn** shows your revenue, how full you have been, and the average you got per room — per room and per kind of room, over any period." },
                ],
            },
        ],
    },
    {
        id: 'shops',
        title: 'More than one shop',
        icon: 'shops',
        summary: 'Run several businesses from one login.',
        articles: [
            {
                id: 'multi-shop',
                title: 'Add another shop and switch between them',
                summary: 'One account, several businesses, kept separate.',
                apps: ['web'],
                keywords: ['multi store', 'branches', 'second shop', 'switch', 'businesses'],
                blocks: [
                    { p: "One login can own several shops. Each one keeps its own products, stock, staff, customers and books — they are separate businesses that happen to have the same owner." },
                    {
                        steps: [
                            "Open **My Shops**.",
                            "Choose **Register a new business** and set it up the way you set up the first one.",
                            "To move between them, choose **Switch business** on the shop you want. Everything you then see belongs to that shop.",
                        ],
                    },
                    { p: "The portfolio overview at the top adds up what all the shops did — combined takings, how many sales, and which shops need attention." },
                    { warn: "Each shop is its own subscription. A second shop means a second plan." },
                    { note: "Check which shop you are in before you make changes. The shop's name is shown in the app, and it is the single easiest thing to get wrong when you own two." },
                ],
            },
        ],
    },
];
