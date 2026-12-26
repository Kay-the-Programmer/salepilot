import { dayShiftMs, startOfTradingDay } from '../../utils/businessDay';
import { Product, Sale, StoreSettings } from '../../types';
import { saleNetOfRefunds } from '../../utils/revenue';
import { formatMoney, num, parseApiDate } from '../crm/crmModel';
import { thresholdFor } from '../purchase-orders/poModel';
import type { MetricsResponse } from '../../services/metrics';
import { entryLines, HistoryEntry } from '../sales/salesHistoryModel';

/**
 * Business Dashboard domain model — every figure is DERIVED client-side from the
 * data the SalePilot backend already serves (sales + products + customers), so
 * the standalone app needs no extra endpoints. Mirrors the approach used by the
 * CRM and Inventory apps (see crmModel / inventoryModel).
 */

export type DashPeriod = 'today' | 'week' | 'month' | 'last_month' | 'quarter' | 'year' | 'all';

/** A reporting range: one of the quick presets, or a custom calendar range. */
export type DashRange =
    | { kind: 'preset'; preset: DashPeriod }
    | { kind: 'custom'; start: number; end: number }; // [start, end) epoch ms

export const presetRange = (preset: DashPeriod): DashRange => ({ kind: 'preset', preset });

const DAY = 86400000;

// Days are TRADING days (utils/businessDay): a bar's 01:30 sale belongs to
// the night before. With a 0 start hour this is the plain local midnight.
const startOfDay = (t: number): number => startOfTradingDay(t);

export interface DashWindow {
    /** Inclusive start / exclusive end of the selected period. */
    start: number;
    end: number;
    /** The comparison window — the SAME ELAPSED PORTION of the previous period. */
    prevStart: number;
    prevEnd: number;
    /** False when there is no meaningful prior period (All Time). */
    comparable: boolean;
}

/**
 * THE window definition. Every figure on the dashboard — metric cards, trend,
 * transaction list, and the server-side product table — is filtered by this one
 * function, so no two panels can disagree about what a period means.
 *
 * All presets are CALENDAR-based and run to `now`. They used to be split:
 * Day/Week were rolling (last 24h / last 7×24h) for the cards while the product
 * table below them was asked for calendar dates, so an 8pm-yesterday sale
 * counted in "Today"'s revenue but was missing from "Today"'s product table.
 *
 * The prior window is the same elapsed slice of the preceding period, not an
 * equal span ending at the period start. On the 3rd of the month, "This Month"
 * now compares days 1–3 against days 1–3 of last month; it used to compare them
 * against the last three days of last month, which made the arrow meaningless.
 */
/**
 * Calendar-day windows computed on a clock running `dayStartHour` behind, then
 * shifted forward again: "Today" at 02:00 in a bar that starts its day at
 * 06:00 is still last night's shift, and a month starts at 06:00 on the 1st.
 * Custom ranges arrive as local midnights from the picker and get the same shift.
 */
const rangeWindow = (range: DashRange, now: number): DashWindow => {
    const shift = dayShiftMs();
    if (!shift) return calendarWindow(range, now);
    if (range.kind === 'custom') {
        return calendarWindow({ kind: 'custom', start: range.start + shift, end: range.end + shift }, now);
    }
    const w = calendarWindow(range, now - shift);
    const fwd = (t: number) => t + shift;
    // An open-ended window runs to the real `now`, not the shifted one.
    const end = w.end === now - shift ? now : fwd(w.end);
    return {
        start: fwd(w.start), end,
        prevStart: fwd(w.prevStart), prevEnd: fwd(w.prevEnd),
        comparable: w.comparable,
    };
};

