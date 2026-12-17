/** Chapter 2 — the till. The longest chapter, because it is the busiest screen. */

export default [
    {
        id: 'till',
        title: 'Selling at the till',
        icon: 'till',
        summary: 'Ring up a sale, take payment, give a receipt, and handle the awkward ones.',
        articles: [
            {
                id: 'ring-up-a-sale',
                title: 'Ring up a sale',
                summary: 'Pick the items, choose Charge, tap how they paid. Done.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['sale', 'sell', 'checkout', 'pay', 'charge', 'cash'],
                blocks: [
                    { p: "This is the one thing you will do a thousand times, so it is built to be as few taps as possible." },
                    {
                        steps: [
                            "Find the item. Either tap it in the catalogue, type part of its name in the search box, or scan its barcode.",
                            "It appears in the sale on the right. Tap the **+** and **−** beside a line to change how many.",
                            "When the basket is right, choose **Charge**. The button shows the total you are asking for.",
                            "Tap how they paid — **Cash**, **Mobile money**, **Card**, or whatever your shop has set up. For cash, tap **Exact** if they gave the exact amount, or tap a note value and SalePilot works out the change.",
                            "The sale is done. Stock comes down, the money is recorded, and the receipt appears.",
                        ],
                        only: ['web'],
                    },
                    {
                        steps: [
                            "Find the item. Either click it in the catalogue, type part of its name or its barcode in the search box, or scan it.",
                            "It appears in the cart on the right. Use the **+** and **−** on a line to change how many.",
                            "When the basket is right, click **Charge** (or press **Ctrl + Enter**).",
                            "Choose how they paid. For cash, type what they handed over and the change is worked out for you.",
                            "The sale is done. Stock comes down, the money is recorded, and the receipt appears or prints.",
                        ],
                        only: ['desktop'],
                    },
                    {
                        steps: [
                            "Find the item on the **Products** tab: tap it, search for it, or scan its barcode.",
                            "The cart counter at the top shows how many lines are in the sale. Open the cart to change quantities.",
                            "Choose **Pay**.",
                            "Tap how they paid. For cash, tap the amount they gave you or type it under **Other amount**, and the change is shown.",
                            "The sale is done, and the receipt screen appears.",
                        ],
                        only: ['android'],
                    },
                    { tip: "You do not have to finish a sale to start another. **Hold** parks it and clears the till for the next customer." },
                    { note: "If an item has run out, SalePilot says so rather than letting you sell stock you do not have. You can still sell it if your shop's settings allow selling into negative stock." },
                ],
            },
            {
                id: 'scan-barcode',
                title: 'Scan a barcode',
                summary: 'A scanner, or the camera on your phone.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['barcode', 'scan', 'scanner', 'camera'],
                blocks: [
                    { p: "A barcode scanner is the fastest way to build a sale, and SalePilot works with the ordinary cheap kind." },
                    { p: "**A plug-in or Bluetooth scanner.** It behaves like a keyboard: it types the code and presses Enter. You do not set anything up — just make sure your cursor is not inside a text box, point it at the barcode, and the item drops into the sale. To test it or change how it behaves, open the till menu and choose **Barcode Scanner**." },
                    { p: "**The camera.** Tap the scan button (the barcode icon) beside the search box, allow the app to use the camera the first time it asks, and hold the code in the frame.", only: ['web', 'android'] },
                    { p: "If a code matches nothing, SalePilot tells you instead of quietly doing nothing, and offers to add that product there and then — the barcode is carried over, so you do not type it twice." },
                    { tip: "A barcode belongs to the product, not the sale. Put it on the product once (in **Stock**) and every till in the shop knows it.", only: ['web'] },
                    { tip: "A barcode belongs to the product, not the sale. Put it on the product once in **Inventory** and every till in the shop knows it.", only: ['desktop', 'android'] },
                ],
            },
            {
                id: 'discounts',
                title: 'Give a discount',
                summary: "An amount off or a percentage off, with a manager's approval if it is a big one.",
                apps: ['web', 'desktop', 'android'],
                keywords: ['discount', 'off', 'reduce', 'price', 'approval', 'override'],
                blocks: [
                    { p: "The discount box sits just above the total on the sale. Switch between **%** and an amount, then type the number." },
                    { p: "Your shop can set a limit on how much a cashier may take off without asking. If the discount goes past that limit, SalePilot asks for a manager's approval before any money is taken:" },
                    {
                        steps: [
                            "Type the discount. A manager approval box appears.",
                            "A manager types their PIN (not their password).",
                            "The sale carries on, and the approval is recorded against it.",
                        ],
                    },
                    { note: "Each approval is good for that one sale only, and it is written into the activity log with the manager's name. Nobody can approve their own discount quietly." },
                    { warn: "A discount reduces what you earn, not what the goods cost you. A lot of small discounts is one of the commonest reasons a shop is busy and still not making money — the sales reports show the discount total so you can see it." },
                ],
            },
            {
                id: 'customer-on-sale',
                title: 'Put a customer on the sale',
                summary: 'A name and a phone number, saved as you ring it up.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['customer', 'phone', 'number', 'name', 'loyalty', 'account'],
                blocks: [
                    { p: "You do not need a customer to take money. But adding one is what turns a till into something that can chase what you are owed, send a receipt, or reward a regular." },
                    {
                        steps: [
                            "On the sale, use **Add customer to sale**.",
                            "Start typing their phone number or name. If they have bought before, they appear in the list — tap them and you are done.",
                            "If they are new, type the phone number and the name, then choose **Save to customers**. They are added to your customer list on the spot.",
                        ],
                        only: ['web'],
                    },
                    {
                        steps: [
                            "Choose the **Customer** button on the cart.",
                            "Start typing a phone number or a name. An existing customer appears in the list — pick them.",
                            "For somebody new, type the name and the number and save. They are added to your customer list.",
                        ],
                        only: ['desktop', 'android'],
                    },
                    { note: "A phone number is matched on its last nine digits, so 0977 123 456 and +260 977 123 456 find the same person. You do not have to type it the same way every time." },
                    { tip: "Getting a phone number at the counter is the single most valuable habit you can build. It is what later lets you send a receipt, a statement or an offer." },
                ],
            },
            {
                id: 'payment-methods',
                title: 'Cash, mobile money, card and split payments',
                summary: 'How the tender tiles work, and what to do when one payment is not enough.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['cash', 'mobile money', 'momo', 'airtel', 'mtn', 'card', 'split', 'tender', 'change'],
                blocks: [
                    { p: "The tiles on the payment screen are the ways your shop takes money. You choose which ones appear in **Settings**, so a cash-only shop is not looking at a card button all day.", only: ['web'] },
                    { p: "The tiles on the payment screen are the ways your shop takes money. The owner chooses which ones appear in the shop's settings." },
                    { p: "**Cash.** Tap **Exact** when they give the exact amount. Otherwise tap the note they handed over, or type the amount, and the change to give back is shown in large type." },
                    { p: "**Mobile money.** Choose the method, and if your shop is set up for it you can send a payment prompt to the customer's phone and wait for it to be confirmed. There are optional boxes for the transaction ID from the confirmation SMS and the payer's number, which make a disputed payment much easier to trace later." },
                    { p: "**Card.** Record the sale as paid by card. The machine itself is separate — SalePilot records what was taken, it does not swipe the card." },
                    { p: "**More than one method on one sale.** Take the first payment for part of the total; the rest stays owing on the sale and you take a second payment against it. A sale that is not fully paid shows as partly paid in sales history." },
                    { note: "Every payment is recorded with the method, so your reports can tell you how much of your week came through mobile money and how much was cash in the drawer." },
                ],
            },
            {
                id: 'sell-on-credit',
                title: 'Let a customer pay later',
                summary: 'Put the sale on their account and collect it afterwards.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['credit', 'account', 'owe', 'later', 'debt', 'receivable'],
                blocks: [
                    { p: "For a regular you trust — a contractor, a school, a nearby lodge — you can hand over the goods and bill them. The sale is complete, the stock leaves, and the amount sits on that customer's account as money owed to you." },
                    {
                        steps: [
                            "Put the customer on the sale. You cannot sell on credit to nobody.",
                            "Choose **Charge**, then choose the on-account or credit option as the payment.",
                            "The sale completes and their balance goes up by the amount.",
                        ],
                    },
                    { p: "To collect it later, use **Record payment**: find the customer, type what they are paying, and choose how they paid. Their balance comes down." },
                    { p: "A customer can be given a credit limit, and SalePilot will warn you when a sale would take them past it.", only: ['web'] },
                    { warn: "Money owed to you is not money you have. The sales reports count it as revenue the moment you hand over the goods, which is correct — but check **Customers owe you** regularly so revenue on paper does not quietly become a debt nobody chases.", only: ['web'] },
                    { warn: "Money owed to you is not money you have. Check what customers owe regularly, in the web app, so revenue on paper does not quietly become a debt nobody chases.", only: ['desktop', 'android'] },
                ],
            },
            {
                id: 'hold-a-sale',
                title: 'Hold a sale and come back to it',
                summary: 'Park a basket, serve somebody else, pick it up again.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['hold', 'park', 'later', 'queue', 'suspend'],
                blocks: [
                    { p: "A customer goes back for one more thing and there are three people behind them. Hold the sale instead of making everyone wait." },
                    {
                        steps: [
                            "Choose **Hold Sale**. The till clears and the basket is kept.",
                            "Serve the next customer normally.",
                            "To bring it back, open **Held Sales** from the till menu and choose it. The items return to the till exactly as they were.",
                        ],
                        only: ['web'],
                    },
                    {
                        steps: [
                            "Choose **Hold** (or press **Ctrl + H**). The cart clears and the basket is kept.",
                            "Serve the next customer normally.",
                            "To bring it back, open **Held sales** from the top bar and choose it.",
                        ],
                        only: ['desktop'],
                    },
                    {
                        steps: [
                            "Choose **Hold**. The cart clears and the basket is kept.",
                            "Serve the next customer normally.",
                            "Open the held sales list from the cart to bring it back.",
                        ],
                        only: ['android'],
                    },
                    { note: "A held sale lives on the device that held it and nothing has been sold yet — no stock has moved and no money is recorded. It is a basket, not a sale." },
                    { p: "A restaurant or bar should use open bills instead of holding sales. A bill has a name, lives on the server, and anybody can add to it or settle it.", only: ['web', 'desktop'] },
                ],
            },
            {
                id: 'refunds',
                title: 'Give money back',
                summary: 'Refund a whole sale or part of one, from the original receipt.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['refund', 'return', 'money back', 'reverse', 'credit note'],
                blocks: [
                    { p: "A refund always starts from the sale it came from. That is what keeps your stock and your takings honest: SalePilot knows what was sold, at what price, with what tax, and puts exactly that back." },
                    {
                        steps: [
                            "Open **Sales History** from the till menu and find the sale. You can search by receipt number, the customer or the date.",
                            "Choose the refund or return option on that sale.",
                            "Tick the lines coming back and how many of each. For a full refund, take everything.",
                            "Say how the money is going back — cash out of the till, or as store credit.",
                            "Confirm. The refund is recorded against the original sale and the stock goes back in.",
                        ],
                        only: ['web'],
                    },
                    {
                        steps: [
                            "Open **Process return** from the account menu.",
                            "Find the original sale.",
                            "Tick the lines coming back and how many of each.",
                            "Say how the money is going back.",
                            "Confirm. The refund is recorded against the original sale and the stock goes back in.",
                        ],
                        only: ['desktop'],
                    },
                    {
                        steps: [
                            "Open the sale from **Reports** or the till's sales history.",
                            "Choose the return option.",
                            "Tick the lines coming back and how many of each.",
                            "Say how the money is going back, and confirm.",
                        ],
                        only: ['android'],
                    },
                    { note: "The refund is worked out on the server from the original sale, not from today's prices. If the item has gone up since, the customer still gets back what they paid." },
                    { p: "Your shop can require a manager's approval for refunds. If so, a manager types their PIN before the money moves, and their name is recorded against it." },
                    { warn: "Only refund goods you have actually taken back, unless you mean to write them off. The stock goes back on the shelf in SalePilot's eyes the moment you confirm." },
                ],
            },
            {
                id: 'exchange',
                title: 'Swap goods for other goods',
                summary: 'An exchange is a return and a sale in one go.',
                apps: ['web', 'desktop'],
                keywords: ['exchange', 'swap', 'replace', 'different size'],
                blocks: [
                    { p: "Someone brings back a shirt and wants a different size. That is two things at once: the first shirt comes back, the second one goes out, and only the difference in price changes hands." },
                    {
                        steps: [
                            "Open **Exchange items** from the account menu.",
                            "Find the original sale and tick what is coming back.",
                            "Add what they are taking instead.",
                            "SalePilot shows the difference. If they owe more, take it as a normal payment; if you owe them, hand it back.",
                        ],
                        only: ['desktop'],
                    },
                    {
                        steps: [
                            "Refund the item from the original sale in **Sales History**, taking it back as store credit.",
                            "Ring up the replacement item as a new sale.",
                            "Use the store credit against the new sale, and settle the difference either way.",
                        ],
                        only: ['web'],
                    },
                    { note: "Doing it this way keeps both halves on the record. Simply handing over a different shirt would leave your stock wrong on two products at once." },
                ],
            },
            {
                id: 'take-payment-on-account',
                title: 'Take a payment against an invoice or an account',
                summary: 'Money coming in that is not a sale.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['payment', 'settle', 'invoice', 'account', 'owing', 'collect'],
                blocks: [
                    { p: "When a customer comes in to pay off what they owe, that is not a new sale — nothing leaves the shop. Record it as a payment." },
                    {
                        steps: [
                            "Choose **Record payment** from the till menu.",
                            "Find the customer. Their outstanding balance is shown.",
                            "Type what they are paying and choose how they paid.",
                            "Confirm. Their balance comes down and the money is recorded as received today.",
                        ],
                    },
                    { tip: "Take part payments as they come. A customer who pays K200 off a K900 balance should be recorded today, not when the rest arrives." },
                ],
            },
            {
                id: 'receipts',
                title: 'Receipts: print, send and reprint',
                summary: 'Paper, WhatsApp, or nothing at all.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['receipt', 'print', 'whatsapp', 'reprint', 'copy', 'pdf'],
                blocks: [
                    { p: "After a sale, the receipt screen offers every way of handing it over:" },
                    {
                        bullets: [
                            "**Print** it to a receipt printer.",
                            "**WhatsApp** it to the customer's number, if you put one on the sale.",
                            "**Save as PDF** or share it, which suits a customer who wants it by email.",
                            "Or close it, if they do not want one.",
                        ],
                    },
                    { p: "The receipt carries your shop name, address, phone and TPIN from **Settings**, the cashier who served them, the items with tax shown the way your shop is set up, and the payment method.", only: ['web'] },
                    { p: "The receipt carries your shop name, address, phone and TPIN from the shop's settings, the cashier who served them, the items with tax shown, and the payment method.", only: ['desktop', 'android'] },
                    { p: "**To change what happens automatically** after each sale, open **Receipt Details** from the till menu — print every time without asking, show the receipt screen, or neither.", only: ['web'] },
                    { p: "**To change what happens automatically** after each sale, open **Receipt options** from the account menu — print every time without asking, show the receipt dialog, or neither.", only: ['desktop'] },
                    { p: "**To give somebody a second copy**, open **Sales History**, find the sale and print or send the receipt again. The last sale is also one tap away as **Last Receipt** in the till menu.", only: ['web'] },
                    { p: "**To give somebody a second copy**, open **Sales history** from the account menu, find the sale and print it again.", only: ['desktop'] },
                    { p: "**To give somebody a second copy**, open the sale from the sales history and use the receipt option there.", only: ['android'] },
                ],
            },
            {
                id: 'receipt-printer',
                title: 'Set up a receipt printer',
                summary: 'Connect a thermal printer over Bluetooth or a cable, and test it.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['printer', 'thermal', 'bluetooth', 'usb', 'com port', '58mm', '80mm', 'escpos'],
                blocks: [
                    { p: "SalePilot prints to the ordinary thermal receipt printers sold everywhere — the 58mm and 80mm kind that speak ESC/POS." },
                    {
                        steps: [
                            "Open **Receipt Printer** from the till menu.",
                            "Choose how the printer is connected — Bluetooth, or a cable.",
                            "Pick your printer from the list. For Bluetooth, pair it with the device first in the system settings.",
                            "Set the paper width to match the roll you actually use: 58mm or 80mm. Getting this wrong is what makes receipts come out cut off or half-width.",
                            "Choose **Test print**. If a slip comes out, you are done.",
                        ],
                        only: ['web'],
                    },
                    {
                        steps: [
                            "Open **Receipt printer** from the account menu.",
                            "Choose how the printer is connected — a COM port for a cabled printer, or Bluetooth.",
                            "Pick the port or the paired printer.",
                            "Set the paper width to match your roll: 58mm or 80mm.",
                            "Choose **Test print**. If a slip comes out, you are done.",
                        ],
                        only: ['desktop'],
                    },
                    {
                        steps: [
                            "Open **Settings** from your Profile and go to the printer section.",
                            "Pair the printer with the phone in Android's Bluetooth settings first, then pick it here.",
                            "Set the paper width to match your roll: 58mm or 80mm.",
                            "Send a test print. If a slip comes out, you are done.",
                        ],
                        only: ['android'],
                    },
                    { note: "Printer settings belong to the device, not the shop. Each till sets up its own printer, which is what you want — they are different machines in different places." },
                    { p: "You can also have the printer kick the cash drawer open when a cash sale is completed. The setting sits with the other printer options.", only: ['web', 'android'] },
                ],
            },
            {
                id: 'cash-drawer',
                title: 'Open the till in the morning, cash up at night',
                summary: 'A float, the movements in between, and a count that has to match.',
                apps: ['web'],
                keywords: ['cash drawer', 'float', 'cash up', 'x report', 'z report', 'shift', 'count', 'short', 'over'],
                blocks: [
                    { p: "A cash drawer session is a shift. You say what you started with, SalePilot tracks what should have gone in and out, and at the end you count the drawer and see whether it matches." },
                    { p: "**Opening the till.** Open **Cash Drawer** from the till menu and type your opening float — the notes and coins you are starting with. The session is now open and every cash sale counts towards it." },
                    { p: "**Money in or out during the shift.** Use the same screen to record anything that is not a sale: cash taken to the bank, a payout, change brought in. If you do not record it, the drawer will not balance at the end and you will not know why." },
                    {
                        steps: [
                            "Open **Cash Drawer** and choose to close the session.",
                            "Count the drawer and type what you actually have, note by note — 4 at K100, 7 at K50, and so on. Counting by denomination is far harder to get wrong than adding the whole drawer in your head.",
                            "Commit the count. Only then does SalePilot show you what it expected, and the difference.",
                            "Print or save the end-of-shift slip if you want a paper record.",
                        ],
                    },
                    { note: "The expected figure is deliberately hidden until after you have committed your count. Being told the answer first is how a short drawer becomes a drawer that is never short." },
                    { p: "A difference is not an accusation. Small ones happen from change given in a hurry. Large or repeated ones are worth asking about, and the slip tells you which shift and which cashier." },
                ],
            },
            {
                id: 'switch-cashier',
                title: 'Hand the till to somebody else',
                summary: 'Change who is on the till without signing out.',
                apps: ['web'],
                keywords: ['cashier', 'switch', 'shift', 'handover', 'pin'],
                blocks: [
                    { p: "At a shift change you do not need to sign out of the whole app. Choose **Switch cashier** from the till menu, and the next person identifies themselves with their PIN." },
                    { p: "From that moment every sale is recorded against them, and their name is the one that prints on the receipt as the person who served the customer." },
                    { tip: "This is what makes the sales-per-cashier numbers in your reports mean anything. A till where everyone sells under the owner's login cannot tell you who is doing the work." },
                ],
            },
            {
                id: 'keyboard-shortcuts',
                title: 'Keyboard shortcuts',
                summary: 'The keys that save the most time at a busy counter.',
                apps: ['desktop'],
                keywords: ['keyboard', 'shortcut', 'keys', 'fast', 'ctrl', 'f1'],
                blocks: [
                    { p: "A keyboard is faster than a mouse once your hands know where things are. These work anywhere on the till screen:" },
                    {
                        bullets: [
                            "**Ctrl + Enter** — charge the current sale.",
                            "**Ctrl + H** — hold the current sale.",
                            "**Ctrl + L** — clear the cart.",
                            "**F1** — open sync diagnostics.",
                            "**F2** to **F5** — choose the first four payment methods your shop takes.",
                        ],
                    },
                    { note: "A plug-in or Bluetooth scanner works everywhere except inside a text box, because inside a box its keystrokes are just typing. Click away from the search field if a scan does not register." },
                    { p: "The same list is in the app under **Keyboard shortcuts** in the account menu." },
                ],
            },
            {
                id: 'offline',
                title: 'Selling when the internet is down',
                summary: 'Keep trading. It catches up by itself.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['offline', 'internet', 'network', 'sync', 'queue', 'data', 'down'],
                blocks: [
                    { p: "A till that stops when the network does is useless, so SalePilot does not stop. Your products and prices are kept on the device, and a sale rung up with no connection is saved there and sent the moment the connection comes back." },
                    { p: "While you are offline, the sync indicator changes and tells you how many things are waiting. Keep selling." },
                    {
                        bullets: [
                            "**Works offline:** ringing up sales, taking cash, printing receipts, looking up products and prices, holding sales, recording expenses.",
                            "**Needs a connection:** anything shared between people and devices as it happens — opening or settling a table bill, taking a room booking, a mobile-money prompt, loading a report, or adding a staff login.",
                        ],
                    },
                    { p: "You can see exactly what is waiting in **Sync diagnostics** in the account menu, including anything that failed and why.", only: ['desktop'] },
                    { p: "Tap the sync indicator to see what is waiting to be sent.", only: ['web', 'android'] },
                    { warn: "Do not uninstall the app or clear its data while the indicator says there is still something waiting. That queue is on the device, and only the device can send it." },
                    { note: "Every queued sale carries its own identity, so if it is sent twice — a flaky connection, a retry — the server still records exactly one sale. You cannot double up your takings this way." },
                ],
            },
        ],
    },
];
