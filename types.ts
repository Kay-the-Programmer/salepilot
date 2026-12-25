


export interface VerificationDocument {
    id: string;
    name: string;
    url: string;
    uploadedAt: string;
}

export interface ProductVariant {
    name?: string; // e.g., size/color label
    sku: string;
    price: number;
    stock: number;
    unitOfMeasure?: 'unit' | 'kg';
}

/** From this many units, each one costs this much. */
export interface PriceTier { minQty: number; price: number }

/** A carton, dozen or bale sold whole at its own price. */
export interface SellPack { name: string; units: number; price: number; barcode?: string | null }

export interface Product {
    id: string;
    /** Sizes/colours: siblings share a group id; see s-back init_inventory_depth.ts. */
    variantGroupId?: string | null;
    variantGroupName?: string | null;
    variantOptions?: Record<string, string> | null;
    /** Batches and expiry dates are kept for this product. */
    tracksExpiry?: boolean;
    name: string;
    description: string;
    sku: string;
    barcode?: string;
    // DEPRECATED: category: string;
    categoryId?: string;
    price: number; // Retail Price
    /**
     * How this product is taxed. Zero-rated and exempt both attract no tax
     * but are reported differently on a VAT return, so they are kept apart.
     * Absent means standard-rated.
     */
    taxClass?: 'standard' | 'zero' | 'exempt';
    costPrice?: number;
    stock: number;
    /**
     * Does this item hold stock?
     *
     * False for made-to-order menu items: a kitchen can keep serving steak
     * without anyone counting steaks, so the till must never refuse the sale
     * and the sale must never decrement anything. Bottled drinks stay tracked.
     *
     * Absent means tracked — which is what every product did before the field
     * existed, and what a shop expects.
     */
    trackStock?: boolean;
    /**
     * Finished for now — the kitchen has run out.
     *
     * Separate from stock on purpose: a made-to-order dish holds no stock, so
     * nothing else can say it has run out. It hides the item from the customer's
     * phone and refuses orders for it, and changes nothing else about the
     * product — clearing it puts the dish straight back on sale.
     */
    soldOut?: boolean;
    /**
     * Does a room charge its stay through this product?
     *
     * Server-computed, read-only. Room nights are real catalogue rows — a sale
     * needs something to sell, and the books need accounts — but they are not
     * stock, so every stock-facing screen leaves them out: no shelf, no
     * reorder point, nothing to count. Which nights, which room and who is in
     * it are the Rooms app's business.
     */
    isRoomNight?: boolean;
    /**
     * What the item IS — see utils/itemKind.ts. The server decides the rules
     * that follow (what can be counted, bought, sold, put on a menu) and keeps
     * `trackStock` equal to "is this kind counted".
     */
    itemKind?: 'stock' | 'made_to_order' | 'ingredient' | 'room';
    unitOfMeasure?: 'unit' | 'kg';
    imageUrls: string[];
    supplierId?: string;
    brand?: string;
    reorderPoint?: number;
    safetyStock?: number;
    weight?: number; // kg
    dimensions?: string; // e.g., "W x H x D cm"
    variants?: ProductVariant[];
    status: 'active' | 'archived';
    customAttributes?: { [attributeId: string]: string };
    createdAt?: string;
    updatedAt?: string;
    // Carton / bulk pricing fields
    cartonPrice?: number;     // Total price of one carton/box
    unitsPerCarton?: number;  // Number of sellable units per carton
    cartonsReceived?: number; // Total cartons received (for reference)
    /**
     * Wholesale selling (utils/wholesalePricing.ts). `cartonPrice` above is what
     * the SUPPLIER charges; what a customer pays for a carton is in `sellPacks`.
     */
    wholesalePrice?: number | null;
    priceTiers?: PriceTier[] | null;
    sellPacks?: SellPack[] | null;
}