const calendarWindow = (range: DashRange, now: number): DashWindow => {
    const startOfDay = (t: number): number => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
    if (range.kind === 'custom') {
        const span = Math.max(DAY, range.end - range.start);
        return { start: range.start, end: range.end, prevStart: range.start - span, prevEnd: range.start, comparable: true };
    }
    const d = new Date(now);
    const y = d.getFullYear(), m = d.getMonth();
    const today = startOfDay(now);
    let start: number;
    let end = now;
    // Start of the equivalent PREVIOUS period; the elapsed slice is applied below.
    let prevPeriodStart: number;
    switch (range.preset) {
        case 'today':
            start = today;
            prevPeriodStart = start - DAY;
            break;
        case 'week':                                                        // the last 7 calendar days, today included
            start = today - 6 * DAY;
            prevPeriodStart = start - 7 * DAY;
            break;
        case 'month':                                                       // month-to-date
            start = new Date(y, m, 1).getTime();
            prevPeriodStart = new Date(y, m - 1, 1).getTime();
            break;
        case 'last_month':                                                  // a complete month, compared to the one before it
            start = new Date(y, m - 1, 1).getTime();
            end = new Date(y, m, 1).getTime();
            prevPeriodStart = new Date(y, m - 2, 1).getTime();
            return { start, end, prevStart: prevPeriodStart, prevEnd: start, comparable: true };
        case 'quarter': {                                                   // quarter-to-date
            const q = Math.floor(m / 3) * 3;
            start = new Date(y, q, 1).getTime();
            prevPeriodStart = new Date(y, q - 3, 1).getTime();
            break;
        }
        case 'year':                                                        // year-to-date
            start = new Date(y, 0, 1).getTime();
            prevPeriodStart = new Date(y - 1, 0, 1).getTime();
            break;
        case 'all':
            start = new Date(2000, 0, 1).getTime();
            // Nothing precedes "all time" — the comparison is suppressed rather
            // than reported as a permanent +100%.
            return { start, end, prevStart: start, prevEnd: start, comparable: false };
        default:
            start = today - 6 * DAY;
            prevPeriodStart = start - 7 * DAY;
    }
    const elapsed = Math.max(0, end - start);
    return { start, end, prevStart: prevPeriodStart, prevEnd: prevPeriodStart + elapsed, comparable: true };
};

/** The active window for a range — exported so callers filter exactly as the cards do. */
export const windowFor = (range: DashRange, now: number = Date.now()): DashWindow => rangeWindow(range, now);

/**
 * Net revenue of a sale for the dashboard: the platform definition, reduced
 * by the refunded share. The arithmetic lives in `utils/revenue` so this and
 * the accounting surfaces cannot drift apart.
 */
const saleNet = saleNetOfRefunds;

export interface TrendPoint {
    label: string;
    value: number;
}

export interface ActivityRow {
    id: string;
    /** A refund is an entry of its own, with a negative total. */
    kind?: 'sale' | 'refund';
    customer: string;
    total: number;
    ts: string;
    channel: 'pos' | 'online';
    status: 'paid' | 'unpaid' | 'partially_paid';
    itemCount: number;
}

export interface DashboardOverview {
    /** Human label for the active range (preset name or formatted custom dates). */
    rangeLabel: string;
    revenue: number;
    orders: number;
    trend: TrendPoint[];
    activity: ActivityRow[];
    lowStockCount: number;
    outOfStockCount: number;
}

/**
 * Split a window into 6–13 readable buckets: hours for a single day, days for a
 * few weeks, weeks for a few months, months beyond that.
 */
const trendBuckets = (start: number, end: number): { start: number; end: number; label: string }[] => {
    const span = Math.max(1, end - start);
    const fmt = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString(undefined, o);
    const out: { start: number; end: number; label: string }[] = [];

    if (span <= 1.5 * DAY) {                                    // one day → 3-hour blocks
        for (let t = start; t < end; t += 3 * 3600000) {
            out.push({ start: t, end: Math.min(end, t + 3 * 3600000), label: new Date(t).toLocaleTimeString(undefined, { hour: 'numeric' }) });
        }
    } else if (span <= 31 * DAY) {                              // days
        const opts: Intl.DateTimeFormatOptions = span <= 8 * DAY ? { weekday: 'short' } : { day: 'numeric', month: 'short' };
        for (let t = startOfDay(start); t < end; t += DAY) {
            out.push({ start: t, end: Math.min(end, t + DAY), label: fmt(t, opts) });
        }
    } else if (span <= 180 * DAY) {                             // weeks
        for (let t = startOfDay(start); t < end; t += 7 * DAY) {
            out.push({ start: t, end: Math.min(end, t + 7 * DAY), label: fmt(t, { day: 'numeric', month: 'short' }) });
        }
    } else {                                                     // months
        const d = new Date(start);
        let t = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
        while (t < end) {
            const next = new Date(new Date(t).getFullYear(), new Date(t).getMonth() + 1, 1).getTime();
            out.push({ start: t, end: Math.min(end, next), label: fmt(t, { month: 'short' }) });
            t = next;
        }
    }

    // Very long ranges (All Time) would otherwise draw hundreds of points —
    // fold them into at most 13 evenly sized buckets, keeping the labels honest.
    const MAX = 13;
    if (out.length > MAX) {
        const size = Math.ceil(out.length / MAX);
        const folded: typeof out = [];
        for (let i = 0; i < out.length; i += size) {
            const chunk = out.slice(i, i + size);
            folded.push({ start: chunk[0].start, end: chunk[chunk.length - 1].end, label: chunk[0].label });
        }
        return folded;
    }
    return out;
};

