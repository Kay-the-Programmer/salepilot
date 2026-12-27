/**
 * GENERATED FILE — do not edit.
 * Source: salepilot/docs/user-guide/ (run `npm run guide:build`)
 *
 * The user guide as the web app sees it: every article tagged for `web`,
 * with per-app paragraphs already resolved.
 */

export type GuideBlockType = 'p' | 'steps' | 'bullets' | 'note' | 'tip' | 'warn';

export interface GuideBlock {
    type: GuideBlockType;
    /** Set for p / note / tip / warn. May contain `**bold**`. */
    text?: string;
    /** Set for steps / bullets. Each item may contain `**bold**`. */
    items?: string[];
}

export interface GuideArticle {
    id: string;
    title: string;
    summary: string;
    keywords: string[];
    blocks: GuideBlock[];
}

export interface GuideSection {
    id: string;
    title: string;
    /** Semantic icon key; each app maps it to its own icon set. */
    icon: string;
    summary: string;
    articles: GuideArticle[];
}

export const GUIDE_SECTIONS: GuideSection[] = [
    {
        "id": "start",
        "title": "Start here",
        "icon": "start",
        "summary": "What SalePilot is, how to get your shop set up, and how to find your way around.",
        "articles": [
            {
                "id": "what-is-salepilot",
                "title": "What SalePilot is",
                "summary": "A till, a stockroom and a set of books for your shop, on whatever device you have.",
                "keywords": [
                    "intro",
                    "overview",
                    "start",
                    "about"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "SalePilot runs the everyday work of a shop. You ring up sales on the till, it takes the items out of your stock as you sell them, it remembers who your customers are and what they owe you, and it keeps a record of the money so that at the end of the week you can see what you actually made."
                    },
                    {
                        "type": "p",
                        "text": "Everything is one shop's worth of information, shared by every device you sign in on. A sale rung up on the Windows till shows in the reports on your phone. A product you add on your phone appears at the counter. You do not copy anything between them."
                    },
                    {
                        "type": "bullets",
                        "items": [
                            "**The web app** runs in a browser on any computer or phone, and holds every part of SalePilot.",
                            "**SalePilot for Windows** is the counter till: selling, refunds, receipts, printers and stock. It is built to keep working when the internet does not.",
                            "**SalePilot for Android** is the till and the stockroom in your pocket, plus your reports."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "Whichever one you are reading this in, this guide only describes the things **this** app can do. The last chapter says where to go for the rest."
                    }
                ]
            },
            {
                "id": "find-your-way",
                "title": "Find your way around",
                "summary": "A few places for everyday work, one Owner section for the rest, and more that appears as your shop grows.",
                "keywords": [
                    "menu",
                    "launcher",
                    "apps",
                    "navigation",
                    "where",
                    "find",
                    "owner",
                    "settings",
                    "hidden",
                    "missing"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Tap **Menu** to see where you can go. The list is short on purpose: the places a shop works in every day, then an **Owner** section for everything you set up once."
                    },
                    {
                        "type": "bullets",
                        "items": [
                            "**Till** — sell and take payment. **Quotes & invoices** live here too.",
                            "**Stock** — what you have and what is running low. **Buy stock** (suppliers and orders) lives here.",
                            "**Reports** — how the shop is doing. Record **Spent money** here. Once you are selling, a **Things to look at** card lists what needs you.",
                            "**Customers** and **Books** — these appear when your shop needs them (see below).",
                            "**Owner** — settings, staff, your plan, your shops, the activity log, help and feedback."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "**Something missing?** A new shop starts with Till, Stock and Reports. **Customers** appears once you save your first customer at the till, and **Books** after two weeks of selling. To see everything straight away, tap **Show them now** at the bottom of the menu. Searching the menu always finds every part of SalePilot."
                    }
                ]
            },
            {
                "id": "create-account",
                "title": "Create your account and your shop",
                "summary": "Sign up, confirm your email, then name your shop.",
                "keywords": [
                    "sign up",
                    "register",
                    "account",
                    "new",
                    "shop",
                    "store"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Setting up has two halves: an account, which is you, and a shop, which is the business. One account can own more than one shop later on, so do not worry about getting that part right now."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open the app and choose **Create an account** (or **Register**).",
                            "Put in your name, your email address, your phone number and a password. Use an email address you can open right now.",
                            "Submit the form. SalePilot sends a code to that email address.",
                            "Open your email, copy the code and type it into the app. If it has not arrived after a minute, check the junk or spam folder, then use **Resend code**.",
                            "Now name the shop: the trading name customers would recognise, the kind of business it is, and the currency you sell in.",
                            "Finish, and you land on your shop."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "You cannot sign in until the email code is confirmed. This is deliberate — the email address is how you get back in if you ever forget your password, so it has to be one that works."
                    },
                    {
                        "type": "p",
                        "text": "You can sign up with a Google account instead, which skips the password and the email code. Choose **Continue with Google** and pick the account you want to use."
                    },
                    {
                        "type": "tip",
                        "text": "Set the currency correctly at the start. It appears on every receipt, report and invoice, and changing it later does not go back and restate what you already sold."
                    }
                ]
            },
            {
                "id": "signing-in",
                "title": "Signing in",
                "summary": "Your email and password, or your Google account.",
                "keywords": [
                    "login",
                    "sign in",
                    "password",
                    "google"
                ],
                "blocks": [
                    {
                        "type": "steps",
                        "items": [
                            "Type the email address you signed up with and your password, then choose **Sign in**.",
                            "If you signed up with Google, choose **Continue with Google** instead and pick that account."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "Forgotten the password? Choose **Forgot password**, type your email address, and SalePilot sends you a link to set a new one. The link works once and expires, so use it when you are ready to type a new password."
                    },
                    {
                        "type": "p",
                        "text": "If the password is right but it still refuses you, read the message carefully. There are only a few reasons it says no: the email address has not been confirmed yet, the shop's subscription has lapsed, or an owner has turned your login off."
                    },
                    {
                        "type": "note",
                        "text": "Staff logins are created by the shop's owner in **Staff**, not by signing up. If you are staff, ask the owner to add you."
                    }
                ]
            },
            {
                "id": "first-hour",
                "title": "Your first hour: set the shop up",
                "summary": "The five things to do before you sell anything.",
                "keywords": [
                    "setup",
                    "first",
                    "checklist",
                    "getting started"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "You can start selling with nothing set up at all, but half an hour spent on these five things makes every number that comes afterwards worth reading."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "**Shop details.** Open **Settings** and fill in the shop name, phone number, address and, if you are registered for tax, your TPIN. This is what prints at the top of a receipt.",
                            "**Currency and tax.** Still in Settings, check the currency symbol and set your tax rate. If your shelf prices already include tax, say so here — it changes how every total is worked out.",
                            "**Your products.** Add what you sell, with the price you sell it at and the price you pay for it. The cost price is what lets SalePilot tell you your profit instead of just your takings.",
                            "**Your opening stock.** Put in how many of each you have right now. From then on SalePilot keeps count as you sell.",
                            "**Your staff.** If other people will use the till, add a login for each of them in **Staff** so that every sale is recorded against the person who rang it up."
                        ]
                    },
                    {
                        "type": "tip",
                        "text": "Do not try to load every product on the first day. Put in the twenty things that sell most, start trading, and add the rest as they come up."
                    }
                ]
            },
            {
                "id": "getting-around-web",
                "title": "Finding your way around",
                "summary": "One launcher, many small apps.",
                "keywords": [
                    "navigation",
                    "menu",
                    "apps",
                    "launcher",
                    "switch"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "SalePilot is not one big screen with a hundred menus. It is a set of small apps, each doing one job, and you move between them from the launcher."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Choose **Menu** (the grid icon) in the side rail, or the menu button at the top on a phone.",
                            "The apps are grouped by the job they do — Sell, Stock, Customers, Money, Setup. Type in the search box to find one by name or by what it does.",
                            "Choose an app and it opens. Your four most-used apps sit at the top under **Suggested**."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "What you see depends on your role and your plan. A cashier sees the Till and little else; an owner sees everything their plan includes."
                    },
                    {
                        "type": "bullets",
                        "items": [
                            "**Till** — sell and take payment.",
                            "**Stock** — what you have and what is running low.",
                            "**Customers** — the customer list, loyalty and WhatsApp.",
                            "**Reports** — how the shop is doing.",
                            "**Buy Stock** — suppliers and the orders you place.",
                            "**Books** — money in, money out, statements and VAT.",
                            "**Expenses** — record what you spend for the shop.",
                            "**Quotes & Invoices** — price offers and bills for customers.",
                            "**Staff** — who can sign in and what they may do.",
                            "**Settings** — shop details, till and receipts."
                        ]
                    },
                    {
                        "type": "tip",
                        "text": "Each app keeps its own side rail of sections. You rarely need to go back to the launcher while you are working inside one."
                    }
                ]
            },
            {
                "id": "trial-and-plan",
                "title": "Your free trial, and what happens after it",
                "summary": "Everything is unlocked while you try it. Then you choose a plan.",
                "keywords": [
                    "trial",
                    "plan",
                    "subscription",
                    "pay",
                    "expired"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "A new shop starts on a free trial with every feature switched on, so you can see the whole thing before deciding what you need. Nothing is charged and no card is held."
                    },
                    {
                        "type": "p",
                        "text": "As the trial nears its end you will see a banner at the top of the screen counting the days left. Tap the banner (or open **Settings** → **Plan & billing**) to see your plan, the price, and how long you have."
                    },
                    {
                        "type": "p",
                        "text": "When the trial ends you pay for one of three plans. There is also a short grace period after a payment is due, so a till never dies in the middle of a trading day over a payment that has not cleared yet."
                    },
                    {
                        "type": "warn",
                        "text": "If payment is not made after the grace period, the shop is locked: the till will not take a sale, because the server refuses every request. Paying unlocks it immediately, with nothing lost."
                    }
                ]
            },
            {
                "id": "install-apps",
                "title": "Install SalePilot on your till or your phone",
                "summary": "Get the Windows till and the Android app.",
                "keywords": [
                    "install",
                    "download",
                    "windows",
                    "desktop",
                    "android",
                    "apk",
                    "pwa"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "The web app works in a browser and needs nothing installed. But a counter till is better off as a proper installed app: it opens faster, it fills the screen, and it is better at carrying on when the internet drops."
                    },
                    {
                        "type": "p",
                        "text": "**On a Windows counter.** Open **Settings** → **POS & checkout** → **Till on Windows** (also in **Help & Guide**) and download the installer, then run it on the till machine. Sign in with the same email and password you use here."
                    },
                    {
                        "type": "p",
                        "text": "**On a phone or tablet.** Open **My Account** and choose **Install app** if you see it; your browser adds SalePilot to the home screen. On Android you can also install the Android app from the same **Desktop App** screen."
                    },
                    {
                        "type": "note",
                        "text": "Installing does not create a second shop or a second set of data. It is the same shop seen from another device."
                    }
                ]
            }
        ]
    },
    {
        "id": "till",
        "title": "Selling at the till",
        "icon": "till",
        "summary": "Ring up a sale, take payment, give a receipt, and handle the awkward ones.",
        "articles": [
            {
                "id": "ring-up-a-sale",
                "title": "Ring up a sale",
                "summary": "Pick the items, choose Charge, tap how they paid. Done.",
                "keywords": [
                    "sale",
                    "sell",
                    "checkout",
                    "pay",
                    "charge",
                    "cash"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "This is the one thing you will do a thousand times, so it is built to be as few taps as possible."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Find the item. Either tap it in the catalogue, type part of its name in the search box, or scan its barcode.",
                            "It appears in the sale on the right. Tap the **+** and **−** beside a line to change how many.",
                            "When the basket is right, choose **Charge**. The button shows the total you are asking for.",
                            "Tap how they paid — **Cash**, **Mobile money**, **Card**, or whatever your shop has set up. For cash, tap **Exact** if they gave the exact amount, or tap a note value and SalePilot works out the change.",
                            "The sale is done. Stock comes down, the money is recorded, and the receipt appears."
                        ]
                    },
                    {
                        "type": "tip",
                        "text": "You do not have to finish a sale to start another. **Hold** parks it and clears the till for the next customer."
                    },
                    {
                        "type": "note",
                        "text": "If an item has run out, SalePilot says so rather than letting you sell stock you do not have. You can still sell it if your shop's settings allow selling into negative stock."
                    }
                ]
            },
            {
                "id": "scan-barcode",
                "title": "Scan a barcode",
                "summary": "A scanner, or the camera on your phone.",
                "keywords": [
                    "barcode",
                    "scan",
                    "scanner",
                    "camera"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "A barcode scanner is the fastest way to build a sale, and SalePilot works with the ordinary cheap kind."
                    },
                    {
                        "type": "p",
                        "text": "**A plug-in or Bluetooth scanner.** It behaves like a keyboard: it types the code and presses Enter. You do not set anything up — just make sure your cursor is not inside a text box, point it at the barcode, and the item drops into the sale. To test it or change how it behaves, open the till menu and choose **Barcode Scanner**."
                    },
                    {
                        "type": "p",
                        "text": "**The camera.** Tap the scan button (the barcode icon) beside the search box, allow the app to use the camera the first time it asks, and hold the code in the frame."
                    },
                    {
                        "type": "p",
                        "text": "If a code matches nothing, SalePilot tells you instead of quietly doing nothing, and offers to add that product there and then — the barcode is carried over, so you do not type it twice."
                    },
                    {
                        "type": "tip",
                        "text": "A barcode belongs to the product, not the sale. Put it on the product once (in **Stock**) and every till in the shop knows it."
                    }
                ]
            },
            {
                "id": "discounts",
                "title": "Give a discount",
                "summary": "An amount off or a percentage off, with a manager's approval if it is a big one.",
                "keywords": [
                    "discount",
                    "off",
                    "reduce",
                    "price",
                    "approval",
                    "override"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "The discount box sits just above the total on the sale. Switch between **%** and an amount, then type the number."
                    },
                    {
                        "type": "p",
                        "text": "Your shop can set a limit on how much a cashier may take off without asking. If the discount goes past that limit, SalePilot asks for a manager's approval before any money is taken:"
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Type the discount. A manager approval box appears.",
                            "A manager types their PIN (not their password).",
                            "The sale carries on, and the approval is recorded against it."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "Each approval is good for that one sale only, and it is written into the activity log with the manager's name. Nobody can approve their own discount quietly."
                    },
                    {
                        "type": "warn",
                        "text": "A discount reduces what you earn, not what the goods cost you. A lot of small discounts is one of the commonest reasons a shop is busy and still not making money — the sales reports show the discount total so you can see it."
                    }
                ]
            },
            {
                "id": "customer-on-sale",
                "title": "Put a customer on the sale",
                "summary": "A name and a phone number, saved as you ring it up.",
                "keywords": [
                    "customer",
                    "phone",
                    "number",
                    "name",
                    "loyalty",
                    "account"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "You do not need a customer to take money. But adding one is what turns a till into something that can chase what you are owed, send a receipt, or reward a regular."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "On the sale, use **Add customer to sale**.",
                            "Start typing their phone number or name. If they have bought before, they appear in the list — tap them and you are done.",
                            "If they are new, type the phone number and the name, then choose **Save to customers**. They are added to your customer list on the spot."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "A phone number is matched on its last nine digits, so 0977 123 456 and +260 977 123 456 find the same person. You do not have to type it the same way every time."
                    },
                    {
                        "type": "tip",
                        "text": "Getting a phone number at the counter is the single most valuable habit you can build. It is what later lets you send a receipt, a statement or an offer."
                    }
                ]
            },
            {
                "id": "payment-methods",
                "title": "Cash, mobile money, card and split payments",
                "summary": "How the tender tiles work, and what to do when one payment is not enough.",
                "keywords": [
                    "cash",
                    "mobile money",
                    "momo",
                    "airtel",
                    "mtn",
                    "card",
                    "split",
                    "tender",
                    "change"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "The tiles on the payment screen are the ways your shop takes money. You choose which ones appear in **Settings**, so a cash-only shop is not looking at a card button all day."
                    },
                    {
                        "type": "p",
                        "text": "The tiles on the payment screen are the ways your shop takes money. The owner chooses which ones appear in the shop's settings."
                    },
                    {
                        "type": "p",
                        "text": "**Cash.** Tap **Exact** when they give the exact amount. Otherwise tap the note they handed over, or type the amount, and the change to give back is shown in large type."
                    },
                    {
                        "type": "p",
                        "text": "**Mobile money.** Choose the method, and if your shop is set up for it you can send a payment prompt to the customer's phone and wait for it to be confirmed. There are optional boxes for the transaction ID from the confirmation SMS and the payer's number, which make a disputed payment much easier to trace later."
                    },
                    {
                        "type": "p",
                        "text": "**Card.** Record the sale as paid by card. The machine itself is separate — SalePilot records what was taken, it does not swipe the card."
                    },
                    {
                        "type": "p",
                        "text": "**More than one method on one sale.** Take the first payment for part of the total; the rest stays owing on the sale and you take a second payment against it. A sale that is not fully paid shows as partly paid in sales history."
                    },
                    {
                        "type": "note",
                        "text": "Every payment is recorded with the method, so your reports can tell you how much of your week came through mobile money and how much was cash in the drawer."
                    }
                ]
            },
            {
                "id": "sell-on-credit",
                "title": "Let a customer pay later",
                "summary": "Put the sale on their account and collect it afterwards.",
                "keywords": [
                    "credit",
                    "account",
                    "owe",
                    "later",
                    "debt",
                    "receivable"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "For a regular you trust — a contractor, a school, a nearby lodge — you can hand over the goods and bill them. The sale is complete, the stock leaves, and the amount sits on that customer's account as money owed to you."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Put the customer on the sale. You cannot sell on credit to nobody.",
                            "Choose **Charge**, then the pay later or account option.",
                            "Choose the day they will pay: 7, 14 or 30 days, or a date of your own. The sale cannot be saved on credit without one.",
                            "The sale completes and their balance goes up by the amount."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "Every morning something is due or overdue, SalePilot puts a notification in your shop saying how much to collect and who to start with. To message the customers themselves, turn on **Debt reminders** under **Customers**, **Follow-ups** in the web app."
                    },
                    {
                        "type": "p",
                        "text": "To collect it, open **Collect** at the top of the till. Whoever should have paid first is on top."
                    },
                    {
                        "type": "p",
                        "text": "A customer can be given a credit limit, and SalePilot will warn you when a sale would take them past it."
                    },
                    {
                        "type": "warn",
                        "text": "Money owed to you is not money you have. The sales reports count it as revenue the moment you hand over the goods, which is correct — but check **Customers owe you** regularly so revenue on paper does not quietly become a debt nobody chases."
                    }
                ]
            },
            {
                "id": "hold-a-sale",
                "title": "Hold a sale and come back to it",
                "summary": "Park a basket, serve somebody else, pick it up again.",
                "keywords": [
                    "hold",
                    "park",
                    "later",
                    "queue",
                    "suspend"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "A customer goes back for one more thing and there are three people behind them. Hold the sale instead of making everyone wait."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Choose **Hold Sale**. The till clears and the basket is kept.",
                            "Serve the next customer normally.",
                            "To bring it back, open **Held Sales** from the till menu and choose it. The items return to the till exactly as they were."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "A held sale lives on the device that held it and nothing has been sold yet — no stock has moved and no money is recorded. It is a basket, not a sale."
                    },
                    {
                        "type": "p",
                        "text": "A restaurant or bar should use open bills instead of holding sales. A bill has a name, lives on the server, and anybody can add to it or settle it."
                    }
                ]
            },
            {
                "id": "refunds",
                "title": "Give money back",
                "summary": "Refund a whole sale or part of one, from the original receipt.",
                "keywords": [
                    "refund",
                    "return",
                    "money back",
                    "reverse",
                    "credit note"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "A refund always starts from the sale it came from. That is what keeps your stock and your takings honest: SalePilot knows what was sold, at what price, with what tax, and puts exactly that back."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Sales History** from the till menu and find the sale. You can search by receipt number, the customer or the date.",
                            "Choose the refund or return option on that sale.",
                            "Tick the lines coming back and how many of each. For a full refund, take everything.",
                            "Say how the money is going back — cash out of the till, or as store credit.",
                            "Confirm. The refund is recorded against the original sale and the stock goes back in."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "The refund then shows in **Sales History** as its own entry, with a minus amount, on the day you gave the money back. The original sale keeps its full amount and is marked **Refunded**. Choose **Refunds** at the top to see only those."
                    },
                    {
                        "type": "note",
                        "text": "The refund is worked out on the server from the original sale, not from today's prices. If the item has gone up since, the customer still gets back what they paid."
                    },
                    {
                        "type": "p",
                        "text": "Your shop can require a manager's approval for refunds. If so, a manager types their PIN before the money moves, and their name is recorded against it."
                    },
                    {
                        "type": "warn",
                        "text": "Only refund goods you have actually taken back, unless you mean to write them off. The stock goes back on the shelf in SalePilot's eyes the moment you confirm."
                    }
                ]
            },
            {
                "id": "exchange",
                "title": "Swap goods for other goods",
                "summary": "An exchange is a return and a sale in one go.",
                "keywords": [
                    "exchange",
                    "swap",
                    "replace",
                    "different size"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Someone brings back a shirt and wants a different size. That is two things at once: the first shirt comes back, the second one goes out, and only the difference in price changes hands."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Refund the item from the original sale in **Sales History**, taking it back as store credit.",
                            "Ring up the replacement item as a new sale.",
                            "Use the store credit against the new sale, and settle the difference either way."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "Doing it this way keeps both halves on the record. Simply handing over a different shirt would leave your stock wrong on two products at once."
                    }
                ]
            },
            {
                "id": "take-payment-on-account",
                "title": "Take a payment against an invoice or an account",
                "summary": "Money coming in that is not a sale.",
                "keywords": [
                    "payment",
                    "settle",
                    "invoice",
                    "account",
                    "owing",
                    "collect"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "When a customer comes in to pay off what they owe, that is not a new sale — nothing leaves the shop. Record it as a payment."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "On the web, open **Collect** at the top of the till. On Windows it is in the same place. On Android, open the unpaid sale from the sales history.",
                            "Find the customer. What they owe and when it was due are shown.",
                            "Type what they are paying and choose how they paid.",
                            "Confirm. Their balance comes down and the money is recorded as received today."
                        ]
                    },
                    {
                        "type": "tip",
                        "text": "Take part payments as they come. A customer who pays K200 off a K900 balance should be recorded today, not when the rest arrives."
                    }
                ]
            },
            {
                "id": "receipts",
                "title": "Receipts: print, send and reprint",
                "summary": "Paper, WhatsApp, or nothing at all.",
                "keywords": [
                    "receipt",
                    "print",
                    "whatsapp",
                    "reprint",
                    "copy",
                    "pdf"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "After a sale, the receipt screen offers every way of handing it over:"
                    },
                    {
                        "type": "bullets",
                        "items": [
                            "**Print** it to a receipt printer.",
                            "**WhatsApp** it to the customer's number, if you put one on the sale.",
                            "**Save as PDF** or share it, which suits a customer who wants it by email.",
                            "Or close it, if they do not want one."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "The receipt carries your shop name, address, phone and TPIN from **Settings**, the cashier who served them, the items with tax shown the way your shop is set up, and the payment method."
                    },
                    {
                        "type": "p",
                        "text": "**To change what happens automatically** after each sale, open **Receipt Details** from the till menu — print every time without asking, show the receipt screen, or neither."
                    },
                    {
                        "type": "p",
                        "text": "**To give somebody a second copy**, open **Sales History**, find the sale and print or send the receipt again. The last sale is also one tap away as **Last Receipt** in the till menu."
                    }
                ]
            },
            {
                "id": "receipt-printer",
                "title": "Set up a receipt printer",
                "summary": "Connect a thermal printer over Bluetooth or a cable, and test it.",
                "keywords": [
                    "printer",
                    "thermal",
                    "bluetooth",
                    "usb",
                    "com port",
                    "58mm",
                    "80mm",
                    "escpos"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "SalePilot prints to the ordinary thermal receipt printers sold everywhere — the 58mm and 80mm kind that speak ESC/POS."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Receipt Printer** from the till menu.",
                            "Choose how the printer is connected — Bluetooth, or a cable.",
                            "Pick your printer from the list. For Bluetooth, pair it with the device first in the system settings.",
                            "Set the paper width to match the roll you actually use: 58mm or 80mm. Getting this wrong is what makes receipts come out cut off or half-width.",
                            "Choose **Test print**. If a slip comes out, you are done."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "Printer settings belong to the device, not the shop. Each till sets up its own printer, which is what you want — they are different machines in different places."
                    },
                    {
                        "type": "p",
                        "text": "You can also have the printer kick the cash drawer open when a cash sale is completed. The setting sits with the other printer options."
                    }
                ]
            },
            {
                "id": "cash-drawer",
                "title": "Open the till in the morning, cash up at night",
                "summary": "A float, the movements in between, and a count that has to match.",
                "keywords": [
                    "cash drawer",
                    "float",
                    "cash up",
                    "x report",
                    "z report",
                    "shift",
                    "count",
                    "short",
                    "over"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "A cash drawer session is a shift. You say what you started with, SalePilot tracks what should have gone in and out, and at the end you count the drawer and see whether it matches."
                    },
                    {
                        "type": "p",
                        "text": "**Opening the till.** Open **Cash Drawer** from the till menu and type your opening float — the notes and coins you are starting with. The session is now open and every cash sale counts towards it."
                    },
                    {
                        "type": "p",
                        "text": "**Money in or out during the shift.** Use the same screen to record anything that is not a sale: cash taken to the bank, a payout, change brought in. If you do not record it, the drawer will not balance at the end and you will not know why."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Cash Drawer** and choose to close the session.",
                            "Count the drawer and type what you actually have, note by note — 4 at K100, 7 at K50, and so on. Counting by denomination is far harder to get wrong than adding the whole drawer in your head.",
                            "Commit the count. Only then does SalePilot show you what it expected, and the difference.",
                            "Print or save the end-of-shift slip if you want a paper record."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "The expected figure is deliberately hidden until after you have committed your count. Being told the answer first is how a short drawer becomes a drawer that is never short."
                    },
                    {
                        "type": "p",
                        "text": "A difference is not an accusation. Small ones happen from change given in a hurry. Large or repeated ones are worth asking about, and the slip tells you which shift and which cashier."
                    }
                ]
            },
            {
                "id": "switch-cashier",
                "title": "Hand the till to somebody else",
                "summary": "Change who is on the till without signing out.",
                "keywords": [
                    "cashier",
                    "switch",
                    "shift",
                    "handover",
                    "pin"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "At a shift change you do not need to sign out of the whole app. Choose **Switch cashier** from the till menu, and the next person identifies themselves with their PIN."
                    },
                    {
                        "type": "p",
                        "text": "From that moment every sale is recorded against them, and their name is the one that prints on the receipt as the person who served the customer."
                    },
                    {
                        "type": "tip",
                        "text": "This is what makes the sales-per-cashier numbers in your reports mean anything. A till where everyone sells under the owner's login cannot tell you who is doing the work."
                    }
                ]
            },
            {
                "id": "offline",
                "title": "Selling when the internet is down",
                "summary": "Keep trading. It catches up by itself.",
                "keywords": [
                    "offline",
                    "internet",
                    "network",
                    "sync",
                    "queue",
                    "data",
                    "down"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "A till that stops when the network does is useless, so SalePilot does not stop. Your products and prices are kept on the device, and a sale rung up with no connection is saved there and sent the moment the connection comes back."
                    },
                    {
                        "type": "p",
                        "text": "While you are offline, the sync indicator changes and tells you how many things are waiting. Keep selling."
                    },
                    {
                        "type": "bullets",
                        "items": [
                            "**Works offline:** ringing up sales, taking cash, printing receipts, looking up products and prices, holding sales, recording expenses.",
                            "**Needs a connection:** anything shared between people and devices as it happens — opening or settling a table bill, taking a room booking, a mobile-money prompt, loading a report, or adding a staff login."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "Tap the sync indicator to see what is waiting to be sent."
                    },
                    {
                        "type": "warn",
                        "text": "Do not uninstall the app or clear its data while the indicator says there is still something waiting. That queue is on the device, and only the device can send it."
                    },
                    {
                        "type": "note",
                        "text": "Every queued sale carries its own identity, so if it is sent twice — a flaky connection, a retry — the server still records exactly one sale. You cannot double up your takings this way."
                    }
                ]
            }
        ]
    },
    {
        "id": "stock",
        "title": "Products and stock",
        "icon": "stock",
        "summary": "What you sell, what it costs you, how many you have, and what is running low.",
        "articles": [
            {
                "id": "add-product",
                "title": "Add a product",
                "summary": "A name, a selling price, a cost price. Everything else is optional.",
                "keywords": [
                    "product",
                    "add",
                    "new",
                    "item",
                    "create",
                    "price"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "A product is anything you sell: a bag of mealie meal, an hour of labour, a room for the night. SalePilot needs very little to get started — you can fill in the rest later."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Stock** and choose **Add product**.",
                            "Type the **name** as you would say it to a customer. This is what appears on the till and on the receipt.",
                            "Choose a **category**. If you have not made any yet, it goes under Uncategorized and you can file it later.",
                            "Say how you buy it. **One at a time**: type what one costs. **By the crate**: type the price of the whole crate and how many are in it, and SalePilot works out the cost of one.",
                            "Put in the **selling price** of one. SalePilot shows the profit on each one, and warns you if one costs more than it sells for.",
                            "Put in how many you have now.",
                            "Read the sentence that sums it up. If it does not sound right, one of the numbers is wrong.",
                            "Choose **Save product**."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "**It checks as you type.** If something looks like a slip (a crate's price as the cost of one, an extra zero, a barcode in the wrong box, an item you already have), a note appears beside it with a button that puts it right. If the number is correct, choose **It's right** and carry on."
                    },
                    {
                        "type": "tip",
                        "text": "The cost price is the one people skip, and it is the most valuable field in the whole app. Without it, SalePilot can tell you your takings but not your profit."
                    },
                    {
                        "type": "p",
                        "text": "Under **More details** are the fields you will want eventually but not today: brand, supplier, description, a photo, weight and size, and your own custom attributes."
                    }
                ]
            },
            {
                "id": "prices-and-margin",
                "title": "Prices, cost and profit",
                "summary": "Why two prices, and what the margin figure is telling you.",
                "keywords": [
                    "price",
                    "cost",
                    "margin",
                    "profit",
                    "markup"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Every product has two prices, and they do two different jobs."
                    },
                    {
                        "type": "bullets",
                        "items": [
                            "**Cost price** — what one costs you to buy or make. It never appears on a receipt and customers never see it.",
                            "**Selling price** — what you charge. This is what appears on the till."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "The difference between them is your profit on one unit. Shown as a percentage of the selling price, that is your margin. A tin that costs you K8 and sells for K10 gives you K2, which is a 20% margin."
                    },
                    {
                        "type": "p",
                        "text": "SalePilot uses the cost price to work out the true profit on every sale and on every report. That is the difference between knowing you took K40,000 last month and knowing you made K7,000."
                    },
                    {
                        "type": "warn",
                        "text": "When your supplier puts their price up, change the cost price. If you leave it at the old figure, every report will tell you that you are making more than you are."
                    }
                ]
            },
            {
                "id": "tax-on-products",
                "title": "Tax on a product",
                "summary": "Standard rate, zero-rated or exempt, and whether your shelf prices already include it.",
                "keywords": [
                    "tax",
                    "vat",
                    "zero rated",
                    "exempt",
                    "inclusive",
                    "tpin"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "If your shop is registered for VAT, two things decide how tax is worked out: the rate that applies to each product, and whether the price on the shelf already has tax in it."
                    },
                    {
                        "type": "p",
                        "text": "**The rate.** On the product, under **Tax treatment**, choose what applies to it — the standard rate, zero-rated, or exempt. Most shops put almost everything on the standard rate and only mark the handful that differ."
                    },
                    {
                        "type": "p",
                        "text": "**Inclusive or exclusive.** In **Settings**, say whether your shelf prices already include tax. In most Zambian retail they do — the price on the shelf is the price the customer pays. If so, SalePilot works backwards out of that price to find the tax, rather than adding tax on top at the till."
                    },
                    {
                        "type": "note",
                        "text": "The till, the receipt, the reports and the VAT return all use the same single calculation, so what the customer paid, what the receipt says and what you declare can never disagree."
                    },
                    {
                        "type": "warn",
                        "text": "Set this up before you start trading, not after. Changing from exclusive to inclusive prices does not restate the sales you have already rung up."
                    }
                ]
            },
            {
                "id": "barcodes",
                "title": "Barcodes",
                "summary": "Put the code on the product once, and every till knows it.",
                "keywords": [
                    "barcode",
                    "sku",
                    "code",
                    "scan",
                    "label"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "A barcode belongs to the product. Record it once and any till in the shop can scan it."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open the product and choose **Edit**.",
                            "Find the **Barcode** box, just under the name.",
                            "Either type the number printed under the bars, or choose **Scan** and scan the item. If another product already has it, you are told which.",
                            "Save."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "For goods that come with a printed barcode, use the manufacturer's code. For loose goods you pack yourself, any code you invent is fine as long as you use it consistently and no two products share one."
                    },
                    {
                        "type": "tip",
                        "text": "If you scan something at the till that SalePilot does not know, it offers to create the product with that barcode already filled in. That is the quickest way to load a new line while you are standing at the counter."
                    }
                ]
            },
            {
                "id": "categories",
                "title": "Categories",
                "summary": "Group what you sell so the till and the reports make sense.",
                "keywords": [
                    "category",
                    "group",
                    "department",
                    "section"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Categories do two jobs: they group the buttons on the till so a cashier can find things, and they group your reports so you can see which part of the shop is earning."
                    },
                    {
                        "type": "p",
                        "text": "Keep them broad and few. Drinks, Groceries, Household, Airtime — not fourteen categories with two products in each."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Stock** and choose **Categories** in the row at the top, or add one straight from the product form.",
                            "Give it a name.",
                            "Save, then choose it on each product that belongs in it."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "A category can also carry which income account its sales go to in the books, which is how a shop with a restaurant keeps food takings separate from shop takings without doing anything extra at the till."
                    }
                ]
            },
            {
                "id": "receive-stock",
                "title": "Add stock when a delivery arrives",
                "summary": "Put in what came, and at what cost.",
                "keywords": [
                    "stock",
                    "delivery",
                    "receive",
                    "add stock",
                    "goods in",
                    "restock"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Every time goods come in, stock has to go up. There are two ways, and which one you use depends on whether you ordered it through SalePilot."
                    },
                    {
                        "type": "p",
                        "text": "**If you raised a purchase order**, receive the order instead — see the chapter on buying stock. That way the bill and the stock match up by themselves."
                    },
                    {
                        "type": "p",
                        "text": "**If you just bought it**, add the stock directly:"
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Stock** and find the product.",
                            "Use the **+ Stock** button on its row, or open the product and choose **Change stock**.",
                            "**Came in** is already chosen. Type how many, or choose **Count in crates**.",
                            "If you paid a different price this time, choose **Price changed?** before you save.",
                            "Save. Stock goes up and the movement is recorded with your name on it."
                        ]
                    },
                    {
                        "type": "tip",
                        "text": "Do it as the delivery is unpacked, not at the end of the week. Stock figures are only as good as the last time somebody told the truth to the app."
                    }
                ]
            },
            {
                "id": "adjust-stock",
                "title": "Correct stock, or write something off",
                "summary": "Breakages, theft, expiry and plain mistakes.",
                "keywords": [
                    "adjust",
                    "write off",
                    "damage",
                    "expired",
                    "shrinkage",
                    "loss",
                    "correct"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Stock goes missing for honest reasons — a bottle breaks, milk goes off, something walks out of the door. Record it, because a stock figure you know is wrong is worse than no stock figure at all."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open the product and choose **Change stock**.",
                            "Choose **Went out**, then what happened: damaged or expired, stolen or missing, or your own use.",
                            "Type how many. You cannot take out more than the app says you have.",
                            "If the number in the app is simply wrong, choose **I counted it** and type what is on the shelf.",
                            "Save."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "Each adjustment is kept with its reason, the date and who did it, and you can see the whole history on the product. That history is how you notice that one line keeps going missing."
                    },
                    {
                        "type": "warn",
                        "text": "Do not fix a wrong stock figure by selling the difference on the till. That records takings you never had and tax you never charged. Use an adjustment."
                    }
                ]
            },
            {
                "id": "stock-take",
                "title": "Count your stock (a stock take)",
                "summary": "Count the shelves, then let SalePilot correct itself to match.",
                "keywords": [
                    "stock take",
                    "count",
                    "audit",
                    "variance",
                    "physical"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "However careful you are, the number in the app drifts away from the number on the shelf. A stock take brings them back together."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Stock** and start a new stock take.",
                            "Go round the shop and type what you actually count for each product. You can scan a barcode to jump straight to a line instead of searching for it.",
                            "Leave anything you have not counted blank. Only what you count is changed.",
                            "When you are finished, finalise the count. SalePilot shows you each difference, then sets your stock to the counted figures."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "A stock take can be left open and carried on later, which matters in a shop that cannot close for the afternoon. You can cancel it instead, and nothing changes."
                    },
                    {
                        "type": "tip",
                        "text": "Count a few categories at a time, often, rather than the whole shop once a year. You find problems while you can still do something about them."
                    },
                    {
                        "type": "warn",
                        "text": "Finalising overwrites the app's figures with yours. Count carefully, and look at the differences before you commit."
                    }
                ]
            },
            {
                "id": "low-stock",
                "title": "Low stock and reorder levels",
                "summary": "Get told before you run out, not after.",
                "keywords": [
                    "low stock",
                    "reorder",
                    "alert",
                    "out of stock",
                    "safety stock",
                    "running low"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Running out of the thing that sells best is the most expensive mistake a small shop makes, and it is entirely avoidable."
                    },
                    {
                        "type": "p",
                        "text": "On each product, fill in **Warn me when I am down to**. For something you sell ten of a day and which takes three days to arrive, thirty is about right, plus a little to be safe."
                    },
                    {
                        "type": "p",
                        "text": "Anything at or below its reorder point shows up in the alerts, on the dashboard, and in the low-stock list you can export and take to your supplier."
                    },
                    {
                        "type": "tip",
                        "text": "Set reorder points on your top twenty lines and leave the rest alone. Twenty useful alerts beat four hundred you learn to ignore."
                    }
                ]
            },
            {
                "id": "stock-helper",
                "title": "Let the Stock helper check your stock",
                "summary": "Reorder levels, prices and stock problems, worked out from your own sales.",
                "keywords": [
                    "autopilot",
                    "stock helper",
                    "reorder point",
                    "suggestion",
                    "price",
                    "margin",
                    "not selling",
                    "dead stock"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "You do not have to work out reorder levels yourself. Open **Stock**, then **Stock helper**. It goes through your sales and shows you three lists:"
                    },
                    {
                        "type": "bullets",
                        "items": [
                            "**Stock problems** — items that have run out, are not selling, or whose count looks wrong, with a button to put each one right.",
                            "**Reorder points** — a better level for each item, based on how fast it sells and how long your supplier takes.",
                            "**Prices** — items whose cost has gone up while the price stayed the same."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "Nothing changes by itself. Tick the suggestions you agree with and confirm, and leave the rest."
                    }
                ]
            },
            {
                "id": "needs-a-look",
                "title": "Fix products that need a look",
                "summary": "Go through items sold at a loss, entered twice, below zero, or missing a price or cost.",
                "keywords": [
                    "mistake",
                    "wrong price",
                    "loss",
                    "duplicate",
                    "twice",
                    "missing cost",
                    "no price",
                    "fix"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "When something in your products looks wrong, a box at the top of **Stock** says how many need a look. It goes away when there is nothing to fix."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Choose **Fix them**. The worst problem opens first, with its fix on the same screen. To start with a particular product, choose **Fix** beside it.",
                            "Correct the price, the cost or the count, then choose **Save and next**. It is saved before the next one opens.",
                            "For an item entered twice, pick the one to keep and say how many there are altogether. The other is archived. If they really are two products, choose **They are different products**.",
                            "Not sure about one? Choose **Skip for now**. To stop, choose **Continue later**. Everything you saved stays saved, and **Fix them** carries on with what is left."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "What you mark as right is remembered on the device you used. If the price or the cost changes later, it is checked again."
                    }
                ]
            },
            {
                "id": "bulk-changes",
                "title": "Change many products at once",
                "summary": "Reprice a whole category, move products, archive what you no longer sell.",
                "keywords": [
                    "bulk",
                    "reprice",
                    "price increase",
                    "archive",
                    "import",
                    "csv",
                    "export"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "When a supplier puts prices up across a range, you do not have to open forty products."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Stock** and tick the products you want to change.",
                            "Choose the repricing action and say how: a percentage up or down, or a fixed amount.",
                            "If some prices would end up below cost, they are listed and left alone unless you tick **Change them anyway**.",
                            "Apply. You are told if any failed."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "The same selection can move products to a different category, or archive them. **Archiving** takes a product off the till without deleting its history, which is what you want for something you no longer stock — the sales you already made still count."
                    },
                    {
                        "type": "p",
                        "text": "**Loading a lot of products at once.** Use **Export CSV** to get a spreadsheet of what you have, fill in rows in the same shape, and use **Import CSV** to load it back. Export first and use that file as your template, rather than building one from scratch. Rows that look like a mistake are listed for you to check before anything is saved."
                    },
                    {
                        "type": "warn",
                        "text": "Check a couple of products after a bulk reprice before you open the shop. A percentage applied to the wrong selection is a bad morning."
                    }
                ]
            },
            {
                "id": "non-stock-items",
                "title": "Things you sell that are not stock",
                "summary": "Services, labour, delivery fees and anything you cannot run out of.",
                "keywords": [
                    "service",
                    "labour",
                    "delivery",
                    "fee",
                    "track stock",
                    "not stocked"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Not everything you sell is a thing on a shelf. A haircut, an hour of labour, a delivery charge and a night in a room are all sold at the till but none of them has a stock level that can go down."
                    },
                    {
                        "type": "p",
                        "text": "For these, turn stock tracking off on the product. It then sells normally, counts towards your takings and your reports, and never shows as out of stock or low."
                    },
                    {
                        "type": "note",
                        "text": "This is the same mechanism the Rooms app uses: a room type is simply a product that is not stock-tracked, which is why a night in a room shows up in your sales reports exactly like a crate of drinks."
                    }
                ]
            },
            {
                "id": "closing-stock",
                "title": "What your stock is worth",
                "summary": "The closing stock report, and why your accountant asks for it.",
                "keywords": [
                    "closing stock",
                    "valuation",
                    "worth",
                    "value",
                    "report",
                    "accountant"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Your stock is money sitting on a shelf. The closing stock report in **Stock** values it at what you paid, product by product, and gives you one total."
                    },
                    {
                        "type": "p",
                        "text": "You need this figure at the end of a period to work out what you really made, and it is normally the first thing an accountant asks for. SalePilot works it out from your cost prices and your stock levels, so it is only as good as those two — which is the real reason to keep cost prices current and to do stock takes."
                    }
                ]
            },
            {
                "id": "wholesale-prices",
                "title": "Sell wholesale and by the carton",
                "summary": "Wholesale prices, cheaper prices for larger quantities, and cartons sold whole.",
                "keywords": [
                    "wholesale",
                    "carton",
                    "dozen",
                    "bulk",
                    "pack",
                    "discount",
                    "price",
                    "quantity"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Switch this on if you also sell in bulk. The till then works out the right price by itself, from who is buying and how many they take."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Stock**, tap **More**, then **Wholesale prices**, and tap **Start selling wholesale**. A **Wholesale** tab now stays in Stock.",
                            "To price everything quickly, set a percentage off and tap **Fill empty boxes**. It skips any price that would not cover what you pay.",
                            "Correct any price by typing over it. Enter goes to the next product. Tap **Save prices**.",
                            "In **Customers**, or at the till, tick **Wholesale buyer** on the people who get your wholesale price. Only an owner or manager can do this."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "To charge less from a certain quantity, or give a carton its own barcode, tap the product's name and use its **Wholesale** section."
                    },
                    {
                        "type": "p",
                        "text": "At the till, tap **Customer** and pick a wholesale buyer from the list. Type the quantity on the line and press Enter to carry on scanning, or tap **+ Carton** to add a whole one."
                    },
                    {
                        "type": "p",
                        "text": "Stock is always counted in single units. A carton of 24 takes 24 off the shelf."
                    }
                ]
            }
        ]
    },
    {
        "id": "customers",
        "title": "Customers",
        "icon": "customers",
        "summary": "Who buys from you, what they owe, and how to keep them coming back.",
        "articles": [
            {
                "id": "add-customer",
                "title": "Add a customer",
                "summary": "A name and a phone number is enough to start.",
                "keywords": [
                    "customer",
                    "add",
                    "new",
                    "contact",
                    "phone"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Most customers get added at the till, which is the right moment — you have them in front of you. You can also add one properly, with everything you know about them."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Customers** and choose to add one.",
                            "Fill in the name and the phone number. Everything else — email, address, a note — is optional.",
                            "Save."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "SalePilot matches a phone number on its last nine digits, so a number typed with the country code and the same number typed without it are treated as the same person. You will not end up with two records for one customer because of how it was typed."
                    }
                ]
            },
            {
                "id": "import-customers",
                "title": "Import customers from your phone",
                "summary": "Bring in the people already in your contacts.",
                "keywords": [
                    "import",
                    "phone contacts",
                    "vcf",
                    "phone book",
                    "customers"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "If they are already in your phone, there is no need to type them again. Phones save contacts as a .vcf file, and SalePilot reads it."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "On your phone, open **Contacts** and export or share the ones you want. Save the .vcf file.",
                            "Open **Customers**.",
                            "Choose **Import**, then **Choose contact file**, and pick the file.",
                            "Tick the ones to add. Nobody is ticked for you, because a phone book is family as well as business.",
                            "Tap the button at the bottom to add them."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "Names, numbers, emails and addresses come in. Photos and private notes do not. If somebody has more than one number, the others are kept in their notes."
                    },
                    {
                        "type": "note",
                        "text": "Anyone whose number or email you already have is marked **Already saved** and is not added twice. You need to be online to import."
                    }
                ]
            },
            {
                "id": "customer-history",
                "title": "What a customer has bought",
                "summary": "Every sale, every payment, in one place.",
                "keywords": [
                    "history",
                    "purchases",
                    "customer",
                    "profile",
                    "statement"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Open any customer in **Customers** and you get their whole story: every sale, what they paid and how, what they still owe, their loyalty points, and any messages you have exchanged."
                    },
                    {
                        "type": "p",
                        "text": "The same page shows their room bookings, quotes and invoices, online and scanned orders, open bills, reward codes, follow-ups, complaints and any debt reminders they were sent. A section only appears when there is something in it."
                    },
                    {
                        "type": "p",
                        "text": "**Tags** are your own labels, such as Builder or Pays late. Add them under the customer's name, then use **Any tag** above the customer list to see everybody with that tag."
                    },
                    {
                        "type": "p",
                        "text": "This is the screen to open before you give someone credit, or when a regular asks what they bought last time."
                    }
                ]
            },
            {
                "id": "customer-accounts",
                "title": "Customer accounts and credit limits",
                "summary": "Let a customer buy now and pay later, without losing track.",
                "keywords": [
                    "credit",
                    "account",
                    "limit",
                    "owe",
                    "debtor",
                    "receivable",
                    "statement"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "A customer account is a running balance: sales you let them take without paying push it up, payments they make bring it down."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open the customer and set a **credit limit** — the most you are prepared to let them owe at any one time.",
                            "Sell to them on account at the till. If a sale would take them past the limit, SalePilot warns you before it completes.",
                            "Record each payment they make against their account."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "**Customers owe you** in the **Books** app lists everybody with a balance and how old each debt is, so you can see at a glance who has been owing for sixty days and who paid last week."
                    },
                    {
                        "type": "p",
                        "text": "You can produce a statement for a customer — a list of what they bought, what they paid, and what is left — and send it to them."
                    },
                    {
                        "type": "tip",
                        "text": "Set a limit for everyone you give credit to, even a limit you think is generous. An account with no limit is how a K500 favour becomes a K12,000 problem."
                    }
                ]
            },
            {
                "id": "debt-reminders",
                "title": "Automatic debt reminders",
                "summary": "Ask for what you are owed without having to remember.",
                "keywords": [
                    "debt",
                    "reminder",
                    "owe",
                    "overdue",
                    "credit",
                    "collect",
                    "automatic"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "SalePilot can message customers who owe you: once shortly before an invoice is due, then every few days after it is late, until they pay or you have asked enough times. It is off until an owner turns it on."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Customers**, then **Follow-ups**, then **Debt reminders**.",
                            "Choose SMS or WhatsApp, and check the wording.",
                            "Set how often to ask, when to stop, and the time of day.",
                            "Look at **Who would be asked today**. Those are the people who will hear from you.",
                            "Turn the switch on."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "A customer gets one message for everything overdue, never more than one a day, and nothing in the evening. The debt is checked again just before each message, so somebody who has just paid is left alone."
                    },
                    {
                        "type": "p",
                        "text": "To leave somebody out, open them and choose **Pause automatic reminders**. A customer who replies STOP on WhatsApp is paused for you, and is taken off offers too."
                    },
                    {
                        "type": "note",
                        "text": "Every credit sale now has a due date. An older one without a date counts as due 30 days after the sale, and you can change that number of days."
                    },
                    {
                        "type": "warn",
                        "text": "Each SMS is charged for, and SMS is part of the Shop plan and above. WhatsApp needs a template approved by Meta; the screen shows the wording to submit."
                    }
                ]
            },
            {
                "id": "follow-ups",
                "title": "Follow-ups and complaints",
                "summary": "What you promised a customer, and what went wrong.",
                "keywords": [
                    "follow-up",
                    "task",
                    "complaint",
                    "call back",
                    "promise",
                    "problem"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "When you promise to ring somebody back or get something in for them, write it down as a follow-up. On the morning it is due, a notice appears in your notifications."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open the customer and choose **Add** beside Follow-ups, or open **Follow-ups** and choose **New follow-up**.",
                            "Say what needs doing, when, and who should do it.",
                            "Tick it off when it is done. The name of whoever did it is kept."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "**Complaints** work the same way. Log what went wrong, then choose **Resolve** and say how you put it right. A complaint is kept even if the customer is later deleted."
                    }
                ]
            },
            {
                "id": "loyalty",
                "title": "Loyalty points and rewards",
                "summary": "Give regulars a reason to come back to you.",
                "keywords": [
                    "loyalty",
                    "points",
                    "rewards",
                    "regulars",
                    "discount"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "The **Loyalty** section of **Customers** lets you give points for spending and let customers trade them in."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Customers** and go to **Loyalty**.",
                            "Set how points are earned — for example one point for every Kwacha spent.",
                            "Set what points are worth when they are redeemed.",
                            "Save. From then on, any sale with a customer attached earns them points automatically."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "A customer's points show on their profile and at the till when you attach them to a sale, so a cashier can offer to use them."
                    },
                    {
                        "type": "warn",
                        "text": "A reward is a discount: it comes out of your margin. Work out what you can afford to give back before you set the rate, not afterwards."
                    }
                ]
            },
            {
                "id": "whatsapp",
                "title": "WhatsApp your customers",
                "summary": "Receipts, replies and a shared inbox.",
                "keywords": [
                    "whatsapp",
                    "message",
                    "chat",
                    "inbox",
                    "receipt",
                    "reply"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Most customers would rather have a receipt on WhatsApp than on paper, and most would rather ask a question there than ring. The **WhatsApp** section of **Customers** is a shared inbox for exactly that."
                    },
                    {
                        "type": "p",
                        "text": "**Sending a receipt** needs nothing set up: finish a sale with a phone number on it and choose the WhatsApp option on the receipt screen."
                    },
                    {
                        "type": "p",
                        "text": "**The two-way inbox** needs your shop's WhatsApp Business number connected. Once it is, messages customers send arrive in the inbox, anybody with permission can answer, and the whole conversation is kept against that customer."
                    },
                    {
                        "type": "warn",
                        "text": "If the top of the screen says **Replies not working**, you can send but nothing customers write back reaches you. Choose **Fix it**: the App Secret from your Meta app is missing or is not the right one."
                    },
                    {
                        "type": "p",
                        "text": "**Automatic replies** are off until you turn them on under **Connect**. While they are on, an AI assistant answers customers for you; while they are off, messages wait in the inbox for your staff."
                    },
                    {
                        "type": "p",
                        "text": "**Offers go only to customers who said yes.** Tick **Agreed to hear about offers** when you add or edit a customer. Broadcasts and campaigns leave everybody else out, and a customer who replies STOP is taken off for you."
                    },
                    {
                        "type": "note",
                        "text": "WhatsApp delivers ordinary text only to somebody who wrote to you in the last 24 hours. To reach anybody else, such as customers who have gone quiet, send a template approved in WhatsApp Manager."
                    },
                    {
                        "type": "note",
                        "text": "Because the conversation hangs off the customer record, the next person to serve them can see what was already discussed. That is the point of a shared inbox rather than somebody's personal phone."
                    }
                ]
            },
            {
                "id": "sms",
                "title": "Send an SMS",
                "summary": "For the customers who are not on WhatsApp.",
                "keywords": [
                    "sms",
                    "text",
                    "message",
                    "reminder"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "SMS reaches a phone that has no internet, which makes it the right tool for a payment reminder or a short notice. It is part of the Shop plan and above."
                    },
                    {
                        "type": "p",
                        "text": "Messages go out under your shop's name, so the customer can see who it is from rather than a number they do not recognise. The name is set in **Settings**."
                    },
                    {
                        "type": "tip",
                        "text": "Keep it to one message and put the point in the first line. A reminder that says what is owed and by when does its job; a paragraph does not get read."
                    }
                ]
            },
            {
                "id": "customer-insights",
                "title": "Who your best customers are",
                "summary": "Insights, without you having to work anything out.",
                "keywords": [
                    "insights",
                    "best customers",
                    "segments",
                    "analytics",
                    "repeat"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "The insights further down the **Customers** dashboard read your sales and tells you things you would otherwise have to guess: who spends the most, who has not been in for a while, and how many customers come back."
                    },
                    {
                        "type": "p",
                        "text": "The most useful list is usually the regulars who have gone quiet. A short message to ten of those is worth more than an advert to a thousand strangers."
                    }
                ]
            }
        ]
    },
    {
        "id": "buying",
        "title": "Buying stock",
        "icon": "buying",
        "summary": "Your suppliers, the orders you place with them, and the bills that follow.",
        "articles": [
            {
                "id": "suppliers",
                "title": "Add a supplier",
                "summary": "Who you buy from, and how to reach them.",
                "keywords": [
                    "supplier",
                    "vendor",
                    "wholesaler",
                    "add"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "A supplier is anybody you buy from — a wholesaler, a farmer, a distributor. Recording them means an order takes two taps instead of a phone call and a notebook."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Buy Stock** and go to **Suppliers**.",
                            "Choose to add a supplier.",
                            "Fill in the name and a phone number. Add the contact person, email and address if you have them.",
                            "Save."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "Open any supplier afterwards to see everything you have ordered from them, what you have received, and what you still owe them."
                    },
                    {
                        "type": "tip",
                        "text": "Put the supplier on each product you buy from them. The reorder suggestions then group what is running low by supplier, which is how one order becomes one phone call."
                    }
                ]
            },
            {
                "id": "import-suppliers",
                "title": "Import suppliers from your phone",
                "summary": "Bring in the people you already buy from.",
                "keywords": [
                    "import",
                    "phone contacts",
                    "vcf",
                    "phone book",
                    "supplier"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "If they are already in your phone, there is no need to type them again. Phones save contacts as a .vcf file, and SalePilot reads it."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "On your phone, open **Contacts** and export or share the ones you want. Save the .vcf file.",
                            "Open **Buy Stock** and go to **Suppliers**.",
                            "Choose **Import**, then **Choose contact file**, and pick the file.",
                            "Tick the ones to add. Nobody is ticked for you, because a phone book is family as well as business.",
                            "Tap the button at the bottom to add them."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "A contact with a company is saved under the company, with the person as who to ask for. Photos and private notes are left out."
                    },
                    {
                        "type": "note",
                        "text": "Anyone whose number or email you already have is marked **Already saved** and is not added twice. You need to be online to import."
                    }
                ]
            },
            {
                "id": "purchase-order",
                "title": "Place an order with a supplier",
                "summary": "A purchase order is a written record of what you asked for.",
                "keywords": [
                    "purchase order",
                    "po",
                    "order",
                    "buy",
                    "restock"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "A purchase order says what you ordered, from whom, at what price. It is worth raising even for an order you place over the phone, because when the delivery arrives you can check it against something instead of remembering."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Buy Stock** and go to **Orders**.",
                            "Start a new order and choose the supplier.",
                            "Add each product and how many you want. The cost price you last paid is filled in for you — change it if the supplier has quoted differently.",
                            "Save the order. You can send it to the supplier as a PDF."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "An order moves through states as real life happens to it: raised, then part-received, then fully received. Nothing is added to your stock until you receive it."
                    }
                ]
            },
            {
                "id": "receive-order",
                "title": "Receive a delivery against an order",
                "summary": "Tick off what actually arrived — not what you ordered.",
                "keywords": [
                    "receive",
                    "delivery",
                    "goods received",
                    "short delivery",
                    "po"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Suppliers short-deliver. Receiving is where you record what came, which is often not what you asked for."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Buy Stock**, go to **Orders** and open the order.",
                            "Choose to receive it.",
                            "For each line, type how many actually arrived. Leave a line at zero if none of it came.",
                            "Confirm. Those quantities go into your stock, and the order shows as part- or fully received."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "You can receive the same order more than once, as the rest of it turns up. Each receipt adds to your stock on the day it happened."
                    },
                    {
                        "type": "note",
                        "text": "The supplier's bill follows what you received, not what you ordered. That is deliberate: you should never be invoiced in SalePilot for goods that did not arrive."
                    },
                    {
                        "type": "warn",
                        "text": "Receive the delivery on the day it arrives. Receiving a Monday delivery on Friday means your stock was wrong for four days, and so was every reorder alert in between."
                    }
                ]
            },
            {
                "id": "reorder-suggestions",
                "title": "Let SalePilot tell you what to buy",
                "summary": "What is running low, grouped by supplier, in two taps.",
                "keywords": [
                    "reorder",
                    "suggestions",
                    "buy stock",
                    "low stock",
                    "auto"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "SalePilot already knows what you have, what sells and how fast. The **Buy stock** action on the **Buy Stock** dashboard turns that into a list of what to order."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Buy Stock**. The dashboard shows how many lines are running low.",
                            "Choose **Buy stock**. Everything at or below its reorder point is listed, with a suggested quantity, grouped by the supplier you buy it from.",
                            "Adjust any quantity you disagree with, or take a line out.",
                            "Place the orders. One draft purchase order is created per supplier."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "The suggestion uses the same reorder rule the alerts use, so the two can never disagree with each other."
                    },
                    {
                        "type": "note",
                        "text": "Reorder suggestions are part of the Shop plan and above."
                    },
                    {
                        "type": "tip",
                        "text": "Treat the suggested quantity as a starting point. It does not know that Christmas is coming or that the road to the wholesaler is closed."
                    }
                ]
            },
            {
                "id": "supplier-bills",
                "title": "Supplier bills and paying them",
                "summary": "What you owe, to whom, and by when.",
                "keywords": [
                    "bill",
                    "invoice",
                    "supplier",
                    "payable",
                    "pay",
                    "owe",
                    "due"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "When a supplier invoices you for goods you have received, record the bill. It then sits in **Bills to pay** in the **Books** app until you pay it."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Books** and go to **Bills to pay**.",
                            "Add the bill: the supplier, their invoice number, the amount and the date it is due.",
                            "Save. It appears in the list of what you owe.",
                            "When you pay it, record the payment against the bill and say how you paid."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "The list shows you how old each bill is, so you can see what is about to go overdue rather than finding out when the supplier rings."
                    },
                    {
                        "type": "note",
                        "text": "A bill and the goods are two separate events. The goods going onto your shelf and the invoice arriving often happen days apart, and SalePilot keeps both dates — which is why your stock can be right while a bill is still outstanding."
                    }
                ]
            }
        ]
    },
    {
        "id": "money",
        "title": "Money and reports",
        "icon": "money",
        "summary": "What you took, what you spent, what you actually made, and what to tell the tax office.",
        "articles": [
            {
                "id": "dashboard-numbers",
                "title": "What the numbers on your dashboard mean",
                "summary": "Takings, profit and margin are three different things.",
                "keywords": [
                    "dashboard",
                    "revenue",
                    "profit",
                    "margin",
                    "takings",
                    "reports",
                    "numbers"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "The figures at the top of your dashboard are the health of the shop in five numbers. They are worth understanding properly, because three of them are routinely confused with each other."
                    },
                    {
                        "type": "bullets",
                        "items": [
                            "**Sales** (or revenue) — what you sold, at the price you sold it for, before tax and after discounts. This is not your profit and it is not what is in the drawer.",
                            "**Cost of goods** — what those same goods cost you to buy. This comes from the cost prices on your products.",
                            "**Gross profit** — sales minus cost of goods. This is the money the shop actually generated.",
                            "**Margin** — gross profit as a percentage of sales. Useful because it is comparable between a quiet week and a busy one.",
                            "**Expenses** — rent, wages, transport, airtime. Gross profit minus expenses is what you really made."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "The dashboard opens on four figures: **Net sales** (what you sold less what you refunded, before tax), **Net profit**, **Total expenses** and **Outstanding**. A loss turns the profit card red. Tap **Net profit** to see **How the figures add up**, every step from sales made to net profit, and tap a line to open the records behind it."
                    },
                    {
                        "type": "p",
                        "text": "**Outstanding** is everything customers owe you today, whatever period you picked. Tap it to see who owes."
                    },
                    {
                        "type": "p",
                        "text": "**Discrepancies** counts things that do not match: a till that closed short or over, or stock and balances that differ from your books. It is a list to check, not money added to or taken from your profit."
                    },
                    {
                        "type": "p",
                        "text": "**Business health** sums up what needs looking after: stock that is out or running low, customer accounts, and open bills if your shop uses them. Tap a card to open the list. **Additional insights** at the bottom holds the rest, closed until you want it: cost of stock sold, gross profit and margin, refunds, VAT, stock value, expiring stock, average sale and new customers."
                    },
                    {
                        "type": "p",
                        "text": "A sale counts on the day you handed over the goods, whether the customer paid cash or took it on account. That is the honest way to measure a shop, but it means your revenue figure and your cash figure will not match — and should not."
                    },
                    {
                        "type": "p",
                        "text": "Change the period with the date picker at the top. Today, this week, this month, or any range you choose."
                    },
                    {
                        "type": "warn",
                        "text": "If your cost prices are missing or out of date, profit and margin are fiction while sales stays correct. That is the single commonest reason the dashboard looks wrong."
                    }
                ]
            },
            {
                "id": "sales-reports",
                "title": "Sales reports",
                "summary": "What sold, when, to whom, and by which cashier.",
                "keywords": [
                    "sales report",
                    "reports",
                    "history",
                    "cashier",
                    "daily",
                    "export"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Open **Reports** for the detail behind the headline figures."
                    },
                    {
                        "type": "bullets",
                        "items": [
                            "**Recent transactions**, then **View all** — every sale in the period, with its payment method, its cashier and its customer. Search it, filter it, open any sale to see the lines.",
                            "**View products sold** — how many of each product you sold and what each one earned, with a **PDF** and a **CSV** button. Sort by profit as well as by units: the best seller is not always the best earner.",
                            "**Who took the money** — sales, discounts and refunds for each person. It shows in **Additional insights** once two or more people have sold."
                        ]
                    },
                    {
                        "type": "tip",
                        "text": "The list of what has not sold is the most valuable report in the app and the least read. Money tied up in stock nobody wants is money you cannot spend on stock they do."
                    },
                    {
                        "type": "p",
                        "text": "**Sales report** at the top of the dashboard saves the period you picked as a PDF: every product sold, its sales and its profit, down to your net sales."
                    }
                ]
            },
            {
                "id": "record-expenses",
                "title": "Record what you spend",
                "summary": "Rent, transport, airtime, wages — everything that is not stock.",
                "keywords": [
                    "expense",
                    "spend",
                    "cost",
                    "rent",
                    "transport",
                    "petty cash",
                    "overhead"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Your takings minus the cost of your goods is not your profit, because the shop costs money to run. Recording expenses is what turns a sales figure into an answer to the question of whether the business is working."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Expenses** and choose **Record expense**.",
                            "Type the amount and choose what it was for — rent, transport, supplies, and so on.",
                            "Add a short note so that it still makes sense in three months, check how it was paid, and save."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "The page shows what you spent in the period you pick, where it went, and every expense behind it. Tap a category to see only that one. The owner can open any expense to correct or delete it."
                    },
                    {
                        "type": "p",
                        "text": "Took something and will pay later? Record it as **On account (pay later)**. **Still to pay** shows what you owe, from any month. When you pay, open the expense and choose **Mark as paid**."
                    },
                    {
                        "type": "p",
                        "text": "For a printed or emailed copy choose **PDF report**, pick the period (a month, a quarter, a year or your own dates) and download it."
                    },
                    {
                        "type": "p",
                        "text": "Each kind of expense is tied to an account in the books, so recording it here also puts it in the right place in your ledger without you thinking about accounting at all."
                    },
                    {
                        "type": "p",
                        "text": "A cost that comes out of the till in cash — a delivery fee, a bag of ice — should be recorded here, not left as a difference in the drawer at cash-up."
                    },
                    {
                        "type": "tip",
                        "text": "Record expenses the day they happen. A notebook you write up at month end always ends up missing a third of them, and the third you forget is why your profit looks better than your bank balance."
                    }
                ]
            },
            {
                "id": "recurring-expenses",
                "title": "Costs that come every month",
                "summary": "Rent and wages, entered once.",
                "keywords": [
                    "recurring",
                    "monthly",
                    "rent",
                    "salary",
                    "subscription",
                    "standing"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Rent, wages, a water bill and your own SalePilot subscription happen every month for the same amount. Set them up once in **Expenses** and they are recorded for you each month instead of being forgotten."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Expenses** and go to **Monthly**.",
                            "Choose **Add**: the amount, what it is for, and how often it comes: every month, or weekly, every 3 months or yearly.",
                            "Save. It is recorded on schedule from then on."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "Review these twice a year. A recurring expense for something you stopped paying for quietly understates your profit for as long as nobody notices."
                    }
                ]
            },
            {
                "id": "books-overview",
                "title": "The books, in plain language",
                "summary": "What the Books app is for, and what you need to touch.",
                "keywords": [
                    "books",
                    "accounting",
                    "ledger",
                    "double entry",
                    "accounts",
                    "journal"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "**Books** is proper double-entry accounting, which is the thing you would otherwise pay somebody a few hundred Kwacha a month to keep. The good news is that it mostly keeps itself: every sale, refund, expense, bill and payment you record anywhere in SalePilot posts itself into the ledger."
                    },
                    {
                        "type": "p",
                        "text": "You do not need to understand accounting to use the parts that matter. These are the sections, and what each is for:"
                    },
                    {
                        "type": "bullets",
                        "items": [
                            "**Overview** — the health of the books at a glance, and a warning if something does not add up.",
                            "**Reports** — your profit and loss, your balance sheet, and the money that came in and went out. This is the part your bank or a lender will ask for.",
                            "**Customers owe you** — everybody with an unpaid balance, oldest first.",
                            "**Bills to pay** — everybody you owe, with due dates.",
                            "**Expenses** — a report of what you spent, by account. You record the spending itself in the **Expenses** app.",
                            "**Tax (VAT)** — the figures for your return.",
                            "**Advanced** — the **Accounts** (the categories money is filed under; set up for you, change them only if you know why) and the **Journal** (every entry the system has made). Most shops never need these; they open out when you tap **Advanced**."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "Books is part of the Shop plan and above."
                    },
                    {
                        "type": "warn",
                        "text": "Avoid making manual journal entries unless an accountant has told you exactly what to enter. Everything else in the app posts correctly on its own, and a hand-made entry is the one thing that can put the books out."
                    }
                ]
            },
            {
                "id": "profit-and-loss",
                "title": "Your profit, and the money in and out",
                "summary": "The two statements that answer different questions.",
                "keywords": [
                    "profit and loss",
                    "p&l",
                    "income statement",
                    "cash flow",
                    "statement"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "**Profit & loss** and **Money in & out** both live under **Reports** in **Books**, and people often expect them to agree. They answer different questions, so they will not."
                    },
                    {
                        "type": "p",
                        "text": "**Profit and loss** asks: did the shop earn more than it spent over this period? It counts a sale when the goods left, whether or not the money has arrived."
                    },
                    {
                        "type": "p",
                        "text": "**Money in & out** asks: did more money come in than went out? It counts money when it actually moved, and shows Cash, Mobile Money and Bank separately."
                    },
                    {
                        "type": "p",
                        "text": "A shop can be profitable and still run out of cash — that is what happens when customers owe you and you have paid your suppliers. Reading both is how you see it coming."
                    },
                    {
                        "type": "p",
                        "text": "Tap **Export** to download either one as a spreadsheet file for a bank, a landlord or an accountant."
                    }
                ]
            },
            {
                "id": "vat-return",
                "title": "Work out your VAT",
                "summary": "What you charged, what you were charged, and the difference.",
                "keywords": [
                    "vat",
                    "tax",
                    "return",
                    "zra",
                    "output",
                    "input",
                    "tpin"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "If your shop is registered for VAT, **Tax (VAT)** in **Books** adds up the period for you:"
                    },
                    {
                        "type": "bullets",
                        "items": [
                            "**Output tax** — the VAT in the sales you made.",
                            "**Input tax** — the VAT in the purchases and expenses you were charged.",
                            "**The difference** — what you owe, or what you are owed back."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "A month you have already declared does not change when you cancel one of its sales later. The VAT on that sale comes off in the month you cancelled it, and the report shows it on its own line."
                    },
                    {
                        "type": "p",
                        "text": "These come from the same tax calculation the till used on each sale, so the figure you declare is the one your customers were actually charged."
                    },
                    {
                        "type": "warn",
                        "text": "SalePilot works out the numbers; it does not file your return. Check them against your own records and file through the proper channel."
                    },
                    {
                        "type": "tip",
                        "text": "The figures are only right if products carry the correct tax treatment and your expenses are recorded. A shop that never records a purchase will overstate what it owes."
                    }
                ]
            },
            {
                "id": "period-lock",
                "title": "Close off a month so it cannot change",
                "summary": "Lock a period once it has been reported on.",
                "keywords": [
                    "lock",
                    "close",
                    "period",
                    "month end",
                    "audit"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Once you have declared a month's VAT or shown the figures to somebody, you do not want last month quietly changing. Locking the period stops anything being added to or altered before that date."
                    },
                    {
                        "type": "p",
                        "text": "A correction after a lock is made in the current period instead, which is how accounting is supposed to work — the old statement stays the one you showed people, and the fix is visible as a fix."
                    }
                ]
            },
            {
                "id": "ask-salepilot",
                "title": "Insights: ask about your own shop",
                "summary": "Questions in ordinary words, answered from your own numbers.",
                "keywords": [
                    "ai",
                    "assistant",
                    "ask",
                    "questions",
                    "help",
                    "insight"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "The assistant button (bottom corner of every app) lets you ask about your own shop in ordinary words instead of hunting through reports. Try things like what sold best last week, which customers owe me the most, or how does this month compare with last month. Every answer is worked out from your own figures, so the same question always comes back the same way."
                    },
                    {
                        "type": "p",
                        "text": "It reads your shop's data to answer, so the answers are about your shop and not general advice. Every plan includes a monthly allowance of questions; the bigger plans include more."
                    },
                    {
                        "type": "note",
                        "text": "It can also write a product description for you, which saves time when you are loading a lot of new lines."
                    },
                    {
                        "type": "warn",
                        "text": "Check anything you are going to act on against the report it came from. It is a quick way to find a number, not a replacement for your books."
                    }
                ]
            }
        ]
    },
    {
        "id": "docs",
        "title": "Quotes and invoices",
        "icon": "docs",
        "summary": "Price offers, bills, delivery notes — the paperwork a business customer expects.",
        "articles": [
            {
                "id": "quote-vs-invoice",
                "title": "When to use a quote and when to use an invoice",
                "summary": "A quote is an offer. An invoice is a bill for something you have done.",
                "keywords": [
                    "quote",
                    "quotation",
                    "invoice",
                    "proforma",
                    "difference"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Customers who are not paying cash at a counter want paperwork, and there is an order to it."
                    },
                    {
                        "type": "bullets",
                        "items": [
                            "**A quotation** is an offer: this is what it would cost. It commits nothing, moves no stock and changes no books.",
                            "**An invoice** is a bill: you have supplied the goods or the service and this is what is owed.",
                            "**A delivery note** says what was handed over, with no prices on it.",
                            "**A receipt** confirms money was received."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "Making a quote or an invoice in the **Quotes & Invoices** app does not touch your stock or your books. Only issuing the invoice does — and that goes through the same route as a till sale, so a sale is a sale however it was made."
                    }
                ]
            },
            {
                "id": "make-a-quote",
                "title": "Make a quote",
                "summary": "Price up a job and send it as a PDF.",
                "keywords": [
                    "quote",
                    "quotation",
                    "pdf",
                    "send",
                    "price"
                ],
                "blocks": [
                    {
                        "type": "steps",
                        "items": [
                            "Open **Quotes & Invoices** and choose **Quotation**, then create a new one.",
                            "Choose the customer, or type a name for somebody not in your list yet.",
                            "Add lines: pick products from your stock, or type a one-off line with its own description and price.",
                            "Set how long the quote is valid for, and add any terms.",
                            "Save, then download or share the PDF."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "The quote carries your shop's name, address, phone, TPIN and your logo. Upload the logo once and it appears on every document from then on."
                    },
                    {
                        "type": "tip",
                        "text": "Quote with an expiry date. It protects you when your own costs go up, and it gives the customer a reason to decide."
                    }
                ]
            },
            {
                "id": "quote-to-invoice",
                "title": "Turn a quote into a sale",
                "summary": "When the customer says yes.",
                "keywords": [
                    "invoice",
                    "issue",
                    "accept",
                    "convert",
                    "sale"
                ],
                "blocks": [
                    {
                        "type": "steps",
                        "items": [
                            "Open the accepted quote.",
                            "Choose to issue it as an invoice. The lines come across as they are.",
                            "Confirm. SalePilot records it as a sale: stock comes down, revenue and tax are recorded, and the amount goes onto the customer's account as owed.",
                            "Send the invoice to the customer."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "From that point it behaves like any other sale on account. Record payments against it as they come in, and it appears in **Customers owe you** until it is settled."
                    },
                    {
                        "type": "warn",
                        "text": "Issue the invoice when you have actually supplied the goods or done the work, not when the quote is accepted. Issuing takes the stock out and counts the revenue."
                    }
                ]
            }
        ]
    },
    {
        "id": "hospitality",
        "title": "Restaurant, bar and cafe",
        "icon": "hospitality",
        "summary": "A menu instead of a product grid, and bills that stay open on the table.",
        "articles": [
            {
                "id": "turn-on-hospitality",
                "title": "Switch the till to restaurant mode",
                "summary": "One setting changes the till, and adds the Menu app.",
                "keywords": [
                    "restaurant",
                    "bar",
                    "cafe",
                    "hospitality",
                    "menu",
                    "till style",
                    "tables"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "A bar does not sell the way a hardware shop does. Drinks go on a tab, a table orders three times over an hour, and the bill is printed before anybody pays."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Settings** and go to **POS & checkout**.",
                            "Set **Till style** to restaurant, bar or cafe.",
                            "Save."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "The till now sells from menu sections rather than a flat product grid, lets you keep bills open and add to them, and can print a bill before payment. The **Menu** app appears in the launcher."
                    },
                    {
                        "type": "note",
                        "text": "Switching changes nothing you have already sold. You can switch back, and a shop that has added a coffee counter does not need to re-register."
                    }
                ]
            },
            {
                "id": "build-menu",
                "title": "Build your menu",
                "summary": "Sections, dishes and drinks.",
                "keywords": [
                    "menu",
                    "sections",
                    "dishes",
                    "drinks",
                    "food",
                    "upload"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Open the **Menu** app. A menu is sections — Starters, Mains, Beers, Soft Drinks — and the items in each. The sections become the tabs across the top of the till, in the order you put them in."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Create your sections first, in the order you want them on the till.",
                            "Add each item to its section with its price.",
                            "Mark anything made to order as such, so it is not treated as something you can run out of."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "If you already have your menu written down, **Upload menu** can take it and build the sections and items for you, which is far faster than typing a hundred lines."
                    },
                    {
                        "type": "note",
                        "text": "A menu item is still a product underneath, so everything else in SalePilot — sales reports, margin, the books — treats a plate of nshima exactly as it treats a bag of sugar."
                    }
                ]
            },
            {
                "id": "sold-out",
                "title": "Mark something sold out",
                "summary": "The kitchen runs out of the fish. One tap, and nobody can order it.",
                "keywords": [
                    "sold out",
                    "finished",
                    "86",
                    "off the menu",
                    "run out",
                    "unavailable",
                    "out of stock"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Food made to order has no stock to count, so nothing else can say you have run out of it. **Sold out** is how you say it."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open the **Menu** app and find the item.",
                            "Tap the **On** button on its row. It turns red and reads **Sold out**.",
                            "When you have it again, tap it once more."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "A sold-out dish stays exactly where it is on your menu, with its price and its photograph. Customers scanning a table code see it marked **Sold out** and cannot add it, and if somebody is holding an older copy of the menu on their phone, their order is refused and tells them which dish is finished."
                    },
                    {
                        "type": "tip",
                        "text": "When you open in the morning, **Everything back on** at the top of the Menu app puts back whatever you ran out of the night before, in one tap."
                    },
                    {
                        "type": "note",
                        "text": "It does not stop your own staff ringing it up on the till — if you find one more portion in the back, you can still sell it. Sold out is about what customers can order for themselves."
                    }
                ]
            },
            {
                "id": "open-bills",
                "title": "Open a bill, add to it, settle it",
                "summary": "The way a table or a tab actually works.",
                "keywords": [
                    "bill",
                    "tab",
                    "table",
                    "open",
                    "settle",
                    "print bill",
                    "rounds"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "A bill is a running order with a name on it — Table 4, or a customer's name at the bar. Unlike a held sale, it lives on the server, so any waiter on any device can add to it or settle it."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Take the order on the till as usual.",
                            "Instead of charging, choose **Save to table** (or **Add to** the bill it came from) and give it a name.",
                            "The till clears and you walk away. The bill stays open.",
                            "To add a round, open the bill, add the items and save again.",
                            "When they ask for the bill, print it from the open bill.",
                            "When they pay, settle the bill: it becomes a normal sale with the payment on it."
                        ]
                    },
                    {
                        "type": "warn",
                        "text": "Bills are shared, so they need a connection. With no network you can still ring up and take money, but you cannot open or settle a bill — that is the price of a bill that two waiters can work on at once."
                    },
                    {
                        "type": "tip",
                        "text": "Name bills the way your floor is laid out — table numbers, not customer names — and anybody can pick up anybody else's section."
                    }
                ]
            },
            {
                "id": "table-codes",
                "title": "Let customers order from their table",
                "summary": "Print a code per table. They scan it, join, and order.",
                "keywords": [
                    "qr",
                    "code",
                    "scan",
                    "table order",
                    "menu",
                    "member",
                    "birthday",
                    "points"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "A customer at a table can scan a code, read your menu on their own phone, and send their order straight to your till. Before they can order they give you their name, their number and their birthday, which makes them a member of your shop."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open the **Menu** app and go to **Table codes**.",
                            "Switch **Take orders from the table** on.",
                            "Add a code for each table — **+ 10 tables** does ten at once.",
                            "Choose **Print them all**, cut the cards out and stand one on each table."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "**What a member gets.** Points on everything they pay for, exactly as if you had put them on the sale yourself, and a discount on an order they send in around their birthday. You set that discount under **Birthday reward** — how much, and how many days either side of the day itself."
                    },
                    {
                        "type": "p",
                        "text": "**Offers.** Anything you publish shows on the menu every member sees when they scan in. An offer is an announcement, not a discount: only the birthday reward comes off an order by itself. If you have SMS set up you can text an offer to the members who agreed to hear about them."
                    },
                    {
                        "type": "note",
                        "text": "Members are ordinary customers in your customer list — the same records the till, their history and your messages use. Nothing about them lives in a separate place."
                    },
                    {
                        "type": "tip",
                        "text": "Renaming or reprinting a code does not change it, so a card already taped to a table keeps working. **Retire** a code to stop it working without losing the orders it took."
                    },
                    {
                        "type": "warn",
                        "text": "Switch it off and a scanned code shows nothing at all. That is the way to close table ordering for the night without peeling cards off the tables."
                    }
                ]
            },
            {
                "id": "table-order-queue",
                "title": "Take an order a customer sent in",
                "summary": "The queue at the till: accept, decline, and sell it.",
                "keywords": [
                    "table order",
                    "queue",
                    "accept",
                    "decline",
                    "qr",
                    "order"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Orders customers send in from their tables arrive in one list, oldest first, with the table, who sent it, what they asked for and any reward they have been promised."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Orders** from the till menu and stay on the **Table orders** tab. Online-shop orders are on the **Online orders** tab beside it. Keep it open during service — the count beside it is how many tables are waiting.",
                            "Read the order and choose **Accept onto Table 4**. Its lines go on that table's bill, joining a bill already open for that table rather than starting a second one.",
                            "When they ask to pay, recall the bill as usual and settle it. The member and their reward are already on the sale."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "**If you cannot serve it**, choose **Decline** and say why — \"kitchen is closed\", \"we've run out\". The customer reads it on their own phone, so nobody sits waiting for food that is not coming."
                    },
                    {
                        "type": "note",
                        "text": "Nothing is sold until you settle it. An accepted order is an order you have taken on, and it becomes a sale the moment the money is taken — that is when stock moves and the member earns their points."
                    },
                    {
                        "type": "warn",
                        "text": "Table orders are shared between tills, so they need a connection. Without one you can still ring up and take money as normal; you just cannot see or accept the queue."
                    }
                ]
            }
        ]
    },
    {
        "id": "rooms",
        "title": "Rooms and bookings",
        "icon": "rooms",
        "summary": "For a lodge or a guesthouse: rooms, who is in them, and what they earn.",
        "articles": [
            {
                "id": "set-up-rooms",
                "title": "Set up your rooms and rates",
                "summary": "Room types, then the rooms themselves.",
                "keywords": [
                    "rooms",
                    "lodge",
                    "guesthouse",
                    "rate",
                    "room type",
                    "setup"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "The **Rooms** app is for a lodge or guesthouse. It is part of the Shop plan and the Branches plan."
                    },
                    {
                        "type": "p",
                        "text": "There are two layers. A **room type** is a kind of room with a nightly rate — Standard Double, Executive. A **room** is a physical room of that type, with its number."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Rooms** and go to **Rooms**.",
                            "Create your room types with their nightly rates.",
                            "Add each actual room and say which type it is."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "A room type is a product underneath, filed under a Rooms category and not stock-tracked. That is why a night's stay turns up in your ordinary sales reports and your books without any separate bookkeeping."
                    }
                ]
            },
            {
                "id": "take-booking",
                "title": "Take a booking",
                "summary": "Who, which room, which nights.",
                "keywords": [
                    "booking",
                    "reservation",
                    "nights",
                    "guest",
                    "check in"
                ],
                "blocks": [
                    {
                        "type": "steps",
                        "items": [
                            "Open **Rooms**. The floor shows a tile for every room with tonight's guest and state.",
                            "Choose a free room, or go to **Bookings** and create one.",
                            "Put in the guest, the arrival date and how many nights.",
                            "Save."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "SalePilot will not let the same room be booked twice over the same night, however two people try to do it at once. Check-out day is free, so somebody can arrive the same morning another guest leaves."
                    }
                ]
            },
            {
                "id": "check-in-out",
                "title": "Check a guest in and out",
                "summary": "The front desk, and settling the stay.",
                "keywords": [
                    "check in",
                    "check out",
                    "front desk",
                    "arrivals",
                    "departures",
                    "settle"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "**Bookings** is the front desk, split into who is arriving, who is in house, who is leaving, and who never turned up."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "On the day, find the guest under arriving and check them in.",
                            "When they leave, check them out and settle the stay.",
                            "Settling puts the nights through as a sale, so tax, the books and the reports all count it the same way they count anything else you sell."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "**What rooms earn** shows your revenue, how full you have been, and the average you got per room — per room and per kind of room, over any period."
                    }
                ]
            }
        ]
    },
    {
        "id": "shops",
        "title": "More than one shop",
        "icon": "shops",
        "summary": "Run several businesses from one login.",
        "articles": [
            {
                "id": "multi-shop",
                "title": "Add another shop and switch between them",
                "summary": "One account, several businesses, kept separate.",
                "keywords": [
                    "multi store",
                    "branches",
                    "second shop",
                    "switch",
                    "businesses"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "One login can own several shops. Each one keeps its own products, stock, staff, customers and books — they are separate businesses that happen to have the same owner."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **My Shops**.",
                            "Choose **Register a new business** and set it up the way you set up the first one.",
                            "To move between them, choose **Switch business** on the shop you want. Everything you then see belongs to that shop."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "The portfolio overview at the top adds up what all the shops did — combined takings, how many sales, and which shops need attention."
                    },
                    {
                        "type": "warn",
                        "text": "Each shop is its own subscription. A second shop means a second plan."
                    },
                    {
                        "type": "note",
                        "text": "Check which shop you are in before you make changes. The shop's name is shown in the app, and it is the single easiest thing to get wrong when you own two."
                    }
                ]
            }
        ]
    },
    {
        "id": "staff",
        "title": "Staff and security",
        "icon": "staff",
        "summary": "Who can sign in, what they are allowed to do, and how to see what they did.",
        "articles": [
            {
                "id": "add-staff",
                "title": "Give a member of staff their own login",
                "summary": "One login each. Never a shared one.",
                "keywords": [
                    "staff",
                    "user",
                    "team",
                    "login",
                    "add",
                    "employee",
                    "cashier"
                ],
                "blocks": [
                    {
                        "type": "steps",
                        "items": [
                            "Open **Staff** and go to **Team**.",
                            "Choose to add a member. Put in their name, their email address and a phone number.",
                            "Choose their role — see the next article for what each one can do.",
                            "Save. They can sign in with that email address and the password you set."
                        ]
                    },
                    {
                        "type": "warn",
                        "text": "Never let two people share one login. Every sale, refund, discount and cash-up is recorded against whoever was signed in, and a shared login makes all of that worthless — you can no longer answer the simplest question about a short drawer."
                    },
                    {
                        "type": "note",
                        "text": "How many staff logins you can have depends on your plan. When you reach the limit, SalePilot tells you rather than silently refusing."
                    },
                    {
                        "type": "p",
                        "text": "To stop somebody using the shop — they have left, or they are suspended — turn their login off rather than deleting them. Their history stays attached to them, which is the point of having it."
                    }
                ]
            },
            {
                "id": "roles",
                "title": "What each role can do",
                "summary": "Three roles, each matched to a job in the shop.",
                "keywords": [
                    "role",
                    "permission",
                    "access",
                    "admin",
                    "staff",
                    "manager"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "A role decides what somebody sees when they sign in. Give the smallest role that lets them do their job — not because you distrust them, but because a cashier should not have to walk past your books to reach the till."
                    },
                    {
                        "type": "bullets",
                        "items": [
                            "**Admin** — full access to the whole shop: staff and roles, sales, stock, reports, settings and billing. This is the owner, and anybody you trust completely.",
                            "**Inventory Manager** — full control of stock and products, purchase orders and stock takes. No settings and no billing.",
                            "**Staff** — the day-to-day: ring up sales at the till, see stock levels, basic access to customers. No reports and no settings."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "A role is not the same as an approval. A member of staff can still do something above their level — a big discount, a refund — if a manager approves it at the moment it happens."
                    }
                ]
            },
            {
                "id": "till-pin",
                "title": "Till PINs and switching cashier",
                "summary": "A four to six digit PIN, so a handover takes seconds.",
                "keywords": [
                    "pin",
                    "cashier",
                    "switch",
                    "handover",
                    "shift"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Typing an email address and password at every shift change is too slow for a counter, so each person has a short PIN as well."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Open **Switch cashier** from the till menu.",
                            "Choose **Set my PIN**.",
                            "Type a PIN of four to six digits and confirm it."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "From then on a handover is: **Switch cashier**, type the PIN, and the till belongs to the next person. Their name goes on every receipt they print and every sale they ring."
                    },
                    {
                        "type": "warn",
                        "text": "A PIN identifies a person. Do not tell anybody yours, and do not use 1234 or your year of birth."
                    }
                ]
            },
            {
                "id": "manager-approvals",
                "title": "Manager approvals",
                "summary": "Let staff do the exceptional thing, with somebody accountable for it.",
                "keywords": [
                    "approval",
                    "override",
                    "manager",
                    "pin",
                    "discount",
                    "refund",
                    "limit"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "There are a few things a shop does not want a cashier doing alone: a large discount, a refund, paying cash out of the till, or opening the drawer with no sale. SalePilot does not block them — it asks a manager."
                    },
                    {
                        "type": "p",
                        "text": "Your shop sets the limits: how much discount is allowed without asking, how big a refund, and so on. Below the limit nothing is asked. Above it, an approval box appears, a manager types their approval PIN, and the action goes through."
                    },
                    {
                        "type": "bullets",
                        "items": [
                            "An approval is good for that one action only. It cannot be kept and spent again.",
                            "It is bound to the amount it was given for. A manager allowing 20% off has not allowed 90%.",
                            "It is recorded in the activity log with the manager's name, the cashier's name and what was approved."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "The server decides whether an approval is needed, not the till. That is why the rule holds the same on the counter till, on a phone and in a browser, and why it cannot be switched off from a device."
                    },
                    {
                        "type": "p",
                        "text": "A manager's approval PIN is not the same thing as a till PIN. If your managers have not got one yet, ask SalePilot support to set it up."
                    }
                ]
            },
            {
                "id": "audit-trail",
                "title": "See who did what",
                "summary": "The activity log, and when to read it.",
                "keywords": [
                    "audit",
                    "activity",
                    "log",
                    "history",
                    "who",
                    "changed"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Open **Staff** → **Activity** for a dated list of everything that happened in the shop: sales, refunds, price changes, stock adjustments, approvals, logins, settings changes."
                    },
                    {
                        "type": "p",
                        "text": "Each line says who, what and when. You cannot edit it and neither can anybody else, which is what makes it worth having."
                    },
                    {
                        "type": "p",
                        "text": "Read it when a number does not look right. Nearly every mystery in a shop — stock that has gone, a price nobody remembers changing, a refund that was not discussed — is a line in this log."
                    }
                ]
            },
            {
                "id": "account-security",
                "title": "Your password and your account",
                "summary": "Change your password, and sign out devices you no longer have.",
                "keywords": [
                    "password",
                    "security",
                    "account",
                    "profile",
                    "sign out",
                    "lost phone"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Open **My Account** to change your name, your phone number or your password."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Choose **Change password**.",
                            "Type your current password, then the new one twice.",
                            "Save."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "Changing your password signs you out everywhere else. That is deliberate: if you are changing it because a phone was lost or somebody saw you type it, you want every other device cut off at the same moment. You stay signed in where you are."
                    },
                    {
                        "type": "p",
                        "text": "Lost a phone or a till, but your password is still safe? Open **My Account** and choose **Sign out everywhere**. It signs you out on every phone, till, browser and connected app, including the one you are holding, so you will need to sign in again. A device with no connection is signed out when it next connects. Your staff stay signed in."
                    },
                    {
                        "type": "tip",
                        "text": "Use a password you do not use anywhere else. The email account it is tied to is how somebody would reset it, so protect that too."
                    }
                ]
            }
        ]
    },
    {
        "id": "settings",
        "title": "Your shop's settings",
        "icon": "settings",
        "summary": "Shop details, currency, tax, receipts and how the till behaves.",
        "articles": [
            {
                "id": "store-details",
                "title": "Shop details",
                "summary": "What prints at the top of every receipt and invoice.",
                "keywords": [
                    "settings",
                    "shop",
                    "store",
                    "name",
                    "address",
                    "tpin",
                    "logo"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Open **Settings** and go to **Store details**. This is your shop's identity, and it appears on every receipt, invoice and statement you give anybody."
                    },
                    {
                        "type": "bullets",
                        "items": [
                            "**Shop name** — the trading name a customer would recognise.",
                            "**Phone and email** — how a customer reaches you about a receipt.",
                            "**Address** — where you are.",
                            "**TPIN** — your tax number. Required on a receipt if you are registered.",
                            "**Logo** — appears on PDF invoices and quotes."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "A thermal till printer prints text only, so your logo appears on PDF documents but never on a paper till receipt. That is the printer, not a setting."
                    }
                ]
            },
            {
                "id": "currency-and-tax",
                "title": "Currency and tax",
                "summary": "The symbol, the rate, and whether shelf prices include tax.",
                "keywords": [
                    "currency",
                    "kwacha",
                    "symbol",
                    "tax",
                    "vat",
                    "rate",
                    "inclusive"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Under **Financials** you set the currency symbol, its code, and whether the symbol sits before or after the number. You also set your tax rate, and whether your shelf prices already include tax."
                    },
                    {
                        "type": "p",
                        "text": "**Shelf prices include tax** is the setting that matters most. In most Zambian retail the price on the shelf is what the customer pays, so tax is worked backwards out of it rather than added at the till. Get this right before you trade."
                    },
                    {
                        "type": "p",
                        "text": "**Store credit** can also be turned on here, which lets you give a refund as credit the customer spends later rather than cash out of the drawer."
                    }
                ]
            },
            {
                "id": "receipt-settings",
                "title": "What your receipt says",
                "summary": "The footer message, and a preview of the real thing.",
                "keywords": [
                    "receipt",
                    "footer",
                    "thank you",
                    "message",
                    "preview",
                    "paper"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Under **Receipts** you set the thank-you message that prints at the bottom, and you see a preview of an actual receipt as it will come out of your printer at your paper width."
                    },
                    {
                        "type": "tip",
                        "text": "Put something useful in the footer rather than only thanks — your WhatsApp number, or your returns policy. It is the one piece of paper every customer takes home."
                    }
                ]
            },
            {
                "id": "pos-settings",
                "title": "How the till behaves",
                "summary": "Till style, payment methods and checkout options.",
                "keywords": [
                    "pos",
                    "till",
                    "checkout",
                    "payment methods",
                    "settings",
                    "mobile money"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Under **POS & checkout** you decide how the till works:"
                    },
                    {
                        "type": "bullets",
                        "items": [
                            "**Till style** — a shop's product grid, or a restaurant's menu with open bills.",
                            "**Customer payment methods** — the tiles a cashier sees when taking money. Turn off what you do not accept so nobody has to look at it all day.",
                            "**Supplier payment methods** — the ways you pay your own suppliers.",
                            "**Store credit** — whether a refund can be given as credit."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "You also choose what the methods are called. If everybody in your area says one particular name for mobile money, use that — a cashier should recognise the tile without reading it."
                    }
                ]
            },
            {
                "id": "notification-settings",
                "title": "Alerts and notifications",
                "summary": "What SalePilot tells you about, and where.",
                "keywords": [
                    "notifications",
                    "alerts",
                    "push",
                    "low stock",
                    "email"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Under **Notifications** you choose what you are told about — stock running low, a big sale, a payment received — and whether it comes as a push notification, an email, or only inside the app."
                    },
                    {
                        "type": "p",
                        "text": "The bell at the top of every screen opens **Notifications**, which holds everything that has been sent, so nothing is lost if you miss an alert."
                    },
                    {
                        "type": "tip",
                        "text": "Turn off anything you have learned to ignore. A notification you dismiss without reading is training you to dismiss the one that mattered."
                    }
                ]
            }
        ]
    },
    {
        "id": "billing",
        "title": "Plan and billing",
        "icon": "billing",
        "summary": "What each plan includes, how to pay, and what happens if you do not.",
        "articles": [
            {
                "id": "plans",
                "title": "What the three plans include",
                "summary": "Till, Shop and Branches — the ladder is about jobs, not limits.",
                "keywords": [
                    "plan",
                    "pricing",
                    "till",
                    "shop",
                    "branches",
                    "upgrade",
                    "features"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "There are three plans, priced per shop per month. The current prices are in **Settings** → **Plan & billing**."
                    },
                    {
                        "type": "p",
                        "text": "Everything needed to ring up a sale and know what it was worth is in the cheapest plan: the till, selling offline, stock of any size, true margin, the sales dashboard, cash-up, suppliers and purchase orders, customers and loyalty, the WhatsApp inbox, mobile money at the counter, restaurant mode and the tax engine. You never lose the ability to trade by being on the smallest plan."
                    },
                    {
                        "type": "bullets",
                        "items": [
                            "**Till** — one counter, one till. A tuck shop, a salon, a bottle store, a takeaway. Three staff logins.",
                            "**Shop** — adds the books, invoices and the money owed to you, buying suggestions and SMS. Guests can order from a QR code on their table, and a guesthouse can run its rooms. Eight staff logins. For a shop with staff on shifts and customers who owe it money.",
                            "**Branches** — puts every shop you own on one screen: each one's takings, its trend and its stock value, with the totals across all of them. No limit on staff logins. For somebody who owns shops they are not standing in."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "Paying for a year costs less than paying monthly. Every plan includes a monthly allowance of **SalePilot AI** questions, larger on the bigger plans. **Insights** — the questions answered straight from your own figures — is on every plan."
                    }
                ]
            },
            {
                "id": "pay-for-plan",
                "title": "Pay for your plan",
                "summary": "Choose a plan and pay by mobile money or card.",
                "keywords": [
                    "pay",
                    "subscription",
                    "billing",
                    "mobile money",
                    "card",
                    "renew",
                    "annual"
                ],
                "blocks": [
                    {
                        "type": "steps",
                        "items": [
                            "Open **Settings** → **Plan & billing** (or tap the trial banner).",
                            "Choose the plan you want and whether to pay monthly or yearly.",
                            "Choose **Pay** and follow the checkout — mobile money or card.",
                            "Once the payment clears, everything in that plan unlocks straight away."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "The same screen shows when your plan next renews and every payment you have made, which is where to look if you need a record of what you have paid."
                    },
                    {
                        "type": "note",
                        "text": "Each shop is billed separately. If you run two shops, each has its own plan and its own renewal date."
                    }
                ]
            },
            {
                "id": "locked-out",
                "title": "If the shop gets locked",
                "summary": "What a lock means and how to get out of it.",
                "keywords": [
                    "locked",
                    "expired",
                    "suspended",
                    "payment failed",
                    "grace",
                    "cannot sell"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "A shop whose payment is overdue gets a warning banner first, then a short grace period where everything keeps working. A till is never cut off in the middle of a trading day over a payment that has not cleared yet."
                    },
                    {
                        "type": "p",
                        "text": "If it is still unpaid after the grace period, the shop is locked. Every screen refuses, because the server refuses — there is nothing useful behind a till whose every tap would fail. The only screen left open is the one that lets you pay, because that is the way out."
                    },
                    {
                        "type": "p",
                        "text": "Paying unlocks it immediately. Nothing is lost: your products, your sales, your customers and your books are exactly as you left them."
                    },
                    {
                        "type": "note",
                        "text": "A shop can also be locked because an operator suspended it, which looks the same from inside. The message on the lock screen says which it is."
                    },
                    {
                        "type": "warn",
                        "text": "Before a lock, make sure anything held on a device has been sent. Check the sync indicator while you can still see it."
                    }
                ]
            }
        ]
    },
    {
        "id": "help",
        "title": "When something goes wrong",
        "icon": "help",
        "summary": "The problems that actually come up, and what to do about each one.",
        "articles": [
            {
                "id": "trouble-sync",
                "title": "Something I did has not appeared on another device",
                "summary": "Almost always the queue, waiting for a connection.",
                "keywords": [
                    "sync",
                    "missing",
                    "not showing",
                    "offline",
                    "queue",
                    "stuck",
                    "not saved",
                    "unsent",
                    "try again"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Work done on a device with no connection sits on that device until it can be sent. Until then, no other device knows about it."
                    },
                    {
                        "type": "steps",
                        "items": [
                            "Check the sync indicator. If it says something is waiting, that is your answer.",
                            "Get the device onto a working connection and leave the app open for a minute.",
                            "Refresh the other device."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "If a red **not saved** label shows on the till or in the menu, the server refused something: the books are closed for that day, say. Tap it, or open **My Account** and choose the **not saved** line. Each change is listed with the reason. Put the reason right, then choose **Try again**. It is recorded once, however many times you try, so do not enter it a second time."
                    },
                    {
                        "type": "p",
                        "text": "Only the shop owner can **Remove** a change that will never go through."
                    },
                    {
                        "type": "warn",
                        "text": "Do not uninstall the app or clear its data to fix a sync problem. The queue is on the device, and clearing it throws the work away."
                    }
                ]
            },
            {
                "id": "trouble-scanner",
                "title": "The barcode scanner is not working",
                "summary": "Four things to check, in order.",
                "keywords": [
                    "scanner",
                    "barcode",
                    "not scanning",
                    "camera",
                    "bluetooth"
                ],
                "blocks": [
                    {
                        "type": "steps",
                        "items": [
                            "Click or tap somewhere that is not a text box. A plug-in or Bluetooth scanner works by typing, so inside a search field its keystrokes are just text.",
                            "Scan into something else — a notes app, or the search box — to see whether the scanner is sending anything at all. If nothing arrives, it is the scanner or its pairing, not SalePilot.",
                            "Check the product actually has that barcode saved against it. A code SalePilot has never seen will say so.",
                            "For the camera scanner, make sure the app is allowed to use the camera and there is enough light."
                        ]
                    },
                    {
                        "type": "tip",
                        "text": "A scanner that types the code but does not add the item is usually missing its Enter key. Most scanners have a setting, or a configuration barcode in their manual, to add a carriage return after each scan."
                    }
                ]
            },
            {
                "id": "trouble-printer",
                "title": "The receipt printer is not printing",
                "summary": "Paper, pairing, port and width.",
                "keywords": [
                    "printer",
                    "not printing",
                    "blank",
                    "cut off",
                    "bluetooth",
                    "paper"
                ],
                "blocks": [
                    {
                        "type": "steps",
                        "items": [
                            "Check the obvious: power, paper the right way round, and the lid properly shut.",
                            "Open the printer settings and send a test print. If the test fails, the sale is not the problem.",
                            "For Bluetooth, check the printer is still paired in the device's own Bluetooth settings, and that nothing else is connected to it. Most of these printers accept one connection at a time.",
                            "For a cabled printer, check you have selected the right port.",
                            "If it prints but comes out cut off or half width, your paper width setting does not match your roll. Set it to 58mm or 80mm to match."
                        ]
                    },
                    {
                        "type": "note",
                        "text": "Printer settings belong to the device, so a printer that works on one till says nothing about another. Each device is set up separately."
                    },
                    {
                        "type": "p",
                        "text": "If the printer cannot be made to work right now, you can still give the customer their receipt: send it on WhatsApp, or save it as a PDF."
                    }
                ]
            },
            {
                "id": "trouble-numbers",
                "title": "My profit or margin looks wrong",
                "summary": "Four causes, in the order they are usually to blame.",
                "keywords": [
                    "profit",
                    "margin",
                    "wrong",
                    "numbers",
                    "cost price",
                    "reports"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "When the dashboard does not match what you feel the shop is doing, it is nearly always one of these:"
                    },
                    {
                        "type": "bullets",
                        "items": [
                            "**Cost prices missing or stale.** Profit is worked out from them. A product with no cost price looks like pure profit; one with last year's cost looks better than it is.",
                            "**Expenses not recorded.** Gross profit is before rent, wages and transport. If those are not in, the shop looks far healthier than it is.",
                            "**Credit sales confused with cash.** Revenue counts a sale the day the goods left, paid or not. Money owed to you is revenue, but it is not in the drawer.",
                            "**The wrong period.** Check the dates at the top of the report before anything else."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "Work through them in that order. In practice the first two explain almost every case."
                    },
                    {
                        "type": "p",
                        "text": "**A product shows a loss because its cost was typed wrong?** Correct the cost on the product. SalePilot then asks whether the old cost was a mistake: choose **Yes, fix past sales** and the reports are put right. If your supplier really changed the price, choose **No, the price changed** and past sales stay as they were. You can also tap **Fix cost** beside the loss in the sales report."
                    }
                ]
            },
            {
                "id": "trouble-stock",
                "title": "My stock figure is wrong",
                "summary": "Why it drifts, and how to put it right properly.",
                "keywords": [
                    "stock",
                    "wrong",
                    "count",
                    "missing",
                    "negative",
                    "adjust"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "Stock drifts for ordinary reasons: a delivery not recorded, breakages nobody wrote down, something sold by hand while the till was off, or a return that went back on the shelf without being refunded in the app."
                    },
                    {
                        "type": "p",
                        "text": "Put it right with a stock adjustment, or with a stock take if several lines are out. Record a reason — damage, loss, correction — so the history explains itself later."
                    },
                    {
                        "type": "warn",
                        "text": "Do not fix stock by ringing up a sale you did not make, or by refunding one you did not give. Both of those put money into your reports that never existed."
                    },
                    {
                        "type": "p",
                        "text": "If one line keeps going wrong, open its stock history. It lists every movement with a date and a name, which is usually enough to see what is happening."
                    }
                ]
            },
            {
                "id": "trouble-signin",
                "title": "I cannot sign in",
                "summary": "The four reasons, and what each looks like.",
                "keywords": [
                    "sign in",
                    "login",
                    "password",
                    "locked out",
                    "cannot",
                    "forgot"
                ],
                "blocks": [
                    {
                        "type": "bullets",
                        "items": [
                            "**Wrong password.** Use **Forgot password** and set a new one from the link emailed to you.",
                            "**Email not confirmed.** You will be asked for the code that was emailed when you signed up. Use **Resend code** if you no longer have it.",
                            "**Your login was turned off.** Only the shop's owner can turn it back on.",
                            "**The shop is locked.** You will see the lock screen rather than a refusal. The shop's owner needs to pay the subscription."
                        ]
                    },
                    {
                        "type": "p",
                        "text": "If the password reset email does not arrive, check your junk folder, and check you are using the address you actually signed up with."
                    }
                ]
            },
            {
                "id": "get-help",
                "title": "Get help from a person",
                "summary": "How to reach us, and what to tell us.",
                "keywords": [
                    "support",
                    "help",
                    "contact",
                    "whatsapp",
                    "feedback",
                    "problem"
                ],
                "blocks": [
                    {
                        "type": "p",
                        "text": "If this guide has not answered it, ask us."
                    },
                    {
                        "type": "p",
                        "text": "Open **Support** from the menu for the WhatsApp number to message. The feedback button in the corner of the screen sends us a note from inside the app, which is the quickest way to report something that looks broken."
                    },
                    {
                        "type": "p",
                        "text": "To get a useful answer quickly, tell us four things:"
                    },
                    {
                        "type": "steps",
                        "items": [
                            "What you were trying to do.",
                            "What happened instead — the exact words of any message, if there was one.",
                            "Which app you were using, and on what: a browser, the Windows till, or Android.",
                            "The name of the shop."
                        ]
                    },
                    {
                        "type": "tip",
                        "text": "A photo or screenshot of the screen is worth a paragraph of description."
                    }
                ]
            }
        ]
    }
];

export default GUIDE_SECTIONS;