export interface User {
    id: string;
    name: string;
    email: string;
    role: 'superadmin' | 'admin' | 'staff' | 'inventory_manager' | 'customer' | 'supplier';
    phone?: string;
    token?: string; // JWT returned on login (stored client-side)
    /** Put on each sale, so one sent after a change of cashier stays with whoever made it. */
    soldByToken?: string | null;
    currentStoreId?: string; // Multi-tenant: currently selected store
    profilePicture?: string;
    onboardingState?: {
        completedActions: string[];
        dismissedHelpers: string[];
        lastUpdated?: string;
    };
    isVerified?: boolean;
    /** Whether the shop itself is open; the Super Admin can suspend it. */
    storeStatus?: 'active' | 'inactive' | 'suspended';
    subscriptionStatus?: 'trial' | 'active' | 'past_due' | 'canceled';
    subscriptionEndsAt?: string;
    subscriptionPlan?: string;
    /**
     * Does this person OWN the shop they are in, rather than merely holding
     * `admin` in it? Derived server-side from `stores.owner_id` on every
     * request — never sent up, so setting it here changes nothing.
     *
     * A second admin was indistinguishable from the owner everywhere before
     * this. Used to render the owner-only report switches read-only.
     */
    isStoreOwner?: boolean;
}

/**
 * A line on the current sale.
 *
 * `trackStock` is carried on the line, not looked up from the product, because
 * the cart is restored from localStorage with no catalog beside it — and a
 * restored made-to-order line that lost the flag would be clamped to a stock
 * figure of zero and silently vanish.
 */
export interface CartItem {
    productId: string;
    name: string;
    sku: string;
    price: number;
    quantity: number;
    stock: number; // To check against when increasing quantity
    /** False for a made-to-order item: no stock ceiling, nothing decremented. */
    trackStock?: boolean;
    unitOfMeasure?: 'unit' | 'kg';
    returnedQuantity?: number;
    costPrice?: number; // Cost of the item at the time of sale
    /**
     * Carried from the product so the till taxes the line the way the server
     * will. Without it a mixed basket is quoted at the standard rate and
     * charged at another.
     */
    taxClass?: 'standard' | 'zero' | 'exempt';
    /**
     * The shelf price this line was added at. Its presence means the till may
     * work the price out again as the quantity or customer changes; a line from
     * a bill or a table order has none, because its price was already agreed.
     */
    listPrice?: number;
    /** "3 × Carton (24) + 5", when the line is sold by the pack. */
    soldAs?: string | null;
    /** Why the line is below the shelf price. */
    priceReason?: 'wholesale' | 'break' | 'pack' | null;
}

export interface Customer {
    id: string;
    name: string;
    email?: string;
    phone?: string;
    address?: {
        street: string;
        city: string;
        state: string;
        zip: string;
    };
    notes?: string;
    createdAt: string;
    storeCredit: number;
    accountBalance: number; // A/R Balance
    /** Pays wholesale prices at the till. */
    isWholesale?: boolean;
    /**
     * Membership, for customers who joined from a table code. Month and day
     * with no year: a birthday reward needs the date it falls on and nothing
     * else, and asking a customer their year of birth at a bar table is how you
     * lose the sign-up.
     */
    birthMonth?: number | null;
    birthDay?: number | null;
    /** They ticked the box to hear about offers. Never assumed. */
    marketingOptIn?: boolean;
    /** The shop's own labels: "Builder", "Pays late". */
    tags?: string[];
    /** Left out of automatic debt reminders. */
    debtRemindersPaused?: boolean;
    memberSince?: string | null;
}

export interface Payment {
    id: string;
    date: string;
    amount: number;
    method: string;
    reference?: string;
}

/**
 * Tax charged on one sale, split by the class it was charged under.
 *
 * Frozen when the sale is made. A receipt is a record of what was charged, so
 * reprinting one must not re-derive it against a rate or a classification that
 * has changed since.
 */
export interface TaxClassTotal {
    taxClass: 'standard' | 'zero' | 'exempt';
    ratePct: number;
    net: number;
    tax: number;
}

