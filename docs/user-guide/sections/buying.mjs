/** Chapter 5 — suppliers and buying stock. */

export default [
    {
        id: 'buying',
        title: 'Buying stock',
        icon: 'buying',
        summary: 'Your suppliers, the orders you place with them, and the bills that follow.',
        articles: [
            {
                id: 'suppliers',
                title: 'Add a supplier',
                summary: 'Who you buy from, and how to reach them.',
                apps: ['web'],
                keywords: ['supplier', 'vendor', 'wholesaler', 'add'],
                blocks: [
                    { p: "A supplier is anybody you buy from — a wholesaler, a farmer, a distributor. Recording them means an order takes two taps instead of a phone call and a notebook." },
                    {
                        steps: [
                            "Open **Buy Stock** and go to **Suppliers**.",
                            "Choose to add a supplier.",
                            "Fill in the name and a phone number. Add the contact person, email and address if you have them.",
                            "Save.",
                        ],
                    },
                    { p: "Open any supplier afterwards to see everything you have ordered from them, what you have received, and what you still owe them." },
                    { tip: "Put the supplier on each product you buy from them. The reorder suggestions then group what is running low by supplier, which is how one order becomes one phone call." },
                ],
            },
            {
                id: 'import-suppliers',
                title: 'Import suppliers from your phone',
                summary: 'Bring in the people you already buy from.',
                apps: ['web'],
                keywords: ['import', 'phone contacts', 'vcf', 'phone book', 'supplier'],
                blocks: [
                    { p: "If they are already in your phone, there is no need to type them again. Phones save contacts as a .vcf file, and SalePilot reads it." },
                    {
                        steps: [
                            "On your phone, open **Contacts** and export or share the ones you want. Save the .vcf file.",
                            "Open **Buy Stock** and go to **Suppliers**.",
                            "Choose **Import**, then **Choose contact file**, and pick the file.",
                            "Tick the ones to add. Nobody is ticked for you, because a phone book is family as well as business.",
                            "Tap the button at the bottom to add them.",
                        ],
                    },
                    { p: "A contact with a company is saved under the company, with the person as who to ask for. Photos and private notes are left out." },
                    { note: "Anyone whose number or email you already have is marked **Already saved** and is not added twice. You need to be online to import." },
                ],
            },
            {
                id: 'purchase-order',
                title: 'Place an order with a supplier',
                summary: 'A purchase order is a written record of what you asked for.',
                apps: ['web'],
                keywords: ['purchase order', 'po', 'order', 'buy', 'restock'],
                blocks: [
                    { p: "A purchase order says what you ordered, from whom, at what price. It is worth raising even for an order you place over the phone, because when the delivery arrives you can check it against something instead of remembering." },
                    {
                        steps: [
                            "Open **Buy Stock** and go to **Orders**.",
                            "Start a new order and choose the supplier.",
                            "Add each product and how many you want. The cost price you last paid is filled in for you — change it if the supplier has quoted differently.",
                            "Save the order. You can send it to the supplier as a PDF.",
                        ],
                    },
                    { p: "An order moves through states as real life happens to it: raised, then part-received, then fully received. Nothing is added to your stock until you receive it." },
                ],
            },
            {
                id: 'receive-order',
                title: 'Receive a delivery against an order',
                summary: 'Tick off what actually arrived — not what you ordered.',
                apps: ['web'],
                keywords: ['receive', 'delivery', 'goods received', 'short delivery', 'po'],
                blocks: [
                    { p: "Suppliers short-deliver. Receiving is where you record what came, which is often not what you asked for." },
                    {
                        steps: [
                            "Open **Buy Stock**, go to **Orders** and open the order.",
                            "Choose to receive it.",
                            "For each line, type how many actually arrived. Leave a line at zero if none of it came.",
                            "Confirm. Those quantities go into your stock, and the order shows as part- or fully received.",
                        ],
                    },
                    { p: "You can receive the same order more than once, as the rest of it turns up. Each receipt adds to your stock on the day it happened." },
                    { note: "The supplier's bill follows what you received, not what you ordered. That is deliberate: you should never be invoiced in SalePilot for goods that did not arrive." },
                    { warn: "Receive the delivery on the day it arrives. Receiving a Monday delivery on Friday means your stock was wrong for four days, and so was every reorder alert in between." },
                ],
            },
            {
                id: 'reorder-suggestions',
                title: 'Let SalePilot tell you what to buy',
                summary: 'What is running low, grouped by supplier, in two taps.',
                apps: ['web'],
                keywords: ['reorder', 'suggestions', 'buy stock', 'low stock', 'auto'],
                blocks: [
                    { p: "SalePilot already knows what you have, what sells and how fast. The **Buy stock** action on the **Buy Stock** dashboard turns that into a list of what to order." },
                    {
                        steps: [
                            "Open **Buy Stock**. The dashboard shows how many lines are running low.",
                            "Choose **Buy stock**. Everything at or below its reorder point is listed, with a suggested quantity, grouped by the supplier you buy it from.",
                            "Adjust any quantity you disagree with, or take a line out.",
                            "Place the orders. One draft purchase order is created per supplier.",
                        ],
                    },
                    { p: "The suggestion uses the same reorder rule the alerts use, so the two can never disagree with each other." },
                    { note: "Reorder suggestions are part of the Shop plan and above." },
                    { tip: "Treat the suggested quantity as a starting point. It does not know that Christmas is coming or that the road to the wholesaler is closed." },
                ],
            },
            {
                id: 'supplier-bills',
                title: "Supplier bills and paying them",
                summary: 'What you owe, to whom, and by when.',
                apps: ['web'],
                keywords: ['bill', 'invoice', 'supplier', 'payable', 'pay', 'owe', 'due'],
                blocks: [
                    { p: "When a supplier invoices you for goods you have received, record the bill. It then sits in **Bills to pay** in the **Books** app until you pay it." },
                    {
                        steps: [
                            "Open **Books** and go to **Bills to pay**.",
                            "Add the bill: the supplier, their invoice number, the amount and the date it is due.",
                            "Save. It appears in the list of what you owe.",
                            "When you pay it, record the payment against the bill and say how you paid.",
                        ],
                    },
                    { p: "The list shows you how old each bill is, so you can see what is about to go overdue rather than finding out when the supplier rings." },
                    { note: "A bill and the goods are two separate events. The goods going onto your shelf and the invoice arriving often happen days apart, and SalePilot keeps both dates — which is why your stock can be right while a bill is still outstanding." },
                ],
            },
        ],
    },
];
