import type { Return, Sale } from '../../types';

/**
 * Sales History as things that happened (GET /sales/activity): a refund is an
 * entry of its own on the day it was given, and the sale it came from keeps
 * its full amount.
 */
export type HistoryShow = 'all' | 'sales' | 'refunds';

export interface HistoryEntry {
    kind: 'sale' | 'refund';
    id: string;
    timestamp: string;
    /** What the sale was worth; for a refund, what was given back, negative. */
    amount: number;
    cancelled: boolean;
    sale: Sale;
    refund?: Return;
}

/** From sales made to net sales, for the whole period. Owners only. */
export interface HistorySummary {
    salesMade: number;
    refunds: number;
    tax: number;
    cancelled: number;
    other: number;
    netSales: number;
}

export interface HistoryPage {
    items: HistoryEntry[];
    total: number;
    salesCount: number;
    refundsCount: number;
    summary?: HistorySummary;
}

const n = (v: unknown) => Number(v) || 0;
const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const some = (v: number) => Math.abs(v) >= 0.005;

/** A sale kept on this device, as an entry: its full amount, refunds put back. */
export const entryOfSale = (sale: Sale): HistoryEntry => ({
    kind: 'sale',
    id: sale.transactionId,
    timestamp: sale.timestamp,
    amount: round2(n(sale.total) + n(sale.totalRefunded) + n(sale.storeCreditUsed)),
    cancelled: (sale as { fulfillmentStatus?: string }).fulfillmentStatus === 'cancelled',
    sale,
});

export const statusBadge = (e: Pick<HistoryEntry, 'kind' | 'cancelled' | 'sale'>): { cls: string; label: string } => {
    if (e.kind === 'refund') return { cls: 'refund', label: 'Refund' };
    if (e.cancelled) return { cls: 'cancelled', label: 'Cancelled' };
    const rs = e.sale?.refundStatus;
    if (rs === 'fully_refunded' || rs === 'returned') return { cls: 'refunded', label: 'Refunded' };
    if (rs === 'partially_refunded' || rs === 'partially_returned') return { cls: 'refunded', label: 'Part. Refund' };
    if (e.sale?.paymentStatus === 'paid') return { cls: 'paid', label: 'Paid' };
    if (e.sale?.paymentStatus === 'partially_paid') return { cls: 'partial', label: 'Part. Paid' };
    return { cls: 'unpaid', label: 'Unpaid' };
};

/** The items of an entry: what was sold, or what came back. */
export const entryLines = (e: HistoryEntry): { name: string; quantity: number }[] =>
    e.refund
        ? (e.refund.returnedItems || []).map(i => ({ name: i.productName, quantity: n(i.quantity) }))
        : (e.sale?.cart || []).map(i => ({ name: i.name, quantity: n(i.quantity) }));

/**
 * What was sold, so the list is scannable at a glance. When a search is active
 * the matching line leads, otherwise the first one does; the rest collapse
 * into "+N more". Falls back to the id when there are no items.
 */
export const entryTitle = (e: HistoryEntry, term = ''): string => {
    const lines = entryLines(e);
    if (lines.length === 0) return e.id;
    const t = term.toLowerCase().trim();
    const idx = t ? lines.findIndex(i => (i.name || '').toLowerCase().includes(t)) : -1;
    const lead = lines[idx >= 0 ? idx : 0];
    const label = `${lead.quantity > 1 ? `${lead.quantity}× ` : ''}${lead.name || 'Item'}`;
    return lines.length > 1 ? `${label} +${lines.length - 1} more` : label;
};

/**
 * The lines under the exported list. With the server's summary they end at
 * Net sales, the dashboard's figure. Without it (a cashier, or a search, which
 * covers only part of the shop) they add up the rows printed, and say no more.
 */
export const totalLines = (entries: HistoryEntry[], summary?: HistorySummary): { label: string; amount: number }[] => {
    if (summary) {
        return [
            { label: 'Sales made', amount: summary.salesMade },
            { label: 'Refunds', amount: -summary.refunds },
            { label: 'Tax', amount: -summary.tax },
            ...(some(summary.cancelled) ? [{ label: 'Sales cancelled on another day', amount: summary.cancelled }] : []),
            ...(some(summary.other) ? [{ label: 'Other income and adjustments', amount: summary.other }] : []),
            { label: 'Net sales', amount: summary.netSales },
        ];
    }
    const counted = entries.filter(e => !e.cancelled);
    const of = (kind: HistoryEntry['kind']) => round2(counted.filter(e => e.kind === kind).reduce((t, e) => t + n(e.amount), 0));
    const sales = of('sale'), refunds = of('refund');
    return [
        { label: 'Sales made', amount: sales },
        ...(some(refunds) ? [{ label: 'Refunds', amount: refunds }] : []),
        { label: 'Total, tax included', amount: round2(sales + refunds) },
    ];
};