export interface Sale {
    /**
     * The room booking a stay's sale pays for. Required by the server for any
     * line that is a room night (item kinds): a night is sold only against a
     * booking, so the till and the Rooms calendar cannot disagree.
     */
    bookingId?: string;
    transactionId: string;
    timestamp: string;
    cart: CartItem[];
    total: number;
    subtotal: number;
    tax: number;
    /**
     * The tax split by class, as charged. Absent on sales made before this
     * existed, and on any whose tax could not be explained by the current
     * classes — a breakdown that does not sum to the tax on the receipt
     * would be worse than none.
     */
    taxBreakdown?: TaxClassTotal[] | null;
    /**
     * A manager's single-use approval, when the sale needs one — a discount
     * past the store limit, say. Sent with the sale and spent by the server;
     * never stored on it.
     */
    overrideId?: string;
    /** The cashier's note (`User.soldByToken`) from the moment of sale. */
    soldBy?: string;
    discount: number;
    storeCreditUsed?: number;
    refundStatus: 'none' | 'partially_refunded' | 'fully_refunded' | 'returned' | 'partially_returned';
    customerId?: string;
    customerName?: string;
    /** Phone number collected at the POS; the backend auto-saves it to the customer record. */
    customerPhone?: string;
    /**
     * The open bill this sale settled ("Table 4"), copied onto the sale so a
     * receipt and the sales history can still name it once the bill row has
     * been closed and forgotten. Descriptive only.
     */
    tabLabel?: string | null;
    /** Cashier who processed the sale — shown on the receipt ("Attended by"). */
    attendedBy?: string;
    attendedById?: string;
    totalRefunded?: number;
    /** The part of the refunds that came off what they owe instead of being paid back. */
    returnedOnAccount?: number;
    originalTotal?: number;
    // New fields for invoicing
    paymentStatus: 'paid' | 'unpaid' | 'partially_paid';
    fulfillmentStatus?: 'pending' | 'accepted' | 'fulfilled' | 'shipped' | 'cancelled';
    channel?: 'pos' | 'online';
    customerDetails?: {
        name: string;
        email?: string;
        phone?: string;
        address?: string;
    };
    amountPaid: number;
    cashReceived?: number;
    changeDue?: number;
    dueDate?: string;
    payments?: Payment[];
    // UI helper fields
    itemsCount?: number;
    paymentMethod?: string;
}

export interface Return {
    id: string;
    originalSaleId: string;
    timestamp: string;
    returnedItems: {
        productId: string;
        productName: string;
        quantity: number;
        reason: string;
        addToStock: boolean;
    }[];
    refundAmount: number;
    taxAmount: number;
    subtotalAmount: number;
    refundMethod: string;
}


export interface CustomAttribute {
    id: string;
    name: string;
}

/**
 * A category doubles as a MENU SECTION in hospitality mode, which is why it
 * carries a display order: a menu reads Starters → Desserts, never
 * alphabetically. Retail stores leave sortOrder at 0 and keep sorting by name.
 */
export interface Category {
    id: string;
    name: string;
    parentId: string | null;
    attributes: CustomAttribute[];
    revenueAccountId?: string;
    cogsAccountId?: string;
    /** Position on the menu. Lower comes first; 0 falls back to name order. */
    sortOrder?: number;
    /** Kept off the till — a seasonal section, or one not being served today. */
    isHidden?: boolean;
    /**
     * On the customer-facing menu.
     *
     * A catalogue holds everything a business has ever sold — Cleaning,
     * Packaging, Gas refills — and a menu is a DELIBERATE list, so a section
     * reaches it only because somebody put it there. False (or missing) means
     * the category is a stock category and nothing else.
     */
    onMenu?: boolean;
}

// --- Open bills (restaurants, bars, cafes) ---

/**
 * A line on an open bill. `name` and `price` are SNAPSHOTS taken when the item
 * was ordered, not a live read of the product — a menu reprice at seven must
 * not rewrite the bill a table has been drinking against since five.
 */
export interface OpenTabItem {
    id: string;
    tabId: string;
    productId: string | null;
    name: string;
    sku?: string | null;
    price: number;
    costPrice?: number;
    quantity: number;
    unitOfMeasure?: 'unit' | 'kg' | null;
    taxClass?: 'standard' | 'zero' | 'exempt' | null;
    trackStock?: boolean;
    addedBy?: string | null;
    createdAt?: string;
}

/**
 * A bill that stays open while a table keeps ordering.
 *
 * `status` carries the concurrency: 'settling' means a till has claimed this
 * bill and is posting its sale, which is what stops two tills charging the same
 * table twice.
 */
