/** Chapter 3 — products and stock. */

export default [
    {
        id: 'stock',
        title: 'Products and stock',
        icon: 'stock',
        summary: 'What you sell, what it costs you, how many you have, and what is running low.',
        articles: [
            {
                id: 'add-product',
                title: 'Add a product',
                summary: 'A name, a selling price, a cost price. Everything else is optional.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['product', 'add', 'new', 'item', 'create', 'price'],
                blocks: [
                    { p: "A product is anything you sell: a bag of mealie meal, an hour of labour, a room for the night. SalePilot needs very little to get started — you can fill in the rest later." },
                    {
                        steps: [
                            "Open **Stock** and choose **Add product**.",
                            "Type the **name** as you would say it to a customer. This is what appears on the till and on the receipt.",
                            "Choose a **category**. If you have not made any yet, it goes under Uncategorized and you can file it later.",
                            "Say how you buy it. **One at a time**: type what one costs. **By the crate**: type the price of the whole crate and how many are in it, and SalePilot works out the cost of one.",
                            "Put in the **selling price** of one. SalePilot shows the profit on each one, and warns you if one costs more than it sells for.",
                            "Put in how many you have now.",
                            "Read the sentence that sums it up. If it does not sound right, one of the numbers is wrong.",
                            "Choose **Save product**.",
                        ],
                        only: ['web'],
                    },
                    {
                        steps: [
                            "Open **Stock** in the sidebar and choose **New product**.",
                            "Type the **name** as you would say it to a customer.",
                            "Choose a **category**.",
                            "Put in the cost price — what you pay for one — and the selling price.",
                            "Put in how many you have now, and save.",
                        ],
                        only: ['desktop'],
                    },
                    {
                        steps: [
                            "Open the **Stock** tab and tap **Add**.",
                            "Type the **name** as you would say it to a customer.",
                            "Choose a **category**.",
                            "Put in the cost price — what you pay for one — and the selling price.",
                            "Put in how many you have now, and save.",
                        ],
                        only: ['android'],
                    },
                    { p: "**It checks as you type.** If something looks like a slip (a crate's price as the cost of one, an extra zero, a barcode in the wrong box, an item you already have), a note appears beside it with a button that puts it right. If the number is correct, choose **It's right** and carry on.", only: ['web'] },
                    { tip: "The cost price is the one people skip, and it is the most valuable field in the whole app. Without it, SalePilot can tell you your takings but not your profit." },
                    { p: "Under **More details** are the fields you will want eventually but not today: brand, supplier, description, a photo, weight and size, and your own custom attributes.", only: ['web'] },
                ],
            },
            {
                id: 'prices-and-margin',
                title: 'Prices, cost and profit',
                summary: 'Why two prices, and what the margin figure is telling you.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['price', 'cost', 'margin', 'profit', 'markup'],
                blocks: [
                    { p: "Every product has two prices, and they do two different jobs." },
                    {
                        bullets: [
                            "**Cost price** — what one costs you to buy or make. It never appears on a receipt and customers never see it.",
                            "**Selling price** — what you charge. This is what appears on the till.",
                        ],
                    },
                    { p: "The difference between them is your profit on one unit. Shown as a percentage of the selling price, that is your margin. A tin that costs you K8 and sells for K10 gives you K2, which is a 20% margin." },
                    { p: "SalePilot uses the cost price to work out the true profit on every sale and on every report. That is the difference between knowing you took K40,000 last month and knowing you made K7,000." },
                    { warn: "When your supplier puts their price up, change the cost price. If you leave it at the old figure, every report will tell you that you are making more than you are." },
                ],
            },
            {
                id: 'tax-on-products',
                title: 'Tax on a product',
                summary: 'Standard rate, zero-rated or exempt, and whether your shelf prices already include it.',
                apps: ['web'],
                keywords: ['tax', 'vat', 'zero rated', 'exempt', 'inclusive', 'tpin'],
                blocks: [
                    { p: "If your shop is registered for VAT, two things decide how tax is worked out: the rate that applies to each product, and whether the price on the shelf already has tax in it." },
                    { p: "**The rate.** On the product, under **Tax treatment**, choose what applies to it — the standard rate, zero-rated, or exempt. Most shops put almost everything on the standard rate and only mark the handful that differ." },
                    { p: "**Inclusive or exclusive.** In **Settings**, say whether your shelf prices already include tax. In most Zambian retail they do — the price on the shelf is the price the customer pays. If so, SalePilot works backwards out of that price to find the tax, rather than adding tax on top at the till." },
                    { note: "The till, the receipt, the reports and the VAT return all use the same single calculation, so what the customer paid, what the receipt says and what you declare can never disagree." },
                    { warn: "Set this up before you start trading, not after. Changing from exclusive to inclusive prices does not restate the sales you have already rung up." },
                ],
            },
            {
                id: 'barcodes',
                title: 'Barcodes',
                summary: 'Put the code on the product once, and every till knows it.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['barcode', 'sku', 'code', 'scan', 'label'],
                blocks: [
                    { p: "A barcode belongs to the product. Record it once and any till in the shop can scan it." },
                    {
                        steps: [
                            "Open the product and choose **Edit**.",
                            "Find the **Barcode** box, just under the name.",
                            "Either type the number printed under the bars, or choose **Scan** and scan the item. If another product already has it, you are told which.",
                            "Save.",
                        ],
                        only: ['web'],
                    },
                    {
                        steps: [
                            "Open the product.",
                            "Find the barcode field.",
                            "Either type the number printed under the bars, or scan the item.",
                            "Save.",
                        ],
                        only: ['desktop', 'android'],
                    },
                    { p: "For goods that come with a printed barcode, use the manufacturer's code. For loose goods you pack yourself, any code you invent is fine as long as you use it consistently and no two products share one." },
                    { tip: "If you scan something at the till that SalePilot does not know, it offers to create the product with that barcode already filled in. That is the quickest way to load a new line while you are standing at the counter." },
                ],
            },
            {
                id: 'categories',
                title: 'Categories',
                summary: 'Group what you sell so the till and the reports make sense.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['category', 'group', 'department', 'section'],
                blocks: [
                    { p: "Categories do two jobs: they group the buttons on the till so a cashier can find things, and they group your reports so you can see which part of the shop is earning." },
                    { p: "Keep them broad and few. Drinks, Groceries, Household, Airtime — not fourteen categories with two products in each." },
                    {
                        steps: [
                            "Open **Stock** and choose **Categories** in the row at the top, or add one straight from the product form.",
                            "Give it a name.",
                            "Save, then choose it on each product that belongs in it.",
                        ],
                        only: ['web'],
                    },
                    {
                        steps: [
                            "Open the categories screen from **Inventory**.",
                            "Add a category and give it a name.",
                            "Save, then choose it on each product that belongs in it.",
                        ],
                        only: ['desktop', 'android'],
                    },
                    { note: "A category can also carry which income account its sales go to in the books, which is how a shop with a restaurant keeps food takings separate from shop takings without doing anything extra at the till.", only: ['web'] },
                ],
            },
            {
                id: 'receive-stock',
                title: 'Add stock when a delivery arrives',
                summary: 'Put in what came, and at what cost.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['stock', 'delivery', 'receive', 'add stock', 'goods in', 'restock'],
                blocks: [
                    { p: "Every time goods come in, stock has to go up. There are two ways, and which one you use depends on whether you ordered it through SalePilot." },
                    { p: "**If you raised a purchase order**, receive the order instead — see the chapter on buying stock. That way the bill and the stock match up by themselves." },
                    { p: "**If you just bought it**, add the stock directly:" },
                    {
                        steps: [
                            "Open **Stock** and find the product.",
                            "Use the **+ Stock** button on its row, or open the product and choose **Change stock**.",
                            "**Came in** is already chosen. Type how many, or choose **Count in crates**.",
                            "If you paid a different price this time, choose **Price changed?** before you save.",
                            "Save. Stock goes up and the movement is recorded with your name on it.",
                        ],
                        only: ['web'],
                    },
                    {
                        steps: [
                            "Open **Stock** and choose **Receive stock** at the top, then pick the product. You can also use the menu at the end of its row.",
                            "Type how many cartons arrived and how many are in each. SalePilot works out the total. For loose items, leave one per carton.",
                            "Put in the carton price if it changed.",
                            "Save. Stock goes up and the movement is recorded with your name on it.",
                        ],
                        only: ['desktop'],
                    },
                    {
                        steps: [
                            "Open **More**, then **Receive stock**, and tap the product. You can scan its barcode instead of looking for it.",
                            "Type how many came in. If they came in cartons, choose **Cartons** and type how many cartons and how many are in each. SalePilot works out the total and shows what your stock will become.",
                            "Save. Stock goes up and the movement is recorded with your name on it.",
                        ],
                        only: ['android'],
                    },
                    { tip: "Do it as the delivery is unpacked, not at the end of the week. Stock figures are only as good as the last time somebody told the truth to the app." },
                ],
            },
            {
                id: 'adjust-stock',
                title: 'Correct stock, or write something off',
                summary: 'Breakages, theft, expiry and plain mistakes.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['adjust', 'write off', 'damage', 'expired', 'shrinkage', 'loss', 'correct'],
                blocks: [
                    { p: "Stock goes missing for honest reasons — a bottle breaks, milk goes off, something walks out of the door. Record it, because a stock figure you know is wrong is worse than no stock figure at all." },
                    {
                        steps: [
                            "Open the product and choose **Change stock**.",
                            "Choose **Went out**, then what happened: damaged or expired, stolen or missing, or your own use.",
                            "Type how many. You cannot take out more than the app says you have.",
                            "If the number in the app is simply wrong, choose **I counted it** and type what is on the shelf.",
                            "Save.",
                        ],
                        only: ['web'],
                    },
                    {
                        steps: [
                            "Open **Stock**, find the product and choose **Adjust stock** from the menu at the end of its row.",
                            "Choose **Set the count** to type what is really there, or **Add or take away** to type the change.",
                            "Choose the reason: damage, expiry, loss, or a correction.",
                            "Save.",
                        ],
                        only: ['desktop'],
                    },
                    {
                        steps: [
                            "Open the product and choose **Adjust Stock**.",
                            "Choose the reason: damage, expiry, loss, or a correction.",
                            "Type the number coming out (or going in, for a correction upwards).",
                            "Save.",
                        ],
                        only: ['android'],
                    },
                    { p: "Each adjustment is kept with its reason, the date and who did it, and you can see the whole history on the product. That history is how you notice that one line keeps going missing." },
                    { warn: "Do not fix a wrong stock figure by selling the difference on the till. That records takings you never had and tax you never charged. Use an adjustment." },
                ],
            },
            {
                id: 'stock-take',
                title: 'Count your stock (a stock take)',
                summary: 'Count the shelves, then let SalePilot correct itself to match.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['stock take', 'count', 'audit', 'variance', 'physical'],
                blocks: [
                    { p: "However careful you are, the number in the app drifts away from the number on the shelf. A stock take brings them back together." },
                    {
                        steps: [
                            "Open **Stock** and start a new stock take.",
                            "Go round the shop and type what you actually count for each product. You can scan a barcode to jump straight to a line instead of searching for it.",
                            "Leave anything you have not counted blank. Only what you count is changed.",
                            "When you are finished, finalise the count. SalePilot shows you each difference, then sets your stock to the counted figures.",
                        ],
                        only: ['web'],
                    },
                    {
                        steps: [
                            "Choose **More** in the sidebar, then **Stock take**, and choose **Start counting**.",
                            "Go round the shop and type what you actually count for each product. Press **Enter** to move to the next one.",
                            "Leave anything you have not counted blank. **Not counted yet** shows what is left.",
                            "Choose **Finish stock take**. SalePilot shows you each difference, then sets your stock to the counted figures.",
                        ],
                        only: ['desktop'],
                    },
                    {
                        steps: [
                            "Open **More**, then **Stock take**, and choose **Start a count**.",
                            "Go round the shop and type what you actually count for each product, or tap the tick if the number shown is right. Each count is saved as you move on.",
                            "Leave anything you have not counted blank. **To count** shows what is left, and **Different** shows what did not match.",
                            "Choose **Finish count**. Your stock is then set to the counted figures.",
                        ],
                        only: ['android'],
                    },
                    { note: "A stock take can be left open and carried on later, which matters in a shop that cannot close for the afternoon. You can cancel it instead, and nothing changes." },
                    { tip: "Count a few categories at a time, often, rather than the whole shop once a year. You find problems while you can still do something about them." },
                    { warn: "Finalising overwrites the app's figures with yours. Count carefully, and look at the differences before you commit." },
                ],
            },
            {
                id: 'low-stock',
                title: 'Low stock and reorder levels',
                summary: 'Get told before you run out, not after.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['low stock', 'reorder', 'alert', 'out of stock', 'safety stock', 'running low'],
                blocks: [
                    { p: "Running out of the thing that sells best is the most expensive mistake a small shop makes, and it is entirely avoidable." },
                    { p: "On each product, fill in **Warn me when I am down to**. For something you sell ten of a day and which takes three days to arrive, thirty is about right, plus a little to be safe.", only: ['web'] },
                    { p: "On each product, set a **Reorder Point** — the level at which you want to be told. For something you sell ten of a day and which takes three days to arrive, thirty is about right, plus a little to be safe.", only: ['desktop', 'android'] },
                    { p: "Anything at or below its reorder point shows up in the alerts, on the dashboard, and in the low-stock list you can export and take to your supplier.", only: ['web'] },
                    { p: "Anything at or below its reorder point is marked in **Stock**. Choose **Low stock** at the top to see only those, or **Low-stock report (PDF)** from the menu to take a list to your supplier.", only: ['desktop'] },
                    { p: "Anything at or below its reorder point is flagged in **Inventory** and on your reports.", only: ['android'] },
                    { tip: "Set reorder points on your top twenty lines and leave the rest alone. Twenty useful alerts beat four hundred you learn to ignore." },
                ],
            },
            {
                id: 'stock-helper',
                title: 'Let the Stock helper check your stock',
                summary: 'Reorder levels, prices and stock problems, worked out from your own sales.',
                apps: ['web'],
                keywords: ['autopilot', 'stock helper', 'reorder point', 'suggestion', 'price', 'margin', 'not selling', 'dead stock'],
                blocks: [
                    { p: "You do not have to work out reorder levels yourself. Open **Stock**, then **Stock helper**. It goes through your sales and shows you three lists:" },
                    {
                        bullets: [
                            "**Stock problems** — items that have run out, are not selling, or whose count looks wrong, with a button to put each one right.",
                            "**Reorder points** — a better level for each item, based on how fast it sells and how long your supplier takes.",
                            "**Prices** — items whose cost has gone up while the price stayed the same.",
                        ],
                    },
                    { note: "Nothing changes by itself. Tick the suggestions you agree with and confirm, and leave the rest." },
                ],
            },
            {
                id: 'needs-a-look',
                title: 'Fix products that need a look',
                summary: 'Go through items sold at a loss, entered twice, below zero, or missing a price or cost.',
                apps: ['web'],
                keywords: ['mistake', 'wrong price', 'loss', 'duplicate', 'twice', 'missing cost', 'no price', 'fix'],
                blocks: [
                    { p: "When something in your products looks wrong, a box at the top of **Stock** says how many need a look. It goes away when there is nothing to fix." },
                    {
                        steps: [
                            "Choose **Fix them**. The worst problem opens first, with its fix on the same screen. To start with a particular product, choose **Fix** beside it.",
                            "Correct the price, the cost or the count, then choose **Save and next**. It is saved before the next one opens.",
                            "For an item entered twice, pick the one to keep and say how many there are altogether. The other is archived. If they really are two products, choose **They are different products**.",
                            "Not sure about one? Choose **Skip for now**. To stop, choose **Continue later**. Everything you saved stays saved, and **Fix them** carries on with what is left.",
                        ],
                    },
                    { note: "What you mark as right is remembered on the device you used. If the price or the cost changes later, it is checked again." },
                ],
            },
            {
                id: 'bulk-changes',
                title: 'Change many products at once',
                summary: 'Reprice a whole category, move products, archive what you no longer sell.',
                apps: ['web'],
                keywords: ['bulk', 'reprice', 'price increase', 'archive', 'import', 'csv', 'export'],
                blocks: [
                    { p: "When a supplier puts prices up across a range, you do not have to open forty products." },
                    {
                        steps: [
                            "Open **Stock** and tick the products you want to change.",
                            "Choose the repricing action and say how: a percentage up or down, or a fixed amount.",
                            "If some prices would end up below cost, they are listed and left alone unless you tick **Change them anyway**.",
                            "Apply. You are told if any failed.",
                        ],
                    },
                    { p: "The same selection can move products to a different category, or archive them. **Archiving** takes a product off the till without deleting its history, which is what you want for something you no longer stock — the sales you already made still count." },
                    { p: "**Loading a lot of products at once.** Use **Export CSV** to get a spreadsheet of what you have, fill in rows in the same shape, and use **Import CSV** to load it back. Export first and use that file as your template, rather than building one from scratch. Rows that look like a mistake are listed for you to check before anything is saved." },
                    { warn: "Check a couple of products after a bulk reprice before you open the shop. A percentage applied to the wrong selection is a bad morning." },
                ],
            },
            {
                id: 'non-stock-items',
                title: 'Things you sell that are not stock',
                summary: 'Services, labour, delivery fees and anything you cannot run out of.',
                apps: ['web'],
                keywords: ['service', 'labour', 'delivery', 'fee', 'track stock', 'not stocked'],
                blocks: [
                    { p: "Not everything you sell is a thing on a shelf. A haircut, an hour of labour, a delivery charge and a night in a room are all sold at the till but none of them has a stock level that can go down." },
                    { p: "For these, turn stock tracking off on the product. It then sells normally, counts towards your takings and your reports, and never shows as out of stock or low." },
                    { note: "This is the same mechanism the Rooms app uses: a room type is simply a product that is not stock-tracked, which is why a night in a room shows up in your sales reports exactly like a crate of drinks." },
                ],
            },
            {
                id: 'closing-stock',
                title: 'What your stock is worth',
                summary: 'The closing stock report, and why your accountant asks for it.',
                apps: ['web'],
                keywords: ['closing stock', 'valuation', 'worth', 'value', 'report', 'accountant'],
                blocks: [
                    { p: "Your stock is money sitting on a shelf. The closing stock report in **Stock** values it at what you paid, product by product, and gives you one total." },
                    { p: "You need this figure at the end of a period to work out what you really made, and it is normally the first thing an accountant asks for. SalePilot works it out from your cost prices and your stock levels, so it is only as good as those two — which is the real reason to keep cost prices current and to do stock takes." },
                ],
            },
            {
                id: 'wholesale-prices',
                title: 'Sell wholesale and by the carton',
                summary: 'Wholesale prices, cheaper prices for larger quantities, and cartons sold whole.',
                apps: ['web'],
                keywords: ['wholesale', 'carton', 'dozen', 'bulk', 'pack', 'discount', 'price', 'quantity'],
                blocks: [
                    { p: "Switch this on if you also sell in bulk. The till then works out the right price by itself, from who is buying and how many they take." },
                    {
                        steps: [
                            "Open **Stock**, tap **More**, then **Wholesale prices**, and tap **Start selling wholesale**. A **Wholesale** tab now stays in Stock.",
                            "To price everything quickly, set a percentage off and tap **Fill empty boxes**. It skips any price that would not cover what you pay.",
                            "Correct any price by typing over it. Enter goes to the next product. Tap **Save prices**.",
                            "In **Customers**, or at the till, tick **Wholesale buyer** on the people who get your wholesale price. Only an owner or manager can do this.",
                        ],
                    },
                    { p: "To charge less from a certain quantity, or give a carton its own barcode, tap the product's name and use its **Wholesale** section." },
                    { p: "At the till, tap **Customer** and pick a wholesale buyer from the list. Type the quantity on the line and press Enter to carry on scanning, or tap **+ Carton** to add a whole one." },
                    { p: "Stock is always counted in single units. A carton of 24 takes 24 off the shelf." },
                ],
            },
        ],
    },
];
