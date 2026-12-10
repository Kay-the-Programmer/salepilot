/**
 * Report-card catalogue — the web mirror of `s-back/src/auth/reportCards.ts`.
 *
 * Kept in step with the backend the same way `utils/rbac.ts` mirrors the
 * backend RBAC matrix. The SERVER is authoritative: `/reports/scorecard`
 * returns the resolved card list and only the metrics for those cards, and the
 * owner's switches come from `/settings/role-reports` already resolved. This
 * file exists so the UI can label and order what it is given without a round
 * trip, not so the client can decide anything.
 *
 * If a key arrives that is not listed here — a newer server, an older build —
 * the card is skipped rather than rendered blank. That is the point of the
 * server deciding: a card can be added or withdrawn without an app release.
 */

export type ReportCardKey =
    | 'my_sales'
    | 'my_transactions'
    | 'my_basket'
    | 'my_top_items'
    | 'my_payment_mix'
    | 'my_credit_given'
    | 'my_returns'
    | 'my_trend'
    | 'store_takings'
    | 'low_stock';

export interface ReportCardMeta {
    key: ReportCardKey;
    label: string;
    group: 'My shift' | 'The shop';
    /** Material-symbol name, as the rest of the app names icons. */
    iconName: string;
}

/** Display order on the scorecard, which is also the catalogue order. */
export const REPORT_CARD_META: ReportCardMeta[] = [
    { key: 'my_sales',        label: 'My sales',             group: 'My shift', iconName: 'payments' },
    { key: 'my_transactions', label: 'My transactions',      group: 'My shift', iconName: 'receipt_long' },
    { key: 'my_basket',       label: 'My average basket',    group: 'My shift', iconName: 'shopping_basket' },
    { key: 'my_top_items',    label: 'My top items',         group: 'My shift', iconName: 'trending_up' },
    { key: 'my_payment_mix',  label: 'My payment mix',       group: 'My shift', iconName: 'account_balance_wallet' },
    { key: 'my_credit_given', label: 'Credit I gave',        group: 'My shift', iconName: 'schedule' },
    { key: 'my_returns',      label: 'Returns I processed',  group: 'My shift', iconName: 'assignment_return' },
    { key: 'my_trend',        label: 'Against last period',  group: 'My shift', iconName: 'ssid_chart' },
    { key: 'store_takings',   label: "The shop's takings",   group: 'The shop', iconName: 'storefront' },
    { key: 'low_stock',       label: 'Running low',          group: 'The shop', iconName: 'inventory_2' },
];

export const CARD_META: Partial<Record<ReportCardKey, ReportCardMeta>> =
    REPORT_CARD_META.reduce((acc, m) => { acc[m.key] = m; return acc; }, {} as any);

/** What `GET /reports/scorecard` answers with. */
export interface Scorecard {
    startDate: string;
    endDate: string;
    /** The cards the server actually answered. Absent key = not granted. */
    cards: ReportCardKey[];
    metrics: {
        mySales?: { revenue: number };
        myTransactions?: { transactions: number; units: number };
        myBasket?: { averageBasket: number };
        myTopItems?: Array<{ name: string; units: number }>;
        myPaymentMix?: Array<{ method: string; amount: number; count: number }>;
        myCreditGiven?: { sales: number; outstanding: number };
        myReturns?: { returns: number; refunded: number };
        myTrend?: {
            revenue: number; previousRevenue: number;
            transactions: number; previousTransactions: number;
        };
        storeTakings?: { revenue: number; transactions: number };
        lowStock?: {
            count: number; outOfStock: number;
            items: Array<{ name: string; stock: number; threshold: number }>;
        };
    };
}

/** What `GET /reports/by-cashier` answers with — the owner's view. */
export interface CashierRow {
    userId: string | null;
    name: string;
    revenue: number;
    transactions: number;
    averageBasket: number;
    discountGiven: number;
    creditSales: number;
    returns: number;
    refunded: number;
}

/** One role's switches, from `GET /settings/role-reports`. */
export interface RoleCardSetting {
    key: ReportCardKey;
    label: string;
    group: string;
    description: string;
    sensitive: boolean;
    enabled: boolean;
    /** True when this is still the product default, not the owner's choice. */
    isDefault: boolean;
}

export interface RoleReportConfig {
    /** False for an admin who does not own the shop: show, do not offer. */
    canEdit: boolean;
    roles: Array<{ role: string; label: string; cards: RoleCardSetting[] }>;
}