export interface OpenTab {
    id: string;
    label: string;
    status: 'open' | 'settling' | 'closed' | 'void';
    customerId?: string | null;
    note?: string | null;
    openedBy?: string | null;
    openedByName?: string | null;
    openedAt: string;
    updatedAt?: string;
    closedAt?: string | null;
    closedBy?: string | null;
    saleId?: string | null;
    voidReason?: string | null;
    /**
     * The reward a member had earned when they ordered from the table, carried
     * onto the bill so the till applies the discount the customer was promised
     * instead of hearing about it from them.
     */
    offerLabel?: string | null;
    offerDiscountPercent?: number | null;
    items: OpenTabItem[];
    /** Line count, for the bills list. */
    itemCount: number;
    /**
     * Sum of the frozen line prices — a running figure for the list, NOT a
     * quote. Discounts and tax are applied by the sale, server-side.
     */
    subtotal: number;
}

export interface CountedItem {
    productId: string;
    name: string;
    sku: string;
    expected: number;
    counted: number | null; // null means not yet counted
}

export interface StockTakeSession {
    id: string;
    startTime: string;
    endTime?: string;
    status: 'active' | 'completed';
    items: CountedItem[];
}

export interface Supplier {
    id: string;
    name: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    address?: string;
    paymentTerms?: string;
    bankingDetails?: string;
    notes?: string;
}

export interface POItem {
    productId: string;
    productName: string;
    sku: string;
    quantity: number;
    costPrice: number; // Cost at time of order
    receivedQuantity: number;
}

export interface ReceptionEvent {
    date: string;
    items: {
        productId: string;
        productName: string;
        quantityReceived: number;
    }[];
}

export interface PurchaseOrder {
    id: string;
    poNumber: string; // e.g., PO-2024-001
    /** Optional: an order can be raised before the supplier is decided. */
    supplierId?: string | null;
    supplierName: string; // denormalized for easy display ("Unassigned supplier" when none)
    status: 'draft' | 'ordered' | 'partially_received' | 'received' | 'canceled';
    items: POItem[];
    createdAt: string;
    orderedAt?: string;
    expectedAt?: string;
    receivedAt?: string;
    notes?: string;
    subtotal: number;
    shippingCost: number;
    tax: number;
    total: number;
    receptions?: ReceptionEvent[];
}

/**
 * A bank account a customer can pay into. Saved once on the store and reused on
 * every invoice, so the details are never retyped.
 */
export interface BankAccount {
    id: string;
    // Printed on invoices in exactly this order.
    bankName: string;
    swiftCode?: string;
    bankAddress?: string;
    accountName: string;
    accountNumber: string;
    branchName?: string;
    branchSortCode?: string;
    /** Off for an account kept on file but not offered to customers. */
    showOnInvoices?: boolean;
}

/** Invoice bank-detail rows, in the order they print. */
export const BANK_ACCOUNT_FIELDS: { key: keyof BankAccount; label: string }[] = [
    { key: 'bankName', label: 'Bank Name' },
    { key: 'swiftCode', label: 'Swift Code' },
    { key: 'bankAddress', label: 'Bank Address' },
    { key: 'accountName', label: 'Account Name' },
    { key: 'accountNumber', label: 'Account Number' },
    { key: 'branchName', label: 'Branch Name' },
    { key: 'branchSortCode', label: 'Branch Sort Code' },
];

export interface StoreSettings {
    storeId: string;
    // Store Information
    name: string;
    address: string;
    phone: string;
    email: string;
    website: string;
    /** Company logo (store_settings.logo_url) — heads quotations and invoices. */
    logoUrl?: string | null;
    /** Taxpayer ID printed on receipts, delivery notes, quotations and invoices. */
    tpin?: string | null;
    /** Trading line under the business name, e.g. "Office Furniture & Stationery". */
    businessTagline?: string | null;
    /**
     * How the store identifies itself in an SMS. Every store shares one
     * Africa's Talking account, so the display name is prepended to every
     * outgoing message server-side — a customer has no other way to tell who
     * texted them.
     */
    smsDisplayName?: string | null;
    /**
     * An approved alphanumeric sender id. Read-only to the store: it has to be
     * registered with MTN/Airtel/Zamtel and is approved by a superadmin, so a
     * shop cannot claim another business's brand. When set, the display-name
     * prefix is dropped — the handset already shows the name.
     */
    smsSenderId?: string | null;
    /** The sender id the store has asked for, waiting on approval. */
    smsSenderIdRequested?: string | null;
    smsSenderIdStatus?: 'none' | 'pending' | 'approved' | 'rejected';

