import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../services/api', () => ({ api: { get: vi.fn() } }));

import { api } from '../../../services/api';
import { StoreSettings } from '../../../types';
import { downloadSalesReport, netSalesSteps, ProductSalesRow, profitText } from './salesReportPdf';

const row = (r: Partial<ProductSalesRow>) => ({ revenue: 100, profit: 100, ...r }) as ProductSalesRow;
const k = (v: number) => `K${v}`;

describe('the sales report', () => {
    it('never prints a whole sale as profit when the cost is not known', () => {
        expect(profitText(row({ costBasis: 'unknown' }), k)).toBe('—');
        expect(profitText(row({ costBasis: 'none' }), k)).toBe('income only');
        expect(profitText(row({ costBasis: 'estimate', estimatedProfit: 40 }), k)).toBe('K40 est.');
        expect(profitText(row({ costBasis: 'actual', profit: -5 }), k)).toBe('−K5');
    });

    it('steps from the products total down to net sales', () => {
        const steps = netSalesSteps({ products: 1, quantity: 1, revenue: 230, profit: 0, returnsValue: 50, delivery: 20, other: 0, netRevenue: 200 });
        expect(230 + steps.reduce((n, x) => n + x.amount, 0)).toBe(200);
    });

    it('says so when nothing was sold, for exactly the period shown', async () => {
        vi.mocked(api.get).mockResolvedValue({ items: [], totals: null });
        const period = { startDate: '2026-12-01T22:00:00.000Z', endDate: '2026-12-02T22:00:00.000Z', startDay: '2026-12-02', endDay: '2026-12-02' };
        expect(await downloadSalesReport(period, {} as StoreSettings)).toBe(false);
        const url = new URL(vi.mocked(api.get).mock.calls[0][0] as string, 'http://x');
        expect(url.searchParams.get('startDate')).toBe(period.startDate);
        expect(url.searchParams.get('endDate')).toBe(period.endDate);
    });
});
