import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../../services/api';
import { formatCurrency } from '../../../utils/currency';
import { downloadCsv } from '../../../utils/csv';
import { StoreSettings } from '../../../types';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useNavigate } from 'react-router-dom';
import { getCurrentUser } from '../../../services/authService';
import { can } from '../../../utils/rbac';
import FixPastSalesSheet from '../../products/FixPastSales';
import {
    ChevronLeftIcon,
    ChevronRightIcon,
} from '../../icons';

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

/** The profit cell, honest about what kind of figure it is. */
const ProfitCell: React.FC<{ r: ProductSalesRow; storeSettings: StoreSettings }> = ({ r, storeSettings }) => {
    if (r.costBasis === 'unknown') {
        return <span className="text-brand-text-muted" title="Made to order with no plate cost, so its margin is unknown. Add a plate cost to see an estimate.">—</span>;
    }
    if (r.costBasis === 'none') {
        return <span className="text-brand-text-muted" title="A room night has no cost of sale: this is income only.">income only</span>;
    }
    if ((r.costBasis === 'estimate' || r.costBasis === 'partial') && r.estimatedProfit != null) {
        return (
            <span className={r.estimatedProfit < 0 ? 'text-red-600 dark:text-red-400' : 'text-brand-text'}
                title={r.costBasis === 'partial' ? 'Estimated from plate cost; some sales had no plate cost.' : 'Estimated from the plate cost.'}>
                ≈ {formatCurrency(r.estimatedProfit, storeSettings)}
                <span className="ml-1 text-2xs font-semibold text-brand-text-muted">est.</span>
            </span>
        );
    }
    return (
        <span className={r.profit < 0 ? 'text-red-600 dark:text-red-400' : 'text-brand-text'}>
            {formatCurrency(r.profit, storeSettings)}
        </span>
    );
};

interface ProductSalesReportProps {
    storeSettings: StoreSettings;
    /**
     * Page-level range as sent to the API — either YYYY-MM-DD (inclusive
     * calendar days) or full ISO instants (exclusive end), which callers with a
     * precise window use so the server can't re-interpret the boundary in its
     * own timezone.
     */
    startDate: string;
    endDate: string;
    /**
     * The same range as inclusive calendar days, for headings, exports and file
     * names. Defaults to startDate/endDate, which is correct when those are
     * already plain days.
     */
    startDay?: string;
    endDay?: string;
    /** Printed on the export as who ran it. */
    preparedBy?: string;
}

type SortKey = 'quantity' | 'revenue' | 'profit' | 'name' | 'transactions';

const COLUMNS: { key: SortKey | null; label: string; align: 'left' | 'right' }[] = [
    { key: 'name', label: 'Product', align: 'left' },
    { key: 'quantity', label: 'Units Sold', align: 'right' },
    { key: null, label: 'Returned', align: 'right' },
    { key: 'transactions', label: 'Sales', align: 'right' },
    { key: 'revenue', label: 'Revenue', align: 'right' },
    { key: 'profit', label: 'Profit', align: 'right' },
];

/** Human names for the sort, used on the export header. */
const SORT_LABEL: Record<SortKey, string> = {
    name: 'product name',
    quantity: 'units sold',
    transactions: 'number of sales',
    revenue: 'revenue',
    profit: 'profit',
};

/** Sorting on a phone, where there are no column headings to tap. */
const PHONE_SORTS: { key: SortKey; order: 'asc' | 'desc'; label: string }[] = [
    { key: 'quantity', order: 'desc', label: 'Most units' },
    { key: 'quantity', order: 'asc', label: 'Fewest units' },
    { key: 'revenue', order: 'desc', label: 'Highest revenue' },
    { key: 'profit', order: 'desc', label: 'Highest profit' },
    { key: 'profit', order: 'asc', label: 'Lowest profit' },
    { key: 'transactions', order: 'desc', label: 'Most sales' },
    { key: 'name', order: 'asc', label: 'Name A to Z' },
];

const PAGE_SIZES = [10, 25, 50];