    // Financial
    taxRate: number; // as a percentage, e.g., 10 for 10%
    /**
     * Shelf prices already contain tax, so it is extracted from the price
     * rather than added at the till. Off by default, which is the behaviour
     * every store had before the setting existed.
     */
    pricesIncludeTax?: boolean;
    /**
     * When a cashier must fetch a manager. A missing or null entry means that
     * action never needs one, which is how every store behaved before
     * approvals existed.
     */
    overrideThresholds?: {
        discountPercent?: number | null;
        refundAmount?: number | null;
        payOutAmount?: number | null;
        noSale?: boolean | null;
    } | null;
    currency: {
        symbol: string; // e.g., '$'
        code: string; // e.g., 'USD'
        position: 'before' | 'after';
    };

    // Receipt
    receiptMessage: string; // "Thank you for your purchase!"

    // Inventory
    lowStockThreshold: number; // Default reorder point if not set on product
    skuPrefix: string; // e.g., 'SP-'

    // POS
    enableStoreCredit: boolean;
    paymentMethods: { id: string; name: string; }[];
    supplierPaymentMethods: { id: string; name: string; }[];
    /**
     * Which till this store runs. 'hospitality' (restaurant, bar, cafe) sells
     * from a menu onto open bills; 'retail' is the product-grid till every
     * store had before the field existed, and remains the default. Set from the
     * business type at registration, changeable in Settings.
     *
     * Read it through `isHospitality()` in utils/hospitality.ts rather than
     * comparing here, so the condition lives in exactly one place.
     */
    businessMode?: 'retail' | 'hospitality';
    /**
     * Hour (0-11) the trading day starts. null/undefined = not chosen: 06:00
     * for hospitality, midnight for retail. Read via utils/businessDay.
     */
    dayStartHour?: number | null;
    /**
     * Whether this shop runs the Rooms app (rooms, bookings, room revenue).
     *
     * A switch of its own rather than a third `businessMode` value, because a
     * lodge with a restaurant is the ordinary case and the mode holds one
     * value. Off by default: a hardware shop is not shown a Rooms tile.
     *
     * Rooms is also a paid capability, so the switch being on is necessary but
     * not sufficient — `hasModule(settings, MODULES.LODGE)` still decides
     * whether the server will answer. Read it through `isLodgeEnabled()` in
     * utils/hospitality.ts.
     */
    lodgeEnabled?: boolean;
    /** The till offers wholesale prices, quantity breaks and packs. Off by default. */
    wholesaleEnabled?: boolean;
    /**
     * The shop's tier and billing state, served READ-ONLY beside the settings
     * (they live on `stores`). `hasModule` needs them to work out what the tier
     * includes; a save that sends them back is ignored by the server.
     */
    subscriptionPlan?: string | null;
    subscriptionStatus?: string | null;
    /**
     * The business types picked at registration (`stores.business_types`),
     * served alongside the settings because this is the store-shaped object
     * every screen already holds. Used for the venue's own wording — a bar's
     * bills are tabs, a restaurant's are tables.
     */
    businessTypes?: string[] | null;
    /** Printed on invoices under "Payment details". */
    bankAccounts?: BankAccount[];

    // Accounting Mappings
    taxAccountId?: string;
    revenueAccountId?: string;
    cogsAccountId?: string;
    inventoryAccountId?: string;
    cashAccountId?: string;
    arAccountId?: string;
    apAccountId?: string;

    // Integrations
    lencoPublicKey?: string; // Merchant's own public key for direct settlement
    lencoSecretKey?: string; // Merchant's own secret key for direct settlement. Managers only
    /** Both keys are saved, so automatic payments can be taken and checked. */
    lencoReady?: boolean;

