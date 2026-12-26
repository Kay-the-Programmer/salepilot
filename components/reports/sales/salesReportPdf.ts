import { api } from '../../../services/api';
import { StoreSettings } from '../../../types';

/**
 * The sales report as a PDF. ONE document, whether it is asked for from the
 * dashboard's button or from the products table, so the two always agree.
 */
export interface ProductSalesRow {
    productId: string;
    name: string;
    sku: string | null;
    categoryName: string;
    grossQuantity: number;
    returnedQuantity: number;
    quantity: number;
    revenue: number;
    cost: number;
    profit: number;
    transactionCount: number;
    /**
     * How sure the cost is, by item kind (server: reports.controller costBasisOf):
     * actual (stock), estimate / partial (a dish with a plate cost), unknown
     * (a dish with none — its margin is NOT 100%), none (a room: income only).
     */
    costBasis?: 'actual' | 'estimate' | 'partial' | 'unknown' | 'none';
    estimatedProfit?: number | null;
}

export interface ProductSalesTotals {
    products: number;
    quantity: number;
    revenue: number;
    profit: number;
    returnedQuantity?: number;
    returnsValue?: number;
    delivery?: number;
    cancelled?: number;
    other?: number;
    netRevenue?: number;
}

/** From the products' total down to Net sales, the dashboard's figure. */
export const netSalesSteps = (totals: ProductSalesTotals | null) => (totals?.netRevenue != null ? [
    { label: 'Less returns', amount: -(totals.returnsValue ?? 0) },
    { label: 'Delivery', amount: totals.delivery ?? 0 },
    { label: 'Sales cancelled on another day', amount: totals.cancelled ?? 0 },
    // Each line is rounded to the cent, so a few can be left over.
    { label: Math.abs(totals.other ?? 0) < 1 ? 'Rounding' : 'Other income and adjustments', amount: totals.other ?? 0 },
].filter(x => Math.abs(x.amount) >= 0.005) : []);

export const signed = (v: number, format: (x: number) => string) => (v < 0 ? `−${format(-v)}` : format(v));

/** A row's profit in print, as honest as the cell on screen: a dish with no plate cost did not earn 100%. */
export const profitText = (r: ProductSalesRow, format: (x: number) => string): string => {
    if (r.costBasis === 'unknown') return '—';
    if (r.costBasis === 'none') return 'income only';
    if ((r.costBasis === 'estimate' || r.costBasis === 'partial') && r.estimatedProfit != null) return `${signed(r.estimatedProfit, format)} est.`;
    return signed(r.profit, format);
};

interface SalesReport {
    rows: ProductSalesRow[];
    totals: ProductSalesTotals | null;
    storeSettings: StoreSettings;
    /** Inclusive calendar days, YYYY-MM-DD. */
    fromDay: string;
    toDay: string;
    preparedBy?: string;
    /** How the rows are ordered, in words. */
    sortedBy: string;
    /** The search the rows were narrowed with, if any. */
    query?: string;
}

/**
 * What a store hands to an owner or files for the day. A single-day range says
 * so in the header rather than repeating the date twice.
 */
export const saveSalesReportPdf = async ({ rows, totals, storeSettings, fromDay, toDay, preparedBy, sortedBy, query }: SalesReport): Promise<void> => {
    const {
        createPdf, drawPdfHeader, drawPdfTable, drawPdfFooterAsync, savePdf,
        pdfMoney, pdfNumber, pdfFileName, loadStoreLogo, PDF_NAVY,
    } = await import('../../../utils/pdfDocument');
    const doc = createPdf();
    const longDate = (d: string) =>
        new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

    // The header states exactly what the reader is holding: which day(s),
    // how the rows are ordered, and — when a search is active — that this is
    // a filtered subset, so a partial total is never mistaken for the day's.
    const meta = [
        fromDay === toDay ? longDate(fromDay) : `${longDate(fromDay)} — ${longDate(toDay)}`,
        `${pdfNumber(totals?.quantity ?? 0)} units · ${pdfNumber(totals?.products ?? 0)} products`,
        `Sorted by ${sortedBy}`,
    ];
    if (query) meta.push(`Filtered by "${query}"`);
    if (preparedBy) meta.push(`Prepared by ${preparedBy}`);

    const startY = drawPdfHeader(doc, {
        title: 'Sales Report',
        settings: storeSettings,
        logo: await loadStoreLogo(storeSettings),
        meta,
    });

    drawPdfTable(doc, {
        startY,
        head: [['Product', 'SKU', 'Units Sold', 'Returned', 'Sales', 'Revenue', 'Profit']],
        body: rows.map(r => [
            r.name,
            r.sku || '—',
            pdfNumber(r.quantity),
            r.returnedQuantity ? pdfNumber(r.returnedQuantity) : '',
            pdfNumber(r.transactionCount),
            pdfMoney(r.revenue, storeSettings),
            profitText(r, v => pdfMoney(v, storeSettings)),
        ]),
        foot: totals ? [[
            'Total',
            '',
            pdfNumber(totals.quantity),
            totals.returnedQuantity ? pdfNumber(totals.returnedQuantity) : '',
            '',
            pdfMoney(totals.revenue, storeSettings),
            pdfMoney(totals.profit, storeSettings),
        ], ...(totals.netRevenue != null ? [...netSalesSteps(totals), { label: 'Net sales', amount: totals.netRevenue! }].map(x => [
            { content: x.label, colSpan: 5 }, signed(x.amount, v => pdfMoney(v, storeSettings)), '',
        ]) : [])] : undefined,
        showFoot: 'lastPage',
        // Fixed widths for the figures so they line up down the page; the
        // product name takes the remainder and wraps rather than pushing the
        // money columns off their edges.
        columnStyles: {
            0: { cellWidth: 'auto' },
            1: { cellWidth: 70 },
            2: { cellWidth: 56, halign: 'right' },
            3: { cellWidth: 52, halign: 'right' },
            4: { cellWidth: 40, halign: 'right' },
            5: { cellWidth: 78, halign: 'right' },
            6: { cellWidth: 78, halign: 'right' },
        },
        // A totals row must read as one: bold, navy, ruled off from the body.
        footStyles: {
            fontStyle: 'bold',
            fillColor: false,
            textColor: PDF_NAVY,
            lineWidth: { top: 1 },
            lineColor: PDF_NAVY,
        },
    });

    // Footer stamps "<store> · Generated <date time>" and "Page n of m" on
    // every page — called last so the page count is final.
    await drawPdfFooterAsync(doc, storeSettings);
    savePdf(doc, pdfFileName(
        'Sales Report',
        storeSettings,
        fromDay === toDay ? fromDay : `${fromDay}_to_${toDay}`,
    ));
};

/** A reporting period: exact bounds for the server, plain days for people. */
export interface ReportPeriod { startDate: string; endDate: string; startDay: string; endDay: string }

/** Fetch the period's sales and save them. False when nothing was sold in it. */
export const downloadSalesReport = async (period: ReportPeriod, storeSettings: StoreSettings, preparedBy?: string): Promise<boolean> => {
    const qs = new URLSearchParams({ startDate: period.startDate, endDate: period.endDate, sortBy: 'quantity', sortOrder: 'desc' });
    const res = await api.get<{ items: ProductSalesRow[]; totals: ProductSalesTotals | null }>(`/reports/product-sales?${qs.toString()}`);
    if (!res?.items?.length) return false;
    await saveSalesReportPdf({
        rows: res.items, totals: res.totals, storeSettings, preparedBy,
        fromDay: period.startDay, toDay: period.endDay, sortedBy: 'units sold (high to low)',
    });
    return true;
};
