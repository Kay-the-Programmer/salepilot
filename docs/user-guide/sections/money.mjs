/** Chapter 6 — reports, expenses and the books. */

export default [
    {
        id: 'money',
        title: 'Money and reports',
        icon: 'money',
        summary: 'What you took, what you spent, what you actually made, and what to tell the tax office.',
        articles: [
            {
                id: 'dashboard-numbers',
                title: 'What the numbers on your dashboard mean',
                summary: 'Takings, profit and margin are three different things.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['dashboard', 'revenue', 'profit', 'margin', 'takings', 'reports', 'numbers'],
                blocks: [
                    { p: "The figures at the top of your dashboard are the health of the shop in five numbers. They are worth understanding properly, because three of them are routinely confused with each other." },
                    {
                        bullets: [
                            "**Sales** (or revenue) — what you sold, at the price you sold it for, before tax and after discounts. This is not your profit and it is not what is in the drawer.",
                            "**Cost of goods** — what those same goods cost you to buy. This comes from the cost prices on your products.",
                            "**Gross profit** — sales minus cost of goods. This is the money the shop actually generated.",
                            "**Margin** — gross profit as a percentage of sales. Useful because it is comparable between a quiet week and a busy one.",
                            "**Expenses** — rent, wages, transport, airtime. Gross profit minus expenses is what you really made.",
                        ],
                    },
                    { p: "The dashboard opens on four figures: **Net sales** (what you sold less what you refunded, before tax), **Net profit**, **Total expenses** and **Outstanding**. A loss turns the profit card red. Tap **Net profit** to see **How the figures add up**, every step from sales made to net profit, and tap a line to open the records behind it.", only: ['web'] },
                    { p: "**Outstanding** is everything customers owe you today, whatever period you picked. Tap it to see who owes.", only: ['web'] },
                    { p: "**Discrepancies** counts things that do not match: a till that closed short or over, or stock and balances that differ from your books. It is a list to check, not money added to or taken from your profit.", only: ['web'] },
                    { p: "**Business health** sums up what needs looking after: stock that is out or running low, customer accounts, and open bills if your shop uses them. Tap a card to open the list. **Additional insights** at the bottom holds the rest, closed until you want it: cost of stock sold, gross profit and margin, refunds, VAT, stock value, expiring stock, average sale and new customers.", only: ['web'] },
                    { p: "A sale counts on the day you handed over the goods, whether the customer paid cash or took it on account. That is the honest way to measure a shop, but it means your revenue figure and your cash figure will not match — and should not." },
                    { p: "Change the period with the date picker at the top. Today, this week, this month, or any range you choose.", only: ['web'] },
                    { p: "Change the period with the row at the top of **Reports**. **This till only** shows what this computer has sold.", only: ['desktop'] },
                    { p: "Change the period at the top of the **Reports** tab.", only: ['android'] },
                    { warn: "If your cost prices are missing or out of date, profit and margin are fiction while sales stays correct. That is the single commonest reason the dashboard looks wrong." },
                ],
            },
            {
                id: 'sales-reports',
                title: 'Sales reports',
                summary: 'What sold, when, to whom, and by which cashier.',
                apps: ['web', 'android'],
                keywords: ['sales report', 'reports', 'history', 'cashier', 'daily', 'export'],
                blocks: [
                    { p: "Open **Reports** for the detail behind the headline figures.", only: ['web'] },
                    { p: "The **Reports** tab holds the detail behind the headline figures.", only: ['android'] },
                    {
                        bullets: [
                            "**Recent transactions**, then **View all** — every sale in the period, with its payment method, its cashier and its customer. Search it, filter it, open any sale to see the lines.",
                            "**View products sold** — how many of each product you sold and what each one earned, with a **PDF** and a **CSV** button. Sort by profit as well as by units: the best seller is not always the best earner.",
                            "**Who took the money** — sales, discounts and refunds for each person. It shows in **Additional insights** once two or more people have sold.",
                        ],
                        only: ['web'],
                    },
                    { p: "You get the day's takings, the sales behind them and the expenses against them, and you can open any sale to see its lines and reprint the receipt.", only: ['android'] },
                    { tip: "The list of what has not sold is the most valuable report in the app and the least read. Money tied up in stock nobody wants is money you cannot spend on stock they do." },
                    { p: "**Sales report** at the top of the dashboard saves the period you picked as a PDF: every product sold, its sales and its profit, down to your net sales.", only: ['web'] },
                    { p: "Reports can be exported as a PDF to share or print.", only: ['android'] },
                ],
            },
            {
                id: 'record-expenses',
                title: 'Record what you spend',
                summary: 'Rent, transport, airtime, wages — everything that is not stock.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['expense', 'spend', 'cost', 'rent', 'transport', 'petty cash', 'overhead'],
                blocks: [
                    { p: "Your takings minus the cost of your goods is not your profit, because the shop costs money to run. Recording expenses is what turns a sales figure into an answer to the question of whether the business is working." },
                    {
                        steps: [
                            "Open **Expenses** and choose **Record expense**.",
                            "Type the amount and choose what it was for — rent, transport, supplies, and so on.",
                            "Add a short note so that it still makes sense in three months, check how it was paid, and save.",
                        ],
                        only: ['web'],
                    },
                    { p: "The page shows what you spent in the period you pick, where it went, and every expense behind it. Tap a category to see only that one. The owner can open any expense to correct or delete it.", only: ['web'] },
                    { p: "Took something and will pay later? Record it as **On account (pay later)**. **Still to pay** shows what you owe, from any month. When you pay, open the expense and choose **Mark as paid**.", only: ['web'] },
                    { p: "For a printed or emailed copy choose **PDF report**, pick the period (a month, a quarter, a year or your own dates) and download it.", only: ['web'] },
                    {
                        steps: [
                            "On the till, open the menu behind your initial and choose **Record expense**.",
                            "Choose what kind of expense it is, type the amount, and say how it was paid.",
                            "Add a short note and save.",
                        ],
                        only: ['desktop'],
                    },
                    {
                        steps: [
                            "Open the **Reports** tab and go to expenses, then record one.",
                            "Choose what kind of expense it is, type the amount, and say how it was paid.",
                            "Add a short note and save.",
                        ],
                        only: ['android'],
                    },
                    { p: "Each kind of expense is tied to an account in the books, so recording it here also puts it in the right place in your ledger without you thinking about accounting at all.", only: ['web'] },
                    { p: "A cost that comes out of the till in cash — a delivery fee, a bag of ice — should be recorded here, not left as a difference in the drawer at cash-up." },
                    { tip: "Record expenses the day they happen. A notebook you write up at month end always ends up missing a third of them, and the third you forget is why your profit looks better than your bank balance." },
                ],
            },
            {
                id: 'recurring-expenses',
                title: 'Costs that come every month',
                summary: 'Rent and wages, entered once.',
                apps: ['web'],
                keywords: ['recurring', 'monthly', 'rent', 'salary', 'subscription', 'standing'],
                blocks: [
                    { p: "Rent, wages, a water bill and your own SalePilot subscription happen every month for the same amount. Set them up once in **Expenses** and they are recorded for you each month instead of being forgotten." },
                    {
                        steps: [
                            "Open **Expenses** and go to **Monthly**.",
                            "Choose **Add**: the amount, what it is for, and how often it comes: every month, or weekly, every 3 months or yearly.",
                            "Save. It is recorded on schedule from then on.",
                        ],
                    },
                    { note: "Review these twice a year. A recurring expense for something you stopped paying for quietly understates your profit for as long as nobody notices." },
                ],
            },
            {
                id: 'books-overview',
                title: 'The books, in plain language',
                summary: 'What the Books app is for, and what you need to touch.',
                apps: ['web'],
                keywords: ['books', 'accounting', 'ledger', 'double entry', 'accounts', 'journal'],
                blocks: [
                    { p: "**Books** is proper double-entry accounting, which is the thing you would otherwise pay somebody a few hundred Kwacha a month to keep. The good news is that it mostly keeps itself: every sale, refund, expense, bill and payment you record anywhere in SalePilot posts itself into the ledger." },
                    { p: "You do not need to understand accounting to use the parts that matter. These are the sections, and what each is for:" },
                    {
                        bullets: [
                            "**Overview** — the health of the books at a glance, and a warning if something does not add up.",
                            "**Reports** — your profit and loss, your balance sheet, and the money that came in and went out. This is the part your bank or a lender will ask for.",
                            "**Customers owe you** — everybody with an unpaid balance, oldest first.",
                            "**Bills to pay** — everybody you owe, with due dates.",
                            "**Expenses** — a report of what you spent, by account. You record the spending itself in the **Expenses** app.",
                            "**Tax (VAT)** — the figures for your return.",
                            "**Advanced** — the **Accounts** (the categories money is filed under; set up for you, change them only if you know why) and the **Journal** (every entry the system has made). Most shops never need these; they open out when you tap **Advanced**.",
                        ],
                    },
                    { note: "Books is part of the Shop plan and above." },
                    { warn: "Avoid making manual journal entries unless an accountant has told you exactly what to enter. Everything else in the app posts correctly on its own, and a hand-made entry is the one thing that can put the books out." },
                ],
            },
            {
                id: 'profit-and-loss',
                title: 'Your profit, and the money in and out',
                summary: 'The two statements that answer different questions.',
                apps: ['web'],
                keywords: ['profit and loss', 'p&l', 'income statement', 'cash flow', 'statement'],
                blocks: [
                    { p: "**Profit & loss** and **Money in & out** both live under **Reports** in **Books**, and people often expect them to agree. They answer different questions, so they will not." },
                    { p: "**Profit and loss** asks: did the shop earn more than it spent over this period? It counts a sale when the goods left, whether or not the money has arrived." },
                    { p: "**Money in & out** asks: did more money come in than went out? It counts money when it actually moved, and shows Cash, Mobile Money and Bank separately." },
                    { p: "A shop can be profitable and still run out of cash — that is what happens when customers owe you and you have paid your suppliers. Reading both is how you see it coming." },
                    { p: "Tap **Export** to download either one as a spreadsheet file for a bank, a landlord or an accountant." },
                ],
            },
            {
                id: 'vat-return',
                title: 'Work out your VAT',
                summary: 'What you charged, what you were charged, and the difference.',
                apps: ['web'],
                keywords: ['vat', 'tax', 'return', 'zra', 'output', 'input', 'tpin'],
                blocks: [
                    { p: "If your shop is registered for VAT, **Tax (VAT)** in **Books** adds up the period for you:" },
                    {
                        bullets: [
                            "**Output tax** — the VAT in the sales you made.",
                            "**Input tax** — the VAT in the purchases and expenses you were charged.",
                            "**The difference** — what you owe, or what you are owed back.",
                        ],
                    },
                    { note: "A month you have already declared does not change when you cancel one of its sales later. The VAT on that sale comes off in the month you cancelled it, and the report shows it on its own line." },
                    { p: "These come from the same tax calculation the till used on each sale, so the figure you declare is the one your customers were actually charged." },
                    { warn: "SalePilot works out the numbers; it does not file your return. Check them against your own records and file through the proper channel." },
                    { tip: "The figures are only right if products carry the correct tax treatment and your expenses are recorded. A shop that never records a purchase will overstate what it owes." },
                ],
            },
            {
                id: 'period-lock',
                title: 'Close off a month so it cannot change',
                summary: 'Lock a period once it has been reported on.',
                apps: ['web'],
                keywords: ['lock', 'close', 'period', 'month end', 'audit'],
                blocks: [
                    { p: "Once you have declared a month's VAT or shown the figures to somebody, you do not want last month quietly changing. Locking the period stops anything being added to or altered before that date." },
                    { p: "A correction after a lock is made in the current period instead, which is how accounting is supposed to work — the old statement stays the one you showed people, and the fix is visible as a fix." },
                ],
            },
            {
                id: 'ask-salepilot',
                title: 'Insights: ask about your own shop',
                summary: 'Questions in ordinary words, answered from your own numbers.',
                apps: ['web'],
                keywords: ['ai', 'assistant', 'ask', 'questions', 'help', 'insight'],
                blocks: [
                    { p: "The assistant button (bottom corner of every app) lets you ask about your own shop in ordinary words instead of hunting through reports. Try things like what sold best last week, which customers owe me the most, or how does this month compare with last month. Every answer is worked out from your own figures, so the same question always comes back the same way." },
                    { p: "It reads your shop's data to answer, so the answers are about your shop and not general advice. Every plan includes a monthly allowance of questions; the bigger plans include more." },
                    { note: "It can also write a product description for you, which saves time when you are loading a lot of new lines." },
                    { warn: "Check anything you are going to act on against the report it came from. It is a quick way to find a number, not a replacement for your books." },
                ],
            },
        ],
    },
];