const inRange = (s: Sale, start: number, end: number): boolean => {
    const d = parseApiDate(s.timestamp);
    if (!d) return false;
    const t = d.getTime();
    return t >= start && t < end;
};

export const buildDashboard = (
    sales: Sale[],
    products: Product[],
    _storeSettings: StoreSettings | null,
    range: DashRange = { kind: 'preset', preset: 'week' },
    now = Date.now(),
): DashboardOverview => {
    const { start, end } = rangeWindow(range, now);

    const notCancelled = (s: Sale) => (s as any).fulfillmentStatus !== 'cancelled';
    const current = sales.filter(s => notCancelled(s) && inRange(s, start, end));

    // Offline fallback only — online, applyServerMetrics replaces every figure.
    const revenue = current.reduce((sum, s) => sum + saleNet(s), 0);
    const orders = current.length;

    // Trend across THE SELECTED PERIOD (it used to be pinned to the last 7 days
    // whatever the picker said, so the chart and the cards above it described
    // different windows). Bucket size adapts so the chart stays readable.
    const trend: TrendPoint[] = [];
    for (const b of trendBuckets(start, end)) {
        const value = current
            .filter(s => inRange(s, b.start, b.end))
            .reduce((sum, s) => sum + saleNet(s), 0);
        trend.push({ label: b.label, value });
    }

    // Recent activity — the newest sales WITHIN THE SELECTED PERIOD. This list
    // used to ignore the picker entirely (and include cancelled sales at a zero
    // total), so choosing "Last Month" still listed this morning's takings.
    const activity: ActivityRow[] = [...current]
        .filter(s => !!s.timestamp)
        .sort((a, b) => (parseApiDate(b.timestamp)?.getTime() ?? 0) - (parseApiDate(a.timestamp)?.getTime() ?? 0))
        .slice(0, 6)
        .map(s => ({
            id: s.transactionId,
            customer: s.customerName || s.customerDetails?.name || 'Walk-in customer',
            total: num(s.total) + num(s.totalRefunded) + num(s.storeCreditUsed),
            ts: s.timestamp,
            channel: s.channel === 'online' ? 'online' : 'pos',
            status: s.paymentStatus || 'paid',
            itemCount: (s.cart || []).reduce((n, i) => n + num(i.quantity), 0),
        }));

    // Stock health — offline fallback only; online, GET /metrics replaces it.
    // THE reorder rule (poModel.thresholdFor): this used
    // `reorderPoint || safetyStock || 5`, ignoring the shop's own threshold.
    let lowStockCount = 0;
    let outOfStockCount = 0;
    for (const p of products) {
        if (p.status === 'archived' || (p as { trackStock?: boolean }).trackStock === false) continue;
        const stock = num(p.stock);
        if (stock <= 0) outOfStockCount++;
        else if (stock <= thresholdFor(p, _storeSettings)) lowStockCount++;
    }

    return {
        rangeLabel: rangeLabel(range),
        revenue,
        orders,
        trend,
        activity,
        lowStockCount,
        outOfStockCount,
    };
};

export const PERIOD_LABEL: Record<DashPeriod, string> = {
    today: 'Today',
    week: 'This Week',
    month: 'This Month',
    last_month: 'Last Month',
    quarter: 'This Quarter',
    year: 'This Year',
    all: 'All Time',
};

/**
 * The same window as `YYYY-MM-DD` strings, for the server-side report endpoints
 * (which take calendar dates, not epochs). `end` is exclusive here, so the last
 * inclusive day is a millisecond earlier — a window ending at midnight must not
 * report an extra empty day.
 */