    // Subscription entitlements (modular packaging — see MODULAR_PACKAGING_PLAN.md).
    // Runtime source of truth for which add-on modules/features the store has bought.
    // e.g. 'payment_gateway' unlocks automated mobile-money collection at checkout.
    enabledModules?: string[];
}

// --- Accounting Types ---

export type AccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';

export interface Account {
    id: string;
    name: string;
    number: string; // e.g., '1010'
    type: AccountType;
    // Special sub-type for automatic transaction mapping
    subType?: 'cash' | 'accounts_receivable' | 'inventory' | 'accounts_payable' | 'sales_tax_payable' | 'sales_revenue' | 'cogs' | 'store_credit_payable' | 'inventory_adjustment';
    balance: number;
    isDebitNormal: boolean; // true for assets, expenses. false for liability, equity, revenue
    description: string;
}

export interface JournalEntryLine {
    accountId: string;
    type: 'debit' | 'credit';
    amount: number;
    accountName: string; // denormalized for display
}

export interface JournalEntry {
    id: string;
    date: string;
    description: string;
    lines: JournalEntryLine[];
    source: {
        type: 'sale' | 'purchase' | 'manual' | 'payment';
        id?: string; // e.g., sale.transactionId or po.id
    };
    reference?: string;
}

export interface SupplierPayment {
    id: string;
    date: string;
    amount: number;
    method: string;
    reference?: string; // e.g., check number
}

export interface SupplierInvoice {
    id: string;
    invoiceNumber: string; // From the supplier
    supplierId: string;
    supplierName: string;
    purchaseOrderId: string;
    poNumber: string;
    invoiceDate: string;
    dueDate: string;
    amount: number;
    amountPaid: number;
    status: 'unpaid' | 'partially_paid' | 'paid' | 'overdue';
    payments: SupplierPayment[];
}

export interface Expense {
    id: string;
    date: string;
    description: string;
    amount: number;
    expenseAccountId: string;
    expenseAccountName: string;
    paymentAccountId: string;
    paymentAccountName: string;
    category?: string;
    reference?: string;
    createdBy: string;
    createdAt: string;
}


export interface RecurringExpense {
    id: string;
    description: string;
    amount: number;
    expenseAccountId: string;
    expenseAccountName: string;
    paymentAccountId: string;
    paymentAccountName: string;
    category?: string;
    reference?: string;
    frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';
    startDate: string;
    nextRunDate: string;
    status: 'active' | 'paused' | 'cancelled';
    createdBy: string;
    createdAt: string;
    updatedAt: string;
}

export interface FinancialSummary {
    summary: {
        inventoryValue: number;
        accountsReceivable: number;
        accountsPayable: number;
        storeCreditValue: number;
        cashBalance: number;
        totalAssets: number;
        totalLiabilities: number;
        equity: number;
    };
    period: {
        revenue: number;
        cogs: number;
        expenses: number;
        grossProfit: number;
        netIncome: number;
    };
    checks: {
        arMatch: boolean;
        apMatch: boolean;
        inventoryMatch: boolean;
        storeCreditMatch: boolean;
        hasProductsMissingCost: boolean;
        productsMissingCostCount: number;
        isTaxRatioSkewed: boolean;
    };
}

export interface Announcement {
    id: string;
    title: string;
    message: string;
    createdAt: string;
    senderName?: string;
    type?: string;
    /** Super Admin broadcasts only: info | warning | urgent | maintenance. */
    priority?: string;
    isRead?: boolean;
    link?: string;
}

// --- System Types ---

export interface AuditLog {
    id: string;
    timestamp: string;
    userId: string;
    userName: string;
    action: string;
    details: string; // e.g., "Product: 'Coffee Mug' (SKU: 12345)"
    storeId?: string; // tenant scope
}


// --- WhatsApp Integration ---

export interface WhatsAppConfig {
    store_id: string;
    phone_number_id: string;
    business_account_id?: string;
    webhook_verify_token: string;
    is_enabled: boolean;
    auto_reply_enabled: boolean;
    business_hours?: {
        start: string;
        end: string;
        timezone: string;
        days: number[]; // 0-6 (Sun-Sat)
    };
    away_message?: string;
    display_phone_number?: string;
    greeting_message?: string;
    /** Write-only Meta Cloud API token; the backend never echoes it back. */
    access_token?: string;
    /**
     * Write-only Meta **app secret** of the store's own Meta app. The backend
     * verifies every inbound webhook's signature with it, so without it
     * customer replies are rejected and never reach the inbox.
     */
    app_secret?: string;
}

