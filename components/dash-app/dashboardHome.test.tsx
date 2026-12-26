import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import KeyFigures from './KeyFigures';
import BusinessHealth, { otherAttention } from './BusinessHealth';
import { TrendChart } from './DashBits';
import type { DashboardOverview } from './dashboardModel';
import type { MetricsResponse, MetricValue } from '../../services/metrics';
import type { StoreSettings } from '../../types';

// The real one opens the browser's database, which is not here.
vi.mock('../../services/api', () => ({ api: {} }));

const settings = { currency: { symbol: 'K', code: 'ZMW', position: 'before' } } as unknown as StoreSettings;
const v = (key: string, value: number, over: Partial<MetricValue> = {}): MetricValue => ({ key, label: key, format: 'money', value, tone: 'neutral', ...over });
const res = (metrics: MetricValue[], over: Partial<MetricsResponse> = {}) => ({
    period: { preset: 'week' }, metrics: Object.fromEntries(metrics.map(m => [m.key, m])), attention: [], withheld: [], apps: {}, ...over,
} as unknown as MetricsResponse);
const overview = { revenue: 90, orders: 3, lowStockCount: 2, outOfStockCount: 1 } as DashboardOverview;
const text = (el: React.ReactElement) => renderToStaticMarkup(<MemoryRouter>{el}</MemoryRouter>).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const figures = (m: MetricsResponse | null) => text(<KeyFigures metrics={m} loading={false} overview={overview} storeSettings={settings} onExplainProfit={() => {}} />);
const health = (m: MetricsResponse | null) => text(<BusinessHealth metrics={m} overview={overview} storeSettings={settings} onShowDiscrepancies={() => {}} />);

describe('the four figures', () => {
    it('says a loss in words, never as a percentage of a profit', () => {
        const t = figures(res([v('revenue', 42002.32, { deltaPct: 12.5, prev: 37335 }), v('net_profit', -3147.03, { prev: 1200, deltaPct: -362.3 })]));
        expect(t).toMatch(/K42,002\.32 ↑ 13% vs the 7 days before/);
        expect(t).toContain('−K3,147.03');
        expect(t).toContain('Loss recorded · was K1,200.00');
        expect(t).not.toContain('362');
    });
    it('shows what this device knows when the server cannot be reached', () => {
        const t = figures(null);
        expect(t).toContain('K90.00');
        expect(t).toContain('back online');
    });
});

describe('business health', () => {
    const stock = [v('out_of_stock', 18), v('low_stock', 24), v('revenue', 200), v('expenses', 50)];
    it('sums up the stock warnings and gives the third place to expenses in a shop with no bills', () => {
        const t = health(res(stock));
        expect(t).toMatch(/18 out of stock/);
        expect(t).toMatch(/24 running low/);
        expect(t).toMatch(/K50\.00 25% of net sales/);
        expect(t).not.toContain('Open bills');
    });
    it('shows open bills instead where the shop has them switched on', () => {
        const t = health(res([...stock, v('open_bills', 0, { note: 'K0.00 still to settle' })]));
        expect(t).toContain('Open bills');
        expect(t).not.toContain('Business expenses');
    });
    it('uses the counts on this device when offline', () => expect(health(null)).toMatch(/1 out of stock 2 running low/));
    it('keeps every other warning, most urgent first, without saying one twice', () => {
        const a = (key: string, severity: 'danger' | 'warn' | 'info') => ({ key, severity, message: key });
        const odd = v('discrepancies', 2, { items: [{ id: 'till_short', name: 'Till short at closing', value: 40 }, { id: 'books_x', name: 'x', value: 1 }] });
        const keys = otherAttention(res([odd], { attention: [a('out_of_stock', 'danger'), a('overdue_bills', 'danger'), a('low_stock', 'warn'), a('books_warnings', 'warn'), a('stock_value', 'info')] })).map(x => x.key);
        expect(keys).toEqual(['overdue_bills', 'discrepancies', 'stock_value']);
    });
});

describe('the chart', () => {
    it('draws a losing day below the zero line, inside the frame', () => {
        const html = renderToStaticMarkup(<TrendChart name="Net profit" storeSettings={settings} points={[{ label: 'Mon', value: 100 }, { label: 'Tue', value: -100 }]} />);
        expect(html).toContain('d="M0,6 L100,94"');
        expect(html).toContain('d="M0,50 H100"');
        expect(html).toContain('Tue: −K100.00');
    });
});