const isoDay = (t: number): string => {
    const d = new Date(t - dayShiftMs());
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * A window as the bounds the server report endpoints expect.
 *
 * These are full ISO instants, not calendar dates. `sales.timestamp` is
 * TIMESTAMPTZ, and a bare 'YYYY-MM-DD' gets cast in the DATABASE's timezone
 * (UTC), not the merchant's — so for a UTC+2 store every period boundary
 * landed two hours off and the server table covered a different slice of time
 * than the cards, which are computed in browser-local time. Sending the exact
 * instants the picker resolved to removes the ambiguity entirely.
 * `endDate` is EXCLUSIVE here; the backend steps back a millisecond.
 */
const datesOf = (start: number, end: number) => ({
    startDate: new Date(start).toISOString(),
    endDate: new Date(Math.max(start + 1, end)).toISOString(),
});

/** The same window as plain calendar dates, for display and file names. */
export const rangeDaysOf = (start: number, end: number) => ({ startDay: isoDay(start), endDay: isoDay(Math.max(start, end - 1)) });

export const rangeDates = (range: DashRange, now: number = Date.now()): { startDate: string; endDate: string } => {
    // No special-casing any more: every preset is already calendar-aligned in
    // rangeWindow, so the server report covers exactly the window the cards
    // count. The two rolling presets used to be remapped here, which is what
    // made the metric cards and the product table disagree under one label.
    const { start, end } = rangeWindow(range, now);
    return datesOf(start, end);
};

/** Short human label for a range — preset name, or formatted custom date(s). */
export const rangeLabel = (range: DashRange): string => {
    if (range.kind === 'preset') return PERIOD_LABEL[range.preset];
    const fmt = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    // `end` is exclusive — show the inclusive last day.
    if (range.end - range.start <= DAY) return fmt(range.start);
    return `${fmt(range.start)} – ${fmt(range.end - DAY)}`;
};

/* ------------------------------------------------------------------------- */

/** An amount with its minus in front of the currency: −K50.00. */
export const signedMoney = (v: number, settings?: StoreSettings | null): string =>
    (v < 0 ? `−${formatMoney(-v, settings)}` : formatMoney(v, settings));

/** What a period's figures are compared with, in words. */
export const comparedWith = (preset: DashPeriod | 'custom'): string => ({
    today: 'yesterday', week: 'the 7 days before', month: 'last month', last_month: 'the month before',
    quarter: 'last quarter', year: 'last year', all: '', custom: 'the days before',
})[preset];

/** When a sale was made: the time today, and the day as well before that. */
export const whenLabel = (ts: string, now: number = Date.now()): string => {
    const d = parseApiDate(ts);
    if (!d) return '';
    const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    if (d.toDateString() === new Date(now).toDateString()) return time;
    return `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${time}`;
};

/**
 * Put the server's figures over the client-derived overview.
 *
 * Every NUMBER on the home screen comes from GET /metrics — the one definition
 * shared with Reports, the app strips and the Android/Windows apps. The client
 * overview only still supplies the recent-activity list (rows, not a figure)
 * and is the offline fallback. Before this, the card came from the server but
 * the trend, top products, margin and stock counts were computed here from a
 * list capped at 1,000 sales with refunds dated by the sale, so the chart did
 * not add up to the card above it.
 */
export const applyServerMetrics = (local: DashboardOverview, res: MetricsResponse | null): DashboardOverview => {
    if (!res) return local;
    const m = res.metrics;
    const trend = m.revenue_trend?.series;
    return {
        ...local,
        rangeLabel: local.rangeLabel,
        revenue: m.revenue?.value ?? local.revenue,
        orders: m.orders?.value ?? local.orders,
        trend: trend ?? local.trend,
        lowStockCount: m.low_stock?.value ?? local.lowStockCount,
        outOfStockCount: m.out_of_stock?.value ?? local.outOfStockCount,
    };
};

/** Sales History entries as recent-activity rows: refunds listed beside sales. */
export const activityRows = (entries: HistoryEntry[]): ActivityRow[] => entries.filter(e => !e.cancelled).slice(0, 6).map(e => ({
    id: `${e.kind}:${e.id}`,
    kind: e.kind,
    customer: e.sale?.customerName || 'Walk-in customer',
    total: e.amount,
    ts: e.timestamp,
    channel: e.sale?.channel === 'online' ? 'online' : 'pos',
    status: e.sale?.paymentStatus || 'paid',
    itemCount: entryLines(e).reduce((n, i) => n + i.quantity, 0),
}));

/** A DashRange as /metrics query parameters (custom ranges as local days). */
export const metricsQueryFor = (range: DashRange) => {
    if (range.kind === 'preset') return { period: range.preset };
    const day = (t: number) => {
        const d = new Date(t);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    return { startDate: day(range.start), endDate: day(Math.max(range.start, range.end - 1)) };
};
