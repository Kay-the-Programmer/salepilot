import ManagerOverrideModal from '@/components/sales/ManagerOverrideModal';
import { overrideRequestFrom } from '@/services/overrides';
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { Sale, Customer, StoreSettings, Return, User } from '../../types';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../services/api';
import { dbService } from '../../services/dbService';
import { formatCurrency } from '../../utils/currency';
import SaleDetailContent from './SaleDetailContent';
import ReceiptModal from './ReceiptModal';
import PosIcon from './PosIcon';
import { invalidateDashboardCache } from '../reports/reportsData';
import PeriodPicker from '../dash-app/PeriodPicker';
import { DashPeriod, DashRange, PERIOD_LABEL, presetRange, rangeDates, rangeDaysOf, rangeLabel, windowFor } from '../dash-app/dashboardModel';
import { SubNav } from '../standalone/SubNav';
import { entryLines, entryOfSale, entryTitle, HistoryEntry, HistoryPage, HistoryShow, HistorySummary, statusBadge, totalLines } from './salesHistoryModel';
import { useToast } from '../../contexts/ToastContext';
import { computeRefund } from '../../utils/refund';

interface SalesHistoryViewProps {
    storeSettings: StoreSettings;
    customers: Customer[];
    /** Resolves to the saved return (with the server refund amount), or null when refused. */
    onProcessReturn: (returnInfo: Return) => Promise<Return | null | undefined> | void;
    /** First-run CTA: jump back to the register to make the first sale. */
    onStartSelling?: () => void;
    /** Correcting a sale's date rewrites history, so it is admin-only. */
    userRole?: User['role'];
    /** Refetch app-wide data after a sale moves between days. */
    onSaleChanged?: () => void;
}

const REASONS = ['Defective / Damaged', 'Wrong Item', 'Changed Mind', 'Other'];
const REFUND_METHODS = [
    { value: 'original_method', label: 'Original Method' },
    { value: 'cash', label: 'Cash' },
    { value: 'store_credit', label: 'Store Credit' },
];

type ReturnLine = { quantity: number; reason: string; addToStock: boolean; name: string; price: number };

const SHOW: { id: HistoryShow; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'sales', label: 'Sales' },
    { id: 'refunds', label: 'Refunds' },
];

