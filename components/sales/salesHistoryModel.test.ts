import { describe, expect, it } from 'vitest';
import type { Sale } from '../../types';
import { entryOfSale, entryTitle, HistoryEntry, statusBadge, totalLines } from './salesHistoryModel';

const sale = (over: object = {}) => ({
    transactionId: 'S1', timestamp: '2026-12-01T10:00:00Z', total: 208.8, totalRefunded: 104.4, refundStatus: 'partially_returned',
    paymentStatus: 'paid', cart: [{ productId: 'p', name: 'Widget', price: 100, quantity: 3 }], ...over,
} as unknown as Sale);
const refund: HistoryEntry = {
    kind: 'refund', id: 'R1', timestamp: '2026-12-02T10:00:00Z', amount: -104.4, cancelled: false, sale: sale(),
    refund: { returnedItems: [{ productName: 'Widget', quantity: 1 }, { productName: 'Bolt', quantity: 2 }] } as never,
};

describe('sales history entries', () => {
    it('keeps a refunded sale at its full amount', () => {
        expect(entryOfSale(sale()).amount).toBe(313.2);
        expect(entryOfSale(sale({ storeCreditUsed: 10 })).amount).toBe(323.2);
    });
    it('names a refund by what came back, the searched item first', () => {
        expect(entryTitle(refund)).toBe('Widget +1 more');
        expect(entryTitle(refund, 'bolt')).toBe('2× Bolt +1 more');
        expect(statusBadge(refund).label).toBe('Refund');
    });
    it('marks a cancelled sale before anything else', () => {
        expect(statusBadge(entryOfSale(sale({ fulfillmentStatus: 'cancelled' }))).label).toBe('Cancelled');
    });
    it('adds up the printed rows without cancelled sales', () => {
        const rows = [entryOfSale(sale()), refund, entryOfSale(sale({ fulfillmentStatus: 'cancelled' }))];
        expect(totalLines(rows).map(l => l.amount)).toEqual([313.2, -104.4, 208.8]);
    });
    it('ends at net sales with the summary, and every line adds up to it', () => {
        const lines = totalLines([], { salesMade: 313.2, refunds: 104.4, tax: 28.8, cancelled: -50, other: 0, netSales: 130 });
        expect(lines.map(l => l.label)).toEqual(['Sales made', 'Refunds', 'Tax', 'Sales cancelled on another day', 'Net sales']);
        expect(lines.slice(0, -1).reduce((t, l) => t + l.amount, 0)).toBeCloseTo(lines.at(-1)!.amount);
    });
});