export interface WhatsAppConversation {
    id: string;
    store_id: string;
    customer_phone: string;
    customer_name?: string;
    customer_id?: string;
    status: 'active' | 'closed' | 'escalated';
    last_message_at: string;
    created_at: string;
    metadata?: any;
    unreadCount?: number; // UI helper
    /** Preview line for the chat list: the newest message in the thread. */
    last_message?: string | null;
    last_direction?: 'inbound' | 'outbound' | null;
    last_status?: 'sent' | 'delivered' | 'read' | 'failed' | null;
    /** When the customer last wrote — the start of WhatsApp's 24h reply window. */
    last_inbound_at?: string | null;
    /** Inbound messages since our last reply. */
    unread_count?: number;
}

export interface WhatsAppMessage {
    id: string;
    conversation_id: string;
    store_id: string;
    direction: 'inbound' | 'outbound';
    message_type: 'text' | 'image' | 'document' | 'interactive' | 'template';
    content: string;
    media_url?: string;
    whatsapp_message_id?: string;
    status: 'sent' | 'delivered' | 'read' | 'failed';
    is_ai_generated: boolean;
    created_at: string;
    /** Meta's error code, when delivery failed. */
    error_code?: number | null;
    /** Why it failed, in words a shopkeeper can act on. */
    error_message?: string | null;
}


// --- Superadmin Dashboard Types ---

export interface RevenueSummary {
    /** Lifetime cash collected (only payments that were actually paid). */
    totalAmount: number;
    count: number;
    byMonth: { month: string; amount: number; count: number; }[];
    growthPercentage?: number;
    /** Cash collected in the current calendar month. */
    thisMonthCollected?: number;
    /** Monthly Recurring Revenue: sum of plan prices for active, plan-based subscriptions. */
    mrr?: number;
    /** Annual Recurring Revenue (mrr × 12). */
    arr?: number;
    /** Active subscriptions counted from a known plan (contribute to MRR). */
    activeSubscriptions?: number;
    /** Active subscriptions with no recognised plan (e.g. manual extensions) — excluded from MRR. */
    activeWithoutPlan?: number;
    trialCount?: number;
    pastDueCount?: number;
    canceledCount?: number;
    currency?: string;
}

export interface StoreStats {
    total: number;
    active: number;
    trial: number;
    inactive: number;
    pastDue?: number;
    canceled?: number;
}

export interface QuickAction {
    id: string;
    title: string;
    description: string;
    icon: any; // Using any for ReactNode/Component to avoid complex imports here
    action: () => void;
    color: string;
}

// --- Dashboard Customization Types ---

export interface DashboardCardConfig {
    id: string;
    visible: boolean;
    order: number;
    label: string;
}

export interface DashboardConfig {
    cards: DashboardCardConfig[];
}

// --- QR ordering: table codes, members and their orders ---------------------
//
// Mirrors the server shapes in `services/qr-ordering.service.ts`. A MEMBER is
// a Customer row with a birthday and an opt-in on it — not a second contact
// book — which is why there is no separate member type for the CRM here.

/** A printed code: one per table, counter or patio. */
export interface QrOrderCode {
    id: string;
    label: string;
    token: string;
    /**
     * What the code opens: the menu, or the rooms. A code printed before rooms
     * existed carries no value and reads as a table.
     */
    kind?: 'table' | 'rooms';
    active: boolean;
    /** The link the QR encodes. Built by the server, so every client prints the same one. */
    url: string;
    scanCount: number;
    lastScannedAt?: string | null;
    createdAt?: string | null;
}