/** The period a dashboard card was counting, from the link it opened. */
const rangeFromLink = (q: URLSearchParams): DashRange => {
    const day = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00`) : null);
    const from = day(q.get('from')), to = day(q.get('to'));
    if (from && to && to >= from) {
        to.setDate(to.getDate() + 1);
        return { kind: 'custom', start: from.getTime(), end: to.getTime() };
    }
    const preset = q.get('period') as DashPeriod;
    return presetRange(preset in PERIOD_LABEL ? preset : 'all');
};

const signed = (v: number, format: (n: number) => string) => (v < 0 ? `−${format(-v)}` : format(v));

export const SalesHistoryView: React.FC<SalesHistoryViewProps> = ({ storeSettings, customers, onProcessReturn, onStartSelling, userRole, onSaleChanged }) => {
    const { showToast } = useToast();
    const [link] = useSearchParams();
    const [entries, setEntries] = useState<HistoryEntry[]>([]);
    const [show, setShow] = useState<HistoryShow>(() => SHOW.find(x => x.id === link.get('show'))?.id ?? 'all');
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
    /** Set when the sale was opened from one of its refunds. */
    const [selectedRefund, setSelectedRefund] = useState<HistoryEntry | null>(null);
    const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
    const [refundMode, setRefundMode] = useState(false);
    const [receiptOpen, setReceiptOpen] = useState(false);
    const [exporting, setExporting] = useState(false);

    // Reporting period — the SAME control and window definition the Business
    // Dashboard uses, so "This Month" means one thing across the whole product.
    // Defaults to All Time, which is what this list showed before it could be
    // filtered at all.
    const [range, setRange] = useState<DashRange>(() => rangeFromLink(link));
    // Pinned instant the period resolves against; open-ended presets run to
    // "now", and re-reading the clock each render would refetch in a loop.
    const [now, setNow] = useState(() => Date.now());
    const firstRange = useRef(true);
    useEffect(() => {
        if (firstRange.current) { firstRange.current = false; return; }
        setNow(Date.now());
    }, [range]);
    const { startDate, endDate } = useMemo(() => rangeDates(range, now), [range, now]);

    const [itemsToReturn, setItemsToReturn] = useState<{ [productId: string]: ReturnLine }>({});
    const [refundMethod, setRefundMethod] = useState('original_method');

    // Date correction (admin only). `dateDraft` is a YYYY-MM-DD string; null
    // means the editor is closed.
    const canEditDate = userRole === 'admin' || userRole === 'superadmin';
    const [dateDraft, setDateDraft] = useState<string | null>(null);
    const [savingDate, setSavingDate] = useState(false);


    // Debounced term actually sent to the server. Searching server-side is what
    // lets a product match reach past the 50 rows this view holds.
    const [query, setQuery] = useState('');
    useEffect(() => {
        const t = setTimeout(() => setQuery(search.trim()), 300);
        return () => clearTimeout(t);
    }, [search]);

    /** The period as query params — one place, shared by the list and the export. */
    const periodQuery = useCallback(
        (extra = '') =>
            `show=${show}&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}` +
            `${query ? `&search=${encodeURIComponent(query)}` : ''}${extra}`,
        [startDate, endDate, query, show],
    );

    const [counts, setCounts] = useState({ sales: 0, refunds: 0 });
    const total = counts.sales + counts.refunds;
    /** What is on screen came from this device: sales only, no refund entries. */
    const [offline, setOffline] = useState(false);

    const fetchSales = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            const res = await api.get<HistoryPage>(`/sales/activity?page=1&limit=50&${periodQuery()}`);
            setEntries(res?.items || []);
            setCounts({ sales: Number(res?.salesCount) || 0, refunds: Number(res?.refundsCount) || 0 });
            setOffline(false);
        } catch (err: any) {
            try {
                // Offline: the cached rows are filtered to the same window, so
                // the list never claims to show a period it isn't showing.
                const w = windowFor(range, now);
                const all = (await dbService.getAll<Sale>('sales')).filter(s => {
                    const t = new Date(s.timestamp).getTime();
                    return !Number.isNaN(t) && t >= w.start && t < w.end;
                });
                all.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
                setEntries(show === 'refunds' ? [] : all.slice(0, 50).map(entryOfSale));
                setCounts({ sales: show === 'refunds' ? 0 : all.length, refunds: 0 });
                setOffline(true);
            } catch {
                setError(err?.message || 'Failed to load sales.');
            }
        } finally {
            setIsLoading(false);
        }
    }, [periodQuery, range, now, show]);

    useEffect(() => { fetchSales(); }, [fetchSales]);

    // Reset refund builder when switching sale
    useEffect(() => {
        setItemsToReturn({});
        setRefundMethod('original_method');
        setRefundMode(false);
        setDateDraft(null);
    }, [selectedSale]);

    const toDateInput = (iso: string) => {
        const d = new Date(iso);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    /**
     * Move a sale to a different day. The sale keeps its time of day, so a
     * receipt reprint still reads sensibly; only the date changes. The server
     * moves the payment rows and the journal entry with it, so every report
     * agrees — which is why the whole list is refetched afterwards rather than
     * patched in place.
     */
    const saveDate = async () => {
        if (!selectedSale || !dateDraft || savingDate) return;
        const original = new Date(selectedSale.timestamp);
        const [y, m, d] = dateDraft.split('-').map(Number);
        const next = new Date(original);
        next.setFullYear(y, m - 1, d);

        setSavingDate(true);
        try {
            const updated = await api.patch<Sale>(`/sales/${selectedSale.transactionId}/date`, {
                timestamp: next.toISOString(),
            });
            setSelectedSale(prev => (prev ? { ...prev, timestamp: updated?.timestamp || next.toISOString() } : prev));
            setDateDraft(null);
            showToast(
                `Sale moved to ${next.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}`,
                'success',
            );
            // The sale now belongs to a different day, so anything holding
            // per-period figures is stale: the reports cards cache ranges for a
            // minute, and the Business Dashboard computes from the app-wide
            // sales list. Refresh all three rather than only this list.
            invalidateDashboardCache();
            onSaleChanged?.();
            fetchSales();
        } catch (err: any) {
            showToast(err?.message || 'Could not change the sale date.', 'error');
        } finally {
            setSavingDate(false);
        }
    };

    const enriched = useMemo(() => entries.map(e => {
        if (!e.sale || e.sale.customerName || !e.sale.customerId) return e;
        const c = customers.find(c => c.id === e.sale.customerId);
        return c ? { ...e, sale: { ...e.sale, customerName: c.name } } : e;
    }), [entries, customers]);

    // The server searches further than this (SKU, barcode), so its answer is
    // shown as it is. This only narrows the list while typing, and offline.
    const filtered = useMemo(() => {
        const t = search.toLowerCase().trim();
        if (!t || (!offline && t === query.toLowerCase())) return enriched;
        return enriched.filter(e =>
            e.id.toLowerCase().includes(t) ||
            (e.sale?.transactionId || '').toLowerCase().includes(t) ||
            (e.sale?.customerName || '').toLowerCase().includes(t) ||
            entryLines(e).some(i => (i.name || '').toLowerCase().includes(t))
        );
    }, [enriched, search, query, offline]);

    /**
     * The period's sales as a printable PDF — what a store hands to an owner or
     * files for the day.
     *
     * The list on screen holds the newest 50 rows; an export that quietly
     * printed only those would read as a complete period statement while
     * omitting most of it, so the whole window is paged in first. Very large
     * periods stop at a stated ceiling and the header says so rather than
     * truncating in silence.
     */
    const EXPORT_LIMIT = 2000;
    const exportPdf = async () => {
        if (exporting) return;
        setExporting(true);
        try {
            // Only when somebody exports: this is 400 KB the till never needs to sell.
            const {
                createPdf, drawPdfHeader, drawPdfTable, drawPdfFooterAsync, savePdf,
                pdfMoney, pdfNumber, pdfFileName, loadStoreLogo, PDF_NAVY,
            } = await import('../../utils/pdfDocument');
            const PAGE = 200;
            const rows: HistoryEntry[] = [];
            let summary: HistorySummary | undefined;
            let page = 1;
            let reported = 0;
            for (;;) {
                const res = await api.get<HistoryPage>(`/sales/activity?page=${page}&limit=${PAGE}&${periodQuery(page === 1 ? '&summary=1' : '')}`);
                const items = res?.items || [];
                reported = Number(res?.total) || reported;
                if (page === 1) summary = res?.summary;
                rows.push(...items);
                if (items.length < PAGE || rows.length >= Math.min(reported || Infinity, EXPORT_LIMIT)) break;
                page++;
            }
            if (rows.length === 0) {
                showToast(`Nothing in ${rangeLabel(range).toLowerCase()} to export.`, 'info');
                return;
            }

            const w = windowFor(range, now);
            const { startDay, endDay } = rangeDaysOf(w.start, w.end);
            const longDate = (d: string) =>
                new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

            // The summary is the whole shop's, so it closes only the full list.
            const lines = totalLines(rows, query || show !== 'all' ? undefined : summary);
            const money = (v: number) => signed(v, x => pdfMoney(x, storeSettings));
            const count = (kind: HistoryEntry['kind']) => rows.filter(e => e.kind === kind).length;
            const said = (c: number, one: string) => `${pdfNumber(c)} ${one}${c === 1 ? '' : 's'}`;

            const meta = [
                startDay === endDay ? longDate(startDay) : `${longDate(startDay)} — ${longDate(endDay)}`,
                [show !== 'refunds' && said(count('sale'), 'sale'), show !== 'sales' && said(count('refund'), 'refund')].filter(Boolean).join(' · '),
            ];
            if (query) meta.push(`Filtered by "${query}"`);
            if (reported > rows.length) meta.push(`Showing the newest ${pdfNumber(rows.length)} of ${pdfNumber(reported)} entries`);

            const doc = createPdf();
            const startY = drawPdfHeader(doc, {
                title: 'Sales History',
                settings: storeSettings,
                logo: await loadStoreLogo(storeSettings),
                meta,
            });

            drawPdfTable(doc, {
                startY,
                head: [['Date', 'Transaction', 'Customer', 'Items', 'Status', 'Amount']],
                body: rows.map(e => [
                    new Date(e.timestamp).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
                    e.refund ? `Refund of ${entryTitle(e)}\nfrom ${e.sale?.transactionId ?? e.refund.originalSaleId}` : e.id,
                    e.sale?.customerName || 'Walk-in',
                    pdfNumber(entryLines(e).reduce((n, i) => n + i.quantity, 0)),
                    e.cancelled ? 'Cancelled, not counted' : statusBadge(e).label,
                    money(e.amount),
                ]),
                foot: lines.map(l => [{ content: l.label, colSpan: 5 }, money(l.amount)]),
                showFoot: 'lastPage',
                columnStyles: {
                    0: { cellWidth: 84 },
                    1: { cellWidth: 'auto' },
                    2: { cellWidth: 92 },
                    3: { cellWidth: 44, halign: 'right' },
                    4: { cellWidth: 64 },
                    5: { cellWidth: 78, halign: 'right' },
                },
                footStyles: {
                    fontStyle: 'bold',
                    fillColor: false,
                    textColor: PDF_NAVY,
                    lineWidth: { top: 1 },
                    lineColor: PDF_NAVY,
                },
                // The rule belongs above the sum and above its answer.
                didParseCell: d => {
                    if (d.section !== 'foot' || d.row.index === 0 || d.row.index === lines.length - 1) return;
                    d.cell.styles.lineWidth = 0;
                    d.cell.styles.fontStyle = 'normal';
                },
            });

            await drawPdfFooterAsync(doc, storeSettings);
            savePdf(doc, pdfFileName(
                'Sales History',
                storeSettings,
                startDay === endDay ? startDay : `${startDay}_to_${endDay}`,
            ));
        } catch (err: any) {
            showToast(err?.message || 'Could not export the sales history.', 'error');
        } finally {
            setExporting(false);
        }
    };

    const openEntry = (e: HistoryEntry) => {
        if (!e.sale) return;
        setSelectedSale(e.sale);
        setSelectedRefund(e.refund ? e : null);
        setMobileDetailOpen(true);
    };

    const setQty = (item: Sale['cart'][0], next: number) => {
        const max = item.quantity - (item.returnedQuantity || 0);
        const q = Math.max(0, Math.min(next, max));
        setItemsToReturn(prev => {
            const updated = { ...prev };
            if (q > 0) {
                updated[item.productId] = {
                    quantity: q,
                    reason: updated[item.productId]?.reason || REASONS[0],
                    addToStock: updated[item.productId]?.addToStock ?? true,
                    name: item.name,
                    price: item.price,
                };
            } else {
                delete updated[item.productId];
            }
            return updated;
        });
    };

    const setLine = (productId: string, field: 'reason' | 'addToStock', value: string | boolean) => {
        setItemsToReturn(prev => prev[productId] ? { ...prev, [productId]: { ...prev[productId], [field]: value } } : prev);
    };

    // The same rule the server applies (utils/refund mirrors services/refund):
    // each line at the tax class it was sold under, its share of the discount,
    // the rate on the receipt. So the figure on the button is the figure paid.
    // The list's `total` is already net of earlier refunds; add them back.
    const { refundSubtotal, refundTax, refundTotal } = useMemo(() => {
        if (!selectedSale || Object.keys(itemsToReturn).length === 0) {
            return { refundSubtotal: 0, refundTax: 0, refundTotal: 0 };
        }
        const alreadyRefunded = Number(selectedSale.totalRefunded) || 0;
        const r = computeRefund(
            selectedSale.cart.map(i => ({
                productId: i.productId,
                price: Number(i.price) || 0,
                quantity: Number(i.quantity) || 0,
                returned: Number(i.returnedQuantity) || 0,
                taxClass: (i as any).taxClass ?? null,
            })),
            Object.entries(itemsToReturn).map(([productId, item]) => ({ productId, quantity: item.quantity })),
            {
                subtotal: Number(selectedSale.subtotal) || 0,
                total: (Number(selectedSale.total) || 0) + alreadyRefunded,
                deliveryFee: Number((selectedSale as any).deliveryFee) || 0,
                taxBreakdown: (selectedSale as any).taxBreakdown ?? null,
                alreadyRefunded,
            },
            Number(storeSettings.taxRate) || 0,
        );
        return { refundSubtotal: r.net, refundTax: r.tax, refundTotal: r.amount };
    }, [itemsToReturn, selectedSale, storeSettings.taxRate]);

    const [refunding, setRefunding] = useState(false);
    /** The refund the server wants a manager for. */
    const [approval, setApproval] = useState<ReturnType<typeof overrideRequestFrom>>(null);

    /**
     * Send the return and say "refunded" only once the server has booked it,
     * with the amount the server paid. It used to announce success before the
     * request was even answered, so a refused refund showed a success message
     * and an error together.
     */
    const processRefund = async (overrideId?: string) => {
        if (!selectedSale || refundTotal <= 0 || refunding) return;
        const returnInfo: Return = {
            id: `RET-${Date.now()}`,
            originalSaleId: selectedSale.transactionId,
            timestamp: new Date().toISOString(),
            returnedItems: Object.entries(itemsToReturn).map(([productId, item]) => ({
                productId,
                productName: item.name,
                quantity: item.quantity,
                reason: item.reason || 'Other',
                addToStock: item.addToStock || false,
            })),
            // Shown for reference only; the server works out the real amount.
            refundAmount: refundTotal,
            subtotalAmount: refundSubtotal,
            taxAmount: refundTax,
            refundMethod,
            ...(overrideId ? { overrideId } : {}),
        } as Return;
        setRefunding(true);
        try {
            const saved = await onProcessReturn(returnInfo);
            if (saved === null) return; // refused — the error toast has said why; keep the form
            if (!(saved as any)?.offline) {
                const paid = saved && typeof saved === 'object' && Number((saved as Return).refundAmount) >= 0
                    ? Number((saved as Return).refundAmount) : refundTotal;
                showToast(`Refunded ${formatCurrency(paid, storeSettings)}`, 'success');
            }
            setRefundMode(false);
            setSelectedSale(null);
            setMobileDetailOpen(false);
            await fetchSales(); // returnedQuantity / refundStatus from the server
        } catch (error) {
            const needed = overrideRequestFrom(error);
            if (!needed) throw error;
            setApproval(needed);
        } finally {
            setRefunding(false);
        }
    };

    const returnableCount = selectedSale
        ? selectedSale.cart.reduce((a, i) => a + (i.quantity - (i.returnedQuantity || 0)), 0)
        : 0;
    const canRefund = !!selectedSale && selectedSale.refundStatus !== 'fully_refunded' && returnableCount > 0
        && (selectedSale as { fulfillmentStatus?: string }).fulfillmentStatus !== 'cancelled';

    return (
        <div className="sale__body">
            <ManagerOverrideModal
                isOpen={!!approval}
                action={approval?.action ?? null}
                amount={approval?.amount ?? 0}
                storeSettings={storeSettings}
                onCancel={() => setApproval(null)}
                onApproved={(overrideId) => { setApproval(null); processRefund(overrideId); }}
            />
            {/* List */}
            <main className="sale__browse">
                <div className="sale__browse-head">
                    <div className="hist__head-row">
                        <h2>Sales History</h2>
                        <div className="hist__head-tools">
                            <PeriodPicker range={range} onRange={setRange} />
                            <button
                                type="button"
                                className="v2-btn v2-btn--secondary hist__export"
                                onClick={exportPdf}
                                disabled={exporting || isLoading || filtered.length === 0}
                                title={`Export ${rangeLabel(range).toLowerCase()} as a PDF`}
                            >
                                <PosIcon name={exporting ? 'hourglass_top' : 'picture_as_pdf'} size={18} />
                                {exporting ? 'Preparing…' : 'PDF'}
                            </button>
                        </div>
                    </div>
                    <div className="sale__search" style={{ maxWidth: 'none' }}>
                        <PosIcon name="search" size={20} className="sale__search-icon" />
                        <input
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Search by product, transaction ID or customer"
                            aria-label="Search sales"
                        />
                        {search && (
                            <button type="button" className="sale__search-clear" aria-label="Clear" onClick={() => setSearch('')}>
                                <PosIcon name="close" size={16} />
                            </button>
                        )}
                    </div>
                    <SubNav items={SHOW} value={show} onChange={setShow} ariaLabel="What to show" sticky={false} className="sp-subnav--flush hist__show" />
                    {/* The list holds the newest 50; saying so keeps a partial
                        view from reading as the whole period. The PDF export
                        covers the full period regardless. */}
                    {!isLoading && !error && total > 0 && (
                        <p className="hist__count">
                            {[
                                show !== 'refunds' && `${counts.sales.toLocaleString()} sale${counts.sales === 1 ? '' : 's'}`,
                                show !== 'sales' && !offline && `${counts.refunds.toLocaleString()} refund${counts.refunds === 1 ? '' : 's'}`,
                            ].filter(Boolean).join(' · ')} in {rangeLabel(range).toLowerCase()}
                            {total > filtered.length && ` · showing the newest ${filtered.length}`}
                            {offline && ' · you are offline, so refunds are not listed'}
                        </p>
                    )}
                </div>

                {isLoading ? (
                    <div className="hist__list">
                        {Array.from({ length: 8 }).map((_, i) => (
                            <div key={i} className="histcard" style={{ height: 64, opacity: 0.4, pointerEvents: 'none' }} />
                        ))}
                    </div>
                ) : error ? (
                    <div className="sale__empty">
                        <PosIcon name="error" size={40} />
                        <p>{error}</p>
                        <button type="button" className="v2-btn v2-btn--secondary" onClick={fetchSales}>Try again</button>
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="sale__empty">
                        <PosIcon name="receipt_long" size={40} />
                        <p>
                            {show === 'refunds' && !search
                                ? offline ? 'Refunds are listed when you are online.' : `No refunds in ${rangeLabel(range).toLowerCase()}.`
                                : search
                                ? `Nothing matches “${search}” in ${rangeLabel(range).toLowerCase()}.`
                                : range.kind === 'preset' && range.preset === 'all'
                                    ? 'No sales recorded yet.'
                                    : `No sales in ${rangeLabel(range).toLowerCase()}.`}
                        </p>
                        {/* "Make your first sale" is only true when there are no
                            sales AT ALL — not when a chosen period happens to be
                            empty. */}
                        {!search && show !== 'refunds' && range.kind === 'preset' && range.preset === 'all' && onStartSelling && (
                            <button
                                type="button"
                                className="v2-btn v2-btn--primary"
                                style={{ marginTop: 12, minHeight: 48 }}
                                onClick={onStartSelling}
                            >
                                <PosIcon name="point_of_sale" size={20} /> Make your first sale
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="hist__list">
                        {filtered.map(e => {
                            const badge = statusBadge(e);
                            const active = selectedRefund ? selectedRefund.id === e.id : e.kind === 'sale' && selectedSale?.transactionId === e.id;
                            const when = new Date(e.timestamp);
                            return (
                                <button
                                    key={`${e.kind}:${e.id}`}
                                    type="button"
                                    className={`histcard${active ? ' histcard--active' : ''}${e.cancelled ? ' histcard--cancelled' : ''}`}
                                    onClick={() => openEntry(e)}
                                >
                                    <div className="histcard__main">
                                        <span className="histcard__id">{entryTitle(e, search)}</span>
                                        <span className="histcard__meta">
                                            {when.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                                            {' · '}{when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                            {' · '}{e.sale?.customerName || 'Walk-in'}
                                            {' · '}{e.refund ? `from ${e.sale?.transactionId ?? e.refund.originalSaleId}` : e.id}
                                        </span>
                                    </div>
                                    <div className="histcard__right">
                                        <span className="histcard__amount tnum">{signed(e.amount, v => formatCurrency(v, storeSettings))}</span>
                                        <span className={`hist-status hist-status--${badge.cls}`}>{badge.label}</span>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                )}
            </main>

            {/* Detail / Refund */}
            <aside className={`cart${mobileDetailOpen ? ' cart--open' : ''}`} aria-label="Sale details">
                {!selectedSale ? (
                    <div className="cart__lines">
                        <div className="cart__empty">
                            <PosIcon name="receipt_long" size={34} />
                            <p>Select a sale</p>
                            <span>Tap a transaction to view details and process a refund.</span>
                        </div>
                    </div>
                ) : refundMode ? (
                    <div className="pay">
                        <div className="pay__head">
                            <button type="button" className="pay__back" onClick={() => setRefundMode(false)}>
                                <PosIcon name="arrow_back" size={20} /> Back to Sale
                            </button>
                            <button type="button" className="cart__close" aria-label="Close" onClick={() => setMobileDetailOpen(false)}>
                                <PosIcon name="close" size={20} />
                            </button>
                        </div>
                        <div className="pay__body">
                            <p className="confirm__lead">Choose items and quantities to refund.</p>
                            {selectedSale.cart.map(item => {
                                const max = item.quantity - (item.returnedQuantity || 0);
                                const line = itemsToReturn[item.productId];
                                const qty = line?.quantity || 0;
                                if (max <= 0) {
                                    return (
                                        <div key={item.productId} className="refunditem refunditem--done">
                                            <div className="refunditem__top">
                                                <span className="refunditem__name">{item.name}</span>
                                                <span className="refunditem__max">Fully returned</span>
                                            </div>
                                        </div>
                                    );
                                }
                                return (
                                    <div key={item.productId} className="refunditem">
                                        <div className="refunditem__top">
                                            <span className="refunditem__name">{item.name}</span>
                                            <span className="refunditem__max">{formatCurrency(item.price, storeSettings)} · max {max}</span>
                                        </div>
                                        <div className="refunditem__controls">
                                            <div className="cart__stepper">
                                                <button type="button" className="v2-iconbtn v2-iconbtn--sm" aria-label="Decrease" onClick={() => setQty(item, qty - 1)}>
                                                    <PosIcon name="remove" size={18} />
                                                </button>
                                                <span className="cart__qty tnum">{qty}</span>
                                                <button type="button" className="v2-iconbtn v2-iconbtn--sm" aria-label="Increase" onClick={() => setQty(item, qty + 1)}>
                                                    <PosIcon name="add" size={18} />
                                                </button>
                                            </div>
                                            {qty > 0 && (
                                                <>
                                                    <select
                                                        className="refunditem__select"
                                                        value={line?.reason}
                                                        onChange={e => setLine(item.productId, 'reason', e.target.value)}
                                                        aria-label="Return reason"
                                                    >
                                                        {REASONS.map(r => <option key={r} value={r}>{r}</option>)}
                                                    </select>
                                                    <label className="refunditem__restock">
                                                        <input
                                                            type="checkbox"
                                                            checked={line?.addToStock ?? true}
                                                            onChange={e => setLine(item.productId, 'addToStock', e.target.checked)}
                                                        />
                                                        Restock
                                                    </label>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}

                            <div className="cart__field" style={{ marginTop: 'var(--v2-space-2)' }}>
                                <span className="cart__field-label">Refund method</span>
                                <select
                                    className="refunditem__select"
                                    style={{ flex: 'unset', width: '100%' }}
                                    value={refundMethod}
                                    onChange={e => setRefundMethod(e.target.value)}
                                >
                                    {REFUND_METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                                </select>
                            </div>

                            <dl className="cart__totals">
                                <div><dt>Goods (after discount)</dt><dd className="tnum">{formatCurrency(refundSubtotal, storeSettings)}</dd></div>
                                <div><dt>Tax</dt><dd className="tnum">{formatCurrency(refundTax, storeSettings)}</dd></div>
                            </dl>
                        </div>
                        <div className="pay__foot">
                            <button
                                type="button"
                                className="cart__charge cart__charge--danger"
                                disabled={refundTotal <= 0 || refunding}
                                aria-busy={refunding}
                                onClick={() => processRefund()}
                            >
                                <span className="cart__charge-label">
                                    <PosIcon name={refunding ? "progress_activity" : "undo"} size={22} fill={1} /> {refunding ? "Refunding…" : "Process Refund"}
                                </span>
                                <span className="cart__charge-total tnum">{formatCurrency(refundTotal, storeSettings)}</span>
                            </button>
                        </div>
                    </div>
                ) : (
                    <>
                        <div className="cart__head">
                            <div>
                                <h2>Sale Details</h2>
                                <p className="cart__meta">{selectedSale.transactionId}</p>
                            </div>
                            <div className="cart__head-actions">
                                <button type="button" className="cart__close" aria-label="Close" onClick={() => setMobileDetailOpen(false)}>
                                    <PosIcon name="close" size={20} />
                                </button>
                            </div>
                        </div>
                        <div className="hist__detail-body">
                            {dateDraft !== null && (
                                <div className="hist__datefix">
                                    <label htmlFor="hist-date-input">Move this sale to</label>
                                    <input
                                        id="hist-date-input"
                                        type="date"
                                        value={dateDraft}
                                        max={toDateInput(new Date().toISOString())}
                                        onChange={e => setDateDraft(e.target.value)}
                                    />
                                    <p className="hist__datefix-note">
                                        It will leave today's sales and count towards that day's totals and reports everywhere.
                                    </p>
                                    <div className="hist__datefix-actions">
                                        <button type="button" className="v2-btn v2-btn--secondary" onClick={() => setDateDraft(null)} disabled={savingDate}>
                                            Cancel
                                        </button>
                                        <button type="button" className="v2-btn v2-btn--primary" onClick={saveDate} disabled={savingDate || !dateDraft}>
                                            {savingDate ? 'Saving…' : 'Save date'}
                                        </button>
                                    </div>
                                </div>
                            )}
                            {selectedRefund?.refund && (
                                <div className="hist__refund">
                                    <p className="hist__refund-top">
                                        <strong>Refund</strong>
                                        <strong className="tnum">{signed(selectedRefund.amount, v => formatCurrency(v, storeSettings))}</strong>
                                    </p>
                                    <p>
                                        {new Date(selectedRefund.timestamp).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                        {selectedRefund.refund.refundMethod && ` · ${selectedRefund.refund.refundMethod.replace(/_/g, ' ')}`}
                                    </p>
                                    <ul>
                                        {selectedRefund.refund.returnedItems.map((i, k) => (
                                            <li key={k}>{Number(i.quantity)}× {i.productName}{i.reason ? ` · ${i.reason}` : ''}</li>
                                        ))}
                                    </ul>
                                    <p>From the sale below.</p>
                                </div>
                            )}
                            <SaleDetailContent
                                sale={selectedSale}
                                storeSettings={storeSettings}
                                onEditDate={canEditDate && dateDraft === null
                                    ? () => setDateDraft(toDateInput(selectedSale.timestamp))
                                    : undefined}
                            />
                        </div>
                        <div className="pay__foot">
                            <div className="cart__secondary">
                                <button type="button" className="v2-btn v2-btn--secondary" onClick={() => setReceiptOpen(true)}>
                                    <PosIcon name="receipt_long" size={18} /> Receipt
                                </button>
                                <button
                                    type="button"
                                    className="v2-btn v2-btn--secondary"
                                    disabled={!canRefund}
                                    onClick={() => setRefundMode(true)}
                                    style={!canRefund ? undefined : { borderColor: 'var(--v2-color-danger)', color: 'var(--v2-color-danger)' }}
                                >
                                    <PosIcon name="undo" size={18} /> {selectedSale.refundStatus === 'fully_refunded' ? 'Refunded' : 'Refund'}
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </aside>

            {receiptOpen && selectedSale && (
                <ReceiptModal
                    isOpen={receiptOpen}
                    onClose={() => setReceiptOpen(false)}
                    saleData={selectedSale}
                    storeSettings={storeSettings}
                />
            )}
        </div>
    );
};

export default SalesHistoryView;