export const ProductSalesReport: React.FC<ProductSalesReportProps> = ({ storeSettings, startDate, endDate, startDay, endDay, preparedBy }) => {
    // Everything the reader sees is dated in plain days, never in raw instants.
    const fromDay = startDay || startDate;
    const toDay = endDay || endDate;
    const [rows, setRows] = useState<ProductSalesRow[] | null>(null);
    const [totals, setTotals] = useState<{ products: number; quantity: number; revenue: number; profit: number; returnedQuantity?: number;
        returnsValue?: number; delivery?: number; cancelled?: number; other?: number; netRevenue?: number } | null>(null);
    // From the products' total to Net sales, the dashboard's figure. Absent
    // when the report is searched: part of the list has no shop-wide net.
    const hasNet = totals?.netRevenue != null;
    const steps = hasNet ? [
        { label: 'Less returns', amount: -(totals.returnsValue ?? 0) },
        { label: 'Delivery', amount: totals.delivery ?? 0 },
        { label: 'Sales cancelled on another day', amount: totals.cancelled ?? 0 },
        // Each line is rounded to the cent, so a few can be left over.
        { label: Math.abs(totals.other ?? 0) < 1 ? 'Rounding' : 'Other income and adjustments', amount: totals.other ?? 0 },
    ].filter(x => Math.abs(x.amount) >= 0.005) : [];
    const signed = (v: number, format: (x: number) => string) => (v < 0 ? `−${format(-v)}` : format(v));
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const [sortBy, setSortBy] = useState<SortKey>('quantity');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
    const [page, setPage] = useState(1);
    // Below a laptop's width the five columns do not fit, and the figures were
    // the part pushed off the edge. Each product becomes a row of its own there.
    const compact = useMediaQuery('(max-width: 1023px)');
    const [pageSize, setPageSize] = useState(compact ? 10 : 25);
    const navigate = useNavigate();
    const [fixing, setFixing] = useState<string | null>(null);
    const canFixCosts = can(getCurrentUser()?.role, 'inventory:manage');
    /** A loss on stock is usually a cost typed wrong: the way to put it right, beside it. */
    const fixButton = (r: ProductSalesRow) => canFixCosts && r.profit < 0 && (!r.costBasis || r.costBasis === 'actual') && (
        <button type="button" onClick={() => setFixing(r.productId)} aria-label={`Fix the cost of ${r.name}`}
            className="ml-2 px-2.5 py-1.5 rounded-lg border border-brand-border text-xs font-bold text-primary hover:bg-surface-variant">
            Fix cost
        </button>
    );

    // Sorting and filtering are server-side so they cover the whole catalogue,
    // not just the rows currently paged into view.
    const [query, setQuery] = useState('');
    useEffect(() => {
        const t = setTimeout(() => setQuery(search.trim()), 300);
        return () => clearTimeout(t);
    }, [search]);

    const fetchRows = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            const qs = new URLSearchParams({ startDate, endDate, sortBy, sortOrder });
            if (query) qs.set('search', query);
            const res = await api.get<{ items: ProductSalesRow[]; totals: typeof totals }>(`/reports/product-sales?${qs.toString()}`);
            setRows(res?.items || []);
            setTotals(res?.totals || null);
        } catch (err: any) {
            setError(err?.message || 'Failed to load product sales.');
            setRows([]);
        } finally {
            setIsLoading(false);
        }
    }, [startDate, endDate, sortBy, sortOrder, query]);

    useEffect(() => { fetchRows(); }, [fetchRows]);
    useEffect(() => { setPage(1); }, [query, sortBy, sortOrder, startDate, endDate, pageSize]);

    const pageCount = rows ? Math.max(1, Math.ceil(rows.length / pageSize)) : 1;
    const visible = useMemo(
        () => (rows || []).slice((page - 1) * pageSize, page * pageSize),
        [rows, page, pageSize]
    );

    const toggleSort = (key: SortKey) => {
        if (key === sortBy) {
            setSortOrder(o => (o === 'desc' ? 'asc' : 'desc'));
        } else {
            setSortBy(key);
            setSortOrder(key === 'name' ? 'asc' : 'desc');
        }
    };

    const exportCsv = () => {
        if (!rows || rows.length === 0) return;
        const headers = ['Product', 'SKU', 'Category', 'Units Sold', 'Units Returned', 'Sales', 'Revenue', 'Cost', 'Profit'];
        const body = rows.map(r => [
            r.name, r.sku || '', r.categoryName, r.quantity, r.returnedQuantity,
            r.transactionCount, r.revenue.toFixed(2), r.cost.toFixed(2), r.profit.toFixed(2),
        ]);
        downloadCsv(`product_sales_${fromDay}_to_${toDay}.csv`, [headers, ...body]);
    };

    /**
     * Same table as a printable PDF — what a store hands to an owner or files
     * for the day. A single-day range says so in the header rather than
     * repeating the date twice.
     */
    const exportPdf = async () => {
        if (!rows || rows.length === 0) return;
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
            `Sorted by ${SORT_LABEL[sortBy]} (${sortOrder === 'desc' ? 'high to low' : 'low to high'})`,
        ];
        if (query) meta.push(`Filtered by "${query}"`);
        if (preparedBy) meta.push(`Prepared by ${preparedBy}`);

        const startY = drawPdfHeader(doc, {
            title: 'Product Sales',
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
                pdfMoney(r.profit, storeSettings),
            ]),
            foot: totals ? [[
                'Total',
                '',
                pdfNumber(totals.quantity),
                totals.returnedQuantity ? pdfNumber(totals.returnedQuantity) : '',
                '',
                pdfMoney(totals.revenue, storeSettings),
                pdfMoney(totals.profit, storeSettings),
            ], ...(hasNet ? [...steps, { label: 'Net sales', amount: totals.netRevenue! }].map(x => [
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
            'Product Sales',
            storeSettings,
            fromDay === toDay ? fromDay : `${fromDay}_to_${toDay}`,
        ));
    };

    return (
        <div className="bg-surface rounded-2xl p-4 sm:p-6 border border-brand-border">
            {fixing && (
                <FixPastSalesSheet
                    productId={fixing}
                    storeSettings={storeSettings}
                    onClose={() => setFixing(null)}
                    onFixed={fetchRows}
                    onOpenProduct={(id) => navigate(`/inv/items?product=${encodeURIComponent(id)}`)}
                />
            )}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-4 lg:mb-6 gap-4">
                <div>
                    <h3 className="text-lg font-bold text-brand-text tracking-tight">Units Sold by Product</h3>
                    <p className="text-sm text-brand-text-muted mt-0.5">
                        {totals
                            ? `${totals.quantity.toLocaleString()} units across ${totals.products} product${totals.products === 1 ? '' : 's'} · ${formatCurrency(hasNet ? totals.netRevenue! : totals.revenue, storeSettings)}${hasNet ? ' net sales' : ''}`
                            : 'Units sold in this period; returns are counted on the day they happen'}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <input
                        type="search"
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        placeholder="Search product or SKU"
                        aria-label="Search products"
                        className="w-full lg:w-auto min-h-[44px] lg:min-h-0 text-base lg:text-sm bg-surface text-brand-text border border-brand-border rounded-lg px-3 py-2 outline-none focus:ring-1 focus:ring-sp-orange focus:border-sp-orange transition-all"
                    />
                    {compact && (
                        <select
                            className="flex-1 min-w-0 min-h-[44px] text-sm bg-surface text-brand-text border border-brand-border rounded-lg px-3 py-2 font-medium outline-none focus:ring-1 focus:ring-sp-orange focus:border-sp-orange"
                            value={`${sortBy}:${sortOrder}`}
                            onChange={e => {
                                const [key, order] = e.target.value.split(':');
                                setSortBy(key as SortKey);
                                setSortOrder(order as 'asc' | 'desc');
                            }}
                            aria-label="Sort products"
                        >
                            {/* A heading tapped on a wide screen can leave an order this list does not offer. */}
                            {!PHONE_SORTS.some(s => s.key === sortBy && s.order === sortOrder) && (
                                <option value={`${sortBy}:${sortOrder}`}>By {SORT_LABEL[sortBy]}</option>
                            )}
                            {PHONE_SORTS.map(s => <option key={s.label} value={`${s.key}:${s.order}`}>{s.label}</option>)}
                        </select>
                    )}
                    {!compact && <select
                        className="text-sm bg-surface text-brand-text border border-brand-border rounded-lg px-3 py-2 font-medium outline-none focus:ring-1 focus:ring-sp-orange focus:border-sp-orange transition-all cursor-pointer"
                        value={pageSize}
                        onChange={e => setPageSize(parseInt(e.target.value))}
                        aria-label="Rows per page"
                    >
                        {PAGE_SIZES.map(n => <option key={n} value={n}>{n} rows</option>)}
                    </select>}
                    <button
                        type="button"
                        onClick={exportPdf}
                        disabled={!rows || rows.length === 0}
                        className="min-h-[44px] lg:min-h-0 text-sm font-semibold px-4 lg:px-3 py-2 rounded-lg border border-brand-border text-brand-text hover:bg-surface-variant transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        PDF
                    </button>
                    <button
                        type="button"
                        onClick={exportCsv}
                        disabled={!rows || rows.length === 0}
                        className="min-h-[44px] lg:min-h-0 text-sm font-semibold px-4 lg:px-3 py-2 rounded-lg border border-brand-border text-brand-text hover:bg-surface-variant transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        CSV
                    </button>
                </div>
            </div>

            {isLoading ? (
                <div className="space-y-2">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <div key={i} className="h-10 rounded-lg bg-surface-variant/60 animate-pulse" />
                    ))}
                </div>
            ) : error ? (
                <div className="text-center py-10">
                    <p className="text-sm text-brand-text-muted mb-3">{error}</p>
                    <button type="button" onClick={fetchRows} className="text-sm font-semibold px-3 py-2 rounded-lg border border-brand-border text-brand-text hover:bg-surface-variant transition-colors">
                        Try again
                    </button>
                </div>
            ) : !rows || rows.length === 0 ? (
                <p className="text-sm text-brand-text-muted text-center py-10">
                    {query ? `No products match “${query}” in this period.` : 'No products were sold in this period.'}
                </p>
            ) : (
                <>
                    {compact ? (
                        <>
                            <ul className="divide-y divide-brand-border/60">
                                {visible.map(r => (
                                    <li key={r.productId} className="py-3">
                                        <div className="flex items-baseline justify-between gap-3">
                                            <span className="min-w-0 font-semibold text-sm text-brand-text line-clamp-2">{r.name}</span>
                                            <span className="shrink-0 font-bold text-sm text-brand-text tnum">{formatCurrency(r.revenue, storeSettings)}</span>
                                        </div>
                                        <div className="mt-1 flex items-baseline justify-between gap-3 text-xs text-brand-text-muted tnum">
                                            <span className="min-w-0">
                                                <strong className="font-bold text-brand-text">{r.quantity.toLocaleString()} sold</strong>
                                                {` in ${r.transactionCount.toLocaleString()} sale${r.transactionCount === 1 ? '' : 's'}`}
                                                {r.returnedQuantity > 0 && ` · ${r.returnedQuantity} returned`}
                                            </span>
                                            <span className="shrink-0">Profit <ProfitCell r={r} storeSettings={storeSettings} />{fixButton(r)}</span>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                            {totals && (
                                <div className="pt-3 border-t-2 border-brand-border text-brand-text tnum">
                                    <div className="flex items-baseline justify-between gap-3 text-sm font-bold">
                                        <span>Total</span>
                                        <span>{formatCurrency(totals.revenue, storeSettings)}</span>
                                    </div>
                                    <div className="mt-1 flex items-baseline justify-between gap-3 text-xs font-semibold">
                                        <span>{totals.quantity.toLocaleString()} sold</span>
                                        <span>Profit {formatCurrency(totals.profit, storeSettings)}</span>
                                    </div>
                                    {hasNet && steps.map(x => (
                                        <div key={x.label} className="mt-1 flex items-baseline justify-between gap-3 text-xs font-semibold text-brand-text-muted">
                                            <span>{x.label}</span>
                                            <span>{signed(x.amount, v => formatCurrency(v, storeSettings))}</span>
                                        </div>
                                    ))}
                                    {hasNet && (
                                        <div className="mt-2 flex items-baseline justify-between gap-3 text-sm font-bold">
                                            <span>Net sales</span>
                                            <span>{formatCurrency(totals.netRevenue!, storeSettings)}</span>
                                        </div>
                                    )}
                                </div>
                            )}
                        </>
                    ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-brand-border">
                                    {COLUMNS.map(col => (
                                        <th
                                            key={col.label}
                                            scope="col"
                                            className={`py-2 px-3 text-xs font-bold uppercase tracking-wider text-brand-text-muted ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                                            aria-sort={!col.key ? undefined : sortBy === col.key ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                                        >
                                            {!col.key ? <span className="normal-case">{col.label}</span> : <button
                                                type="button"
                                                onClick={() => toggleSort(col.key!)}
                                                className="inline-flex items-center gap-1 hover:text-brand-text transition-colors"
                                            >
                                                {col.label}
                                                {sortBy === col.key && <span aria-hidden="true">{sortOrder === 'asc' ? '▲' : '▼'}</span>}
                                            </button>}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {visible.map(r => (
                                    <tr key={r.productId} className="border-b border-brand-border/60 last:border-0">
                                        <td className="py-2.5 px-3">
                                            <div className="font-semibold text-brand-text truncate max-w-[280px]">{r.name}</div>
                                            <div className="text-xs text-brand-text-muted truncate max-w-[280px]">
                                                {r.sku || '—'} · {r.categoryName}
                                            </div>
                                        </td>
                                        <td className="py-2.5 px-3 text-right font-bold text-brand-text tnum">{r.quantity.toLocaleString()}</td>
                                        <td className="py-2.5 px-3 text-right text-brand-text-muted tnum">{r.returnedQuantity > 0 ? r.returnedQuantity.toLocaleString() : '—'}</td>
                                        <td className="py-2.5 px-3 text-right text-brand-text-muted tnum">{r.transactionCount.toLocaleString()}</td>
                                        <td className="py-2.5 px-3 text-right text-brand-text tnum">{formatCurrency(r.revenue, storeSettings)}</td>
                                        <td className="py-2.5 px-3 text-right tnum">
                                            <ProfitCell r={r} storeSettings={storeSettings} />{fixButton(r)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            {totals && (
                                <tfoot>
                                    <tr className="border-t-2 border-brand-border">
                                        <td className="py-2.5 px-3 font-bold text-brand-text">Total</td>
                                        <td className="py-2.5 px-3 text-right font-bold text-brand-text tnum">{totals.quantity.toLocaleString()}</td>
                                        <td className="py-2.5 px-3 text-right font-bold text-brand-text tnum">{totals.returnedQuantity ? totals.returnedQuantity.toLocaleString() : '—'}</td>
                                        <td className="py-2.5 px-3" />
                                        <td className="py-2.5 px-3 text-right font-bold text-brand-text tnum">{formatCurrency(totals.revenue, storeSettings)}</td>
                                        <td className="py-2.5 px-3 text-right font-bold text-brand-text tnum">{formatCurrency(totals.profit, storeSettings)}</td>
                                    </tr>
                                    {hasNet && steps.map(x => (
                                        <tr key={x.label}>
                                            <td className="py-1.5 px-3 text-brand-text-muted" colSpan={4}>{x.label}</td>
                                            <td className="py-1.5 px-3 text-right text-brand-text-muted tnum">{signed(x.amount, v => formatCurrency(v, storeSettings))}</td>
                                            <td />
                                        </tr>
                                    ))}
                                    {hasNet && (
                                        <tr>
                                            <td className="py-2.5 px-3 font-bold text-brand-text" colSpan={4}>Net sales</td>
                                            <td className="py-2.5 px-3 text-right font-bold text-brand-text tnum">{formatCurrency(totals.netRevenue!, storeSettings)}</td>
                                            <td />
                                        </tr>
                                    )}
                                </tfoot>
                            )}
                        </table>
                    </div>
                    )}

                    {pageCount > 1 && (
                        <div className="flex items-center justify-center gap-3 mt-6">
                            <button
                                className="w-11 h-11 lg:w-9 lg:h-9 flex items-center justify-center rounded-lg bg-surface-variant text-brand-text-muted hover:bg-surface-variant/70 hover:text-brand-text transition-colors active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
                                onClick={() => setPage(p => Math.max(1, p - 1))}
                                disabled={page === 1}
                                aria-label="Previous page"
                            >
                                <ChevronLeftIcon className="w-5 h-5" />
                            </button>
                            <span className="text-sm font-medium text-brand-text-muted tnum">{page} / {pageCount}</span>
                            <button
                                className="w-11 h-11 lg:w-9 lg:h-9 flex items-center justify-center rounded-lg bg-surface-variant text-brand-text-muted hover:bg-surface-variant/70 hover:text-brand-text transition-colors active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
                                onClick={() => setPage(p => Math.min(pageCount, p + 1))}
                                disabled={page >= pageCount}
                                aria-label="Next page"
                            >
                                <ChevronRightIcon className="w-5 h-5" />
                            </button>
                        </div>
                    )}
                </>
            )}
        </div>
    );
};

export default ProductSalesReport;