export interface QrOrderSettings {
    /** Table ordering: may customers order from the table? Off until switched on. */
    enabled: boolean;
    /**
     * Rooms: may guests see and book rooms from a code?
     *
     * Its own switch, in the Rooms app. A lodge with no restaurant must not
     * have to go looking inside the Menu app for the thing that makes its
     * booking code work.
     */
    roomsEnabled: boolean;
    /** Greets a MENU scan. Edited in the CRM, on Scan & rewards. */
    welcomeMessage?: string | null;
    /** Greets a ROOMS scan. Falls back to the menu's line when unset. */
    roomsWelcomeMessage?: string | null;
    showPoints: boolean;
    birthdayDiscountPercent: number;
    birthdayWindowDays: number;
    /** The welcome reward a first-time scanner is given for joining. */
    joinOfferEnabled?: boolean;
    joinOfferPercent?: number;
    joinOfferMessage?: string | null;
    joinOfferValidDays?: number;
    /**
     * Where the customer's menu comes from.
     *
     * 'menu': the deliberate list built in the Menu app. 'stock': everything
     * on the shelf that is actually in stock, which is what a bar wants —
     * there the fridge IS the menu.
     */
    menuSource?: 'menu' | 'stock';
}

/**
 * A code a member carries away from a scan and brings back to the till.
 *
 * The difference between this and an offer is the code: an offer is something
 * to read, a reward is something to spend, once.
 */
export interface MemberRewardRecord {
    id: string;
    code: string;
    kind: 'join' | 'promotion' | 'birthday' | 'manual';
    label: string;
    message?: string | null;
    discountPercent: number;
    status: 'issued' | 'redeemed' | 'expired' | 'void';
    issuedAt?: string | null;
    expiresAt?: string | null;
    redeemedAt?: string | null;
    redeemedSaleId?: string | null;
    customerId?: string | null;
    customerName?: string | null;
    customerPhone?: string | null;
}

export interface StorePromotion {
    id: string;
    title: string;
    body?: string | null;
    discountPercent?: number | null;
    active: boolean;
    startsAt?: string | null;
    endsAt?: string | null;
    notifiedAt?: string | null;
    notifiedCount: number;
    createdAt?: string | null;
}

export interface CustomerOrderItem {
    id: string;
    productId?: string | null;
    name: string;
    sku?: string | null;
    price: number;
    costPrice?: number | null;
    quantity: number;
    unitOfMeasure?: string | null;
    taxClass?: 'standard' | 'zero' | 'exempt' | null;
    trackStock?: boolean;
    note?: string | null;
}

/**
 * An order a customer sent from their phone.
 *
 *   pending   — waiting for the till
 *   accepted  — a till took it; `tabId` is the bill it went onto (null when it
 *               went straight into the cart)
 *   fulfilled — sold, against `saleId`
 *   rejected  — turned down, with a reason the customer can see
 *   cancelled — pulled back before anyone accepted it
 */
export interface CustomerOrder {
    id: string;
    tableLabel: string;
    status: 'pending' | 'accepted' | 'fulfilled' | 'rejected' | 'cancelled';
    note?: string | null;
    items: CustomerOrderItem[];
    itemCount: number;
    /** What the menu says, before anything — the figure the customer added up. */
    menuTotal: number;
    offerDiscount: number;
    /** Tax the till will ADD, which is zero when menu prices already include it. */
    taxToAdd: number;
    /** An estimate. The sale remains the authority on what is charged. */
    estimatedTotal: number;
    offerLabel?: string | null;
    offerDiscountPercent?: number | null;
    placedAt?: string | null;
    acceptedAt?: string | null;
    closedAt?: string | null;
    tabId?: string | null;
    saleId?: string | null;
    decidedReason?: string | null;
    // Staff views only — the phone already knows who it is.
    customerId?: string | null;
    customerName?: string | null;
    customerPhone?: string | null;
}

/** An offer on a member’s menu: the standing birthday reward, or a promotion. */
export interface MemberOffer {
    id: string;
    title: string;
    body?: string | null;
    discountPercent?: number | null;
    birthday?: boolean;
}

/** A customer who joined from a table code, as the venue’s member list shows them. */
export interface QrMember {
    id: string;
    name: string;
    phone?: string | null;
    birthMonth?: number | null;
    birthDay?: number | null;
    marketingOptIn?: boolean;
    memberSince?: string | null;
    points: number;
    orders: number;
}
