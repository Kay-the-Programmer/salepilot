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
                            "Put the customer on a sale at the till and save them there.",
                            "Their full record, including what they owe and what they have bought, lives in the web app under **Customers**.",
                        ],
                        only: ['desktop', 'android'],
                    },
                    { note: "SalePilot matches a phone number on its last nine digits, so a number typed with the country code and the same number typed without it are treated as the same person. You will not end up with two records for one customer because of how it was typed." },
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
