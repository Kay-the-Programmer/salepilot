/** Chapter 4 — customers, loyalty and messaging. */

export default [
    {
        id: 'customers',
        title: 'Customers',
        icon: 'customers',
        summary: 'Who buys from you, what they owe, and how to keep them coming back.',
        articles: [
            {
                id: 'add-customer',
                title: 'Add a customer',
                summary: 'A name and a phone number is enough to start.',
                apps: ['web', 'desktop', 'android'],
                keywords: ['customer', 'add', 'new', 'contact', 'phone'],
                blocks: [
                    { p: "Most customers get added at the till, which is the right moment — you have them in front of you. You can also add one properly, with everything you know about them." },
                    {
                        steps: [
                            "Open **Customers** and choose to add one.",
                            "Fill in the name and the phone number. Everything else — email, address, a note — is optional.",
                            "Save.",
                        ],
                        only: ['web'],
                    },
                    {
                        steps: [
                            "Put the customer on a sale at the till and save them there, or open **Customers** in the sidebar and choose **Add customer**.",
                            "**Customers** also shows who owes you. Choose **Owes** to see only them, and **Collect** to take a payment.",
                        ],
                        only: ['desktop'],
                    },
                    {
                        steps: [
                            "Put the customer on a sale at the till and save them there, or open **Customers** and choose **Add**.",
                            "To correct their details, tap their name, then **Edit**. Only an owner or admin can edit or delete a customer.",
                            "What they have bought is in the web app under **Customers**.",
                        ],
                        only: ['android'],
                    },
                    { note: "SalePilot matches a phone number on its last nine digits, so a number typed with the country code and the same number typed without it are treated as the same person. You will not end up with two records for one customer because of how it was typed." },
                ],
            },
            {
                id: 'import-customers',
                title: 'Import customers from your phone',
                summary: 'Bring in the people already in your contacts.',
                apps: ['web'],
                keywords: ['import', 'phone contacts', 'vcf', 'phone book', 'customers'],
                blocks: [
                    { p: "If they are already in your phone, there is no need to type them again. Phones save contacts as a .vcf file, and SalePilot reads it." },
                    {
                        steps: [
                            "On your phone, open **Contacts** and export or share the ones you want. Save the .vcf file.",
                            "Open **Customers**.",
                            "Choose **Import**, then **Choose contact file**, and pick the file.",
                            "Tick the ones to add. Nobody is ticked for you, because a phone book is family as well as business.",
                            "Tap the button at the bottom to add them.",
                        ],
                    },
                    { p: "Names, numbers, emails and addresses come in. Photos and private notes do not. If somebody has more than one number, the others are kept in their notes." },
                    { note: "Anyone whose number or email you already have is marked **Already saved** and is not added twice. You need to be online to import." },
                ],
            },
            {
                id: 'customer-history',
                title: 'What a customer has bought',
                summary: 'Every sale, every payment, in one place.',
                apps: ['web'],
                keywords: ['history', 'purchases', 'customer', 'profile', 'statement'],
                blocks: [
                    { p: "Open any customer in **Customers** and you get their whole story: every sale, what they paid and how, what they still owe, their loyalty points, and any messages you have exchanged." },
                    { p: "The same page shows their room bookings, quotes and invoices, online and scanned orders, open bills, reward codes, follow-ups, complaints and any debt reminders they were sent. A section only appears when there is something in it." },
                    { p: "**Tags** are your own labels, such as Builder or Pays late. Add them under the customer's name, then use **Any tag** above the customer list to see everybody with that tag." },
                    { p: "This is the screen to open before you give someone credit, or when a regular asks what they bought last time." },
                ],
            },
            {
                id: 'customer-accounts',
                title: 'Customer accounts and credit limits',
                summary: 'Let a customer buy now and pay later, without losing track.',
                apps: ['web'],
                keywords: ['credit', 'account', 'limit', 'owe', 'debtor', 'receivable', 'statement'],
                blocks: [
                    { p: "A customer account is a running balance: sales you let them take without paying push it up, payments they make bring it down." },
                    {
                        steps: [
                            "Open the customer and set a **credit limit** — the most you are prepared to let them owe at any one time.",
                            "Sell to them on account at the till. If a sale would take them past the limit, SalePilot warns you before it completes.",
                            "Record each payment they make against their account.",
                        ],
                    },
                    { p: "**Customers owe you** in the **Books** app lists everybody with a balance and how old each debt is, so you can see at a glance who has been owing for sixty days and who paid last week." },
                    { p: "You can produce a statement for a customer — a list of what they bought, what they paid, and what is left — and send it to them." },
                    { tip: "Set a limit for everyone you give credit to, even a limit you think is generous. An account with no limit is how a K500 favour becomes a K12,000 problem." },
                ],
            },
            {
                id: 'debt-reminders',
                title: 'Automatic debt reminders',
                summary: 'Ask for what you are owed without having to remember.',
                apps: ['web'],
                keywords: ['debt', 'reminder', 'owe', 'overdue', 'credit', 'collect', 'automatic'],
                blocks: [
                    { p: "SalePilot can message customers who owe you: once shortly before an invoice is due, then every few days after it is late, until they pay or you have asked enough times. It is off until an owner turns it on." },
                    {
                        steps: [
                            "Open **Customers**, then **Follow-ups**, then **Debt reminders**.",
                            "Choose SMS or WhatsApp, and check the wording.",
                            "Set how often to ask, when to stop, and the time of day.",
                            "Look at **Who would be asked today**. Those are the people who will hear from you.",
                            "Turn the switch on.",
                        ],
                    },
                    { p: "A customer gets one message for everything overdue, never more than one a day, and nothing in the evening. The debt is checked again just before each message, so somebody who has just paid is left alone." },
                    { p: "To leave somebody out, open them and choose **Pause automatic reminders**. A customer who replies STOP on WhatsApp is paused for you, and is taken off offers too." },
                    { note: "Every credit sale now has a due date. An older one without a date counts as due 30 days after the sale, and you can change that number of days." },
                    { warn: "Each SMS is charged for, and SMS is part of the Shop plan and above. WhatsApp needs a template approved by Meta; the screen shows the wording to submit." },
                ],
            },
            {
                id: 'follow-ups',
                title: 'Follow-ups and complaints',
                summary: 'What you promised a customer, and what went wrong.',
                apps: ['web'],
                keywords: ['follow-up', 'task', 'complaint', 'call back', 'promise', 'problem'],
                blocks: [
                    { p: "When you promise to ring somebody back or get something in for them, write it down as a follow-up. On the morning it is due, a notice appears in your notifications." },
                    {
                        steps: [
                            "Open the customer and choose **Add** beside Follow-ups, or open **Follow-ups** and choose **New follow-up**.",
                            "Say what needs doing, when, and who should do it.",
                            "Tick it off when it is done. The name of whoever did it is kept.",
                        ],
                    },
                    { p: "**Complaints** work the same way. Log what went wrong, then choose **Resolve** and say how you put it right. A complaint is kept even if the customer is later deleted." },
                ],
            },
            {
                id: 'loyalty',
                title: 'Loyalty points and rewards',
                summary: 'Give regulars a reason to come back to you.',
                apps: ['web'],
                keywords: ['loyalty', 'points', 'rewards', 'regulars', 'discount'],
                blocks: [
                    { p: "The **Loyalty** section of **Customers** lets you give points for spending and let customers trade them in." },
                    {
                        steps: [
                            "Open **Customers** and go to **Loyalty**.",
                            "Set how points are earned — for example one point for every Kwacha spent.",
                            "Set what points are worth when they are redeemed.",
                            "Save. From then on, any sale with a customer attached earns them points automatically.",
                        ],
                    },
                    { p: "A customer's points show on their profile and at the till when you attach them to a sale, so a cashier can offer to use them." },
                    { warn: "A reward is a discount: it comes out of your margin. Work out what you can afford to give back before you set the rate, not afterwards." },
                ],
            },
            {
                id: 'whatsapp',
                title: 'WhatsApp your customers',
                summary: 'Receipts, replies and a shared inbox.',
                apps: ['web'],
                keywords: ['whatsapp', 'message', 'chat', 'inbox', 'receipt', 'reply'],
                blocks: [
                    { p: "Most customers would rather have a receipt on WhatsApp than on paper, and most would rather ask a question there than ring. The **WhatsApp** section of **Customers** is a shared inbox for exactly that." },
                    { p: "**Sending a receipt** needs nothing set up: finish a sale with a phone number on it and choose the WhatsApp option on the receipt screen." },
                    { p: "**The two-way inbox** needs your shop's WhatsApp Business number connected. Once it is, messages customers send arrive in the inbox, anybody with permission can answer, and the whole conversation is kept against that customer." },
                    { warn: "If the top of the screen says **Replies not working**, you can send but nothing customers write back reaches you. Choose **Fix it**: the App Secret from your Meta app is missing or is not the right one." },
                    { p: "**Automatic replies** are off until you turn them on under **Connect**. While they are on, an AI assistant answers customers for you; while they are off, messages wait in the inbox for your staff." },
                    { p: "**Offers go only to customers who said yes.** Tick **Agreed to hear about offers** when you add or edit a customer. Broadcasts and campaigns leave everybody else out, and a customer who replies STOP is taken off for you." },
                    { note: "WhatsApp delivers ordinary text only to somebody who wrote to you in the last 24 hours. To reach anybody else, such as customers who have gone quiet, send a template approved in WhatsApp Manager." },
                    { note: "Because the conversation hangs off the customer record, the next person to serve them can see what was already discussed. That is the point of a shared inbox rather than somebody's personal phone." },
                ],
            },
            {
                id: 'sms',
                title: 'Send an SMS',
                summary: 'For the customers who are not on WhatsApp.',
                apps: ['web'],
                keywords: ['sms', 'text', 'message', 'reminder'],
                blocks: [
                    { p: "SMS reaches a phone that has no internet, which makes it the right tool for a payment reminder or a short notice. It is part of the Shop plan and above." },
                    { p: "Messages go out under your shop's name, so the customer can see who it is from rather than a number they do not recognise. The name is set in **Settings**." },
                    { tip: "Keep it to one message and put the point in the first line. A reminder that says what is owed and by when does its job; a paragraph does not get read." },
                ],
            },
            {
                id: 'customer-insights',
                title: 'Who your best customers are',
                summary: 'Insights, without you having to work anything out.',
                apps: ['web'],
                keywords: ['insights', 'best customers', 'segments', 'analytics', 'repeat'],
                blocks: [
                    { p: "The insights further down the **Customers** dashboard read your sales and tells you things you would otherwise have to guess: who spends the most, who has not been in for a while, and how many customers come back." },
                    { p: "The most useful list is usually the regulars who have gone quiet. A short message to ten of those is worth more than an advert to a thousand strangers." },
                ],
            },
        ],
    },
];
