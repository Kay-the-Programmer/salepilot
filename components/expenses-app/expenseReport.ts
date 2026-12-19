import { niceDate, toDateInputValue as dayOf } from '../../utils/date';
import {
    ON_ACCOUNT, QUICK_CATEGORY_NAMES, categoryForAccount, type ExpenseAccountChoice,
} from '../accounting/expenseModel';
import type { RecurringExpense } from '../../types';

/**
 * Reading expenses: which dates, which rows, and what they add up to.
 *
 * Shared by the Expenses app, the Books expense report and the PDF, so the
 * figure on the screen and the figure on the page are the same sum. No React
 * and no network in here.
 */

export interface ExpenseRow {
    id: string;
    /** A calendar day, `YYYY-MM-DD` (a time after it is ignored). */
    date: string;
    description: string;
    amount: number;
    expenseAccountId: string;
    expenseAccountName?: string;
    paymentAccountId: string;
    paymentAccountName?: string;
    /** The store's own tender name. Empty when on account, and on older rows. */
    paymentMethod?: string | null;
    /** When something taken on account was paid, and how. Empty while it is owed. */
    settledOn?: string | null;
    settledAccountId?: string | null;
    settledAccountName?: string | null;
    settledMethod?: string | null;
    category?: string | null;
    reference?: string | null;
    createdBy?: string;
    createdAt?: string;
}

/* ------------------------------------------------------------------ periods */

export type PeriodId =
    | 'today' | 'this_week' | 'this_month' | 'last_month' | 'this_quarter'
    | 'last_quarter' | 'this_year' | 'last_year' | 'all' | 'custom';

export const PERIODS: { id: PeriodId; label: string }[] = [
    { id: 'today', label: 'Today' },
    { id: 'this_week', label: 'This week' },
    { id: 'this_month', label: 'This month' },
    { id: 'last_month', label: 'Last month' },
    { id: 'this_quarter', label: 'This quarter' },
    { id: 'last_quarter', label: 'Last quarter' },
    { id: 'this_year', label: 'This year' },
    { id: 'last_year', label: 'Last year' },
    { id: 'all', label: 'All time' },
    { id: 'custom', label: 'Choose dates' },
];

/** Both days included. An empty string is an open end ("All time"). */
export interface DayRange { from: string; to: string }
export interface Period extends DayRange { id: PeriodId }

/** Noon, so no timezone or clock change can move a calendar day. */
const atNoon = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00`);
export const dayKey = (value: string) => value.slice(0, 10);

const addDays = (day: string, n: number) => {
    const d = atNoon(day);
    d.setDate(d.getDate() + n);
    return dayOf(d);
};

/** The same day n months away, or that month's last day (31 March → 28 Feb). */
const addMonths = (day: string, n: number) => {
    const d = atNoon(day);
    const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0);
    return dayOf(new Date(last.getFullYear(), last.getMonth(), Math.min(d.getDate(), last.getDate())));
};

/** The dates a named period covers. Null for `custom`, which has its own. */
export const periodRange = (id: PeriodId, now = new Date()): DayRange | null => {
    const y = now.getFullYear(), m = now.getMonth(), q = Math.floor(m / 3) * 3;
    const to = dayOf(now);
    switch (id) {
        case 'today': return { from: to, to };
        // Weeks start on Monday.
        case 'this_week': return { from: addDays(to, -((now.getDay() + 6) % 7)), to };
        case 'this_month': return { from: dayOf(new Date(y, m, 1)), to };
        case 'last_month': return { from: dayOf(new Date(y, m - 1, 1)), to: dayOf(new Date(y, m, 0)) };
        case 'this_quarter': return { from: dayOf(new Date(y, q, 1)), to };
        case 'last_quarter': return { from: dayOf(new Date(y, q - 3, 1)), to: dayOf(new Date(y, q, 0)) };
        case 'this_year': return { from: dayOf(new Date(y, 0, 1)), to };
        case 'last_year': return { from: dayOf(new Date(y - 1, 0, 1)), to: dayOf(new Date(y - 1, 11, 31)) };
        case 'all': return { from: '', to: '' };
        default: return null;
    }
};

export const makePeriod = (id: PeriodId, now = new Date()): Period =>
    ({ id, ...(periodRange(id, now) ?? periodRange('this_month', now)!) });

/**
 * The stretch to compare a period against, over the same number of days: the
 * 1st to the 19th against the 1st to the 19th of last month, not against all
 * of it, or every month would look cheap until its last day.
 */
export const previousPeriod = (p: Period, now = new Date()): (DayRange & { label: string }) | null => {
    const back = (months: number, label: string) =>
        ({ from: addMonths(p.from, -months), to: addMonths(p.to, -months), label });
    const before = (id: PeriodId, months: number, label: string) =>
        ({ ...periodRange(id, atNoon(addMonths(dayOf(now), -months)))!, label });
    switch (p.id) {
        case 'today': return { from: addDays(p.from, -1), to: addDays(p.to, -1), label: 'yesterday' };
        case 'this_week': return { from: addDays(p.from, -7), to: addDays(p.to, -7), label: 'this time last week' };
        case 'this_month': return back(1, 'this time last month');
        case 'this_quarter': return back(3, 'this time last quarter');
        case 'this_year': return back(12, 'this time last year');
        case 'last_month': return before('last_month', 1, 'the month before');
        case 'last_quarter': return before('last_quarter', 3, 'the quarter before');
        case 'last_year': return before('last_year', 12, 'the year before');
        case 'custom': {
            if (!p.from || !p.to || p.from > p.to) return null;
            const days = Math.round((atNoon(p.to).getTime() - atNoon(p.from).getTime()) / 86_400_000) + 1;
            return {
                from: addDays(p.from, -days), to: addDays(p.from, -1),
                label: days === 1 ? 'the day before' : `the ${days} days before`,
            };
        }
        default: return null;
    }
};

/** The dates themselves: "1 Dec 2026 – 19 Dec 2026". */
export const periodDates = (r: DayRange): string => {
    if (!r.from && !r.to) return 'All time';
    if (r.from === r.to) return niceDate(r.from);
    if (!r.from) return `Up to ${niceDate(r.to)}`;
    if (!r.to) return `From ${niceDate(r.from)}`;
    return `${niceDate(r.from)} – ${niceDate(r.to)}`;
};

/** "Today", "Yesterday", "Mon 14 December". */
export const dayHeading = (day: string, now = new Date()): string => {
    const key = dayKey(day), here = dayOf(now);
    if (key === here) return 'Today';
    if (key === addDays(here, -1)) return 'Yesterday';
    const d = atNoon(key);
    return d.toLocaleDateString(undefined, {
        weekday: 'short', day: 'numeric', month: 'long',
        year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric',
    });
};

/** `2026-12` → "December 2026". */
export const monthName = (month: string) =>
    atNoon(`${month}-01`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

/* ------------------------------------------------------ what a row is called */

/**
 * The everyday category of an expense. Rows recorded in Books before the two
 * screens shared one form carry the ledger account's name ("Rent Expense")
 * where newer ones carry the category ("Rent"); both read as "Rent" here.
 */
export const categoryOf = (row: ExpenseRow, accounts: ExpenseAccountChoice[] = []): string => {
    const own = row.category?.trim();
    if (own && (QUICK_CATEGORY_NAMES as readonly string[]).includes(own)) return own;
    const account = accounts.find(a => a.id === row.expenseAccountId)
        ?? (row.expenseAccountName ? { id: '', name: row.expenseAccountName } : undefined);
    return categoryForAccount(account) || own || account?.name || 'Other';
};

/** Taken on account and still to be paid. */
export const isOnAccount = (row: ExpenseRow, accounts: ExpenseAccountChoice[] = []): boolean => {
    if (row.paymentMethod || row.settledOn) return false;
    const account = accounts.find(a => a.id === row.paymentAccountId);
    return account ? account.subType === 'accounts_payable' : /payable/i.test(row.paymentAccountName || '');
};

/** How it was paid, in the shop's own words where they were kept. */
export const paidByOf = (row: ExpenseRow, accounts: ExpenseAccountChoice[] = []): string => {
    const method = row.settledOn ? row.settledMethod : row.paymentMethod;
    // Shops type their own list, and "CASH" and "Cash" are the same money.
    if (method) return /^cash$/i.test(method) ? 'Cash' : method;
    if (isOnAccount(row, accounts)) return ON_ACCOUNT;
    return (row.settledOn ? row.settledAccountName : row.paymentAccountName) || 'Not stated';
};

/* ------------------------------------------------------ filtering and adding */

export interface ExpenseFilters { search: string; category: string; paidBy: string; recordedBy: string }
export const NO_FILTERS: ExpenseFilters = { search: '', category: '', paidBy: '', recordedBy: '' };

/** What a row is called depends on the store's accounts and people; these say how. */
export interface ExpenseNames {
    category: (row: ExpenseRow) => string;
    paidBy: (row: ExpenseRow) => string;
    person: (row: ExpenseRow) => string;
}

export const filterExpenses = (rows: ExpenseRow[], f: ExpenseFilters, names: ExpenseNames): ExpenseRow[] => {
    const q = f.search.trim().toLowerCase();
    return rows.filter(r =>
        (!f.category || names.category(r) === f.category)
        && (!f.paidBy || names.paidBy(r) === f.paidBy)
        && (!f.recordedBy || names.person(r) === f.recordedBy)
        && (!q || [r.description, r.reference, names.category(r), names.paidBy(r), names.person(r), r.amount]
            .some(v => String(v ?? '').toLowerCase().includes(q))));
};

/** Added in cents, so a year of 0.10s does not come to 36.499999. */
export const sumOf = (rows: { amount: number }[]): number =>
    rows.reduce((cents, r) => cents + Math.round((Number(r.amount) || 0) * 100), 0) / 100;

export interface ExpenseGroup { key: string; total: number; count: number; share: number; rows: ExpenseRow[] }

/** Rows gathered under a name, biggest total first. `share` is of the whole, 0–1. */
export const groupExpenses = (rows: ExpenseRow[], by: (row: ExpenseRow) => string): ExpenseGroup[] => {
    const groups = new Map<string, ExpenseRow[]>();
    for (const row of rows) {
        const key = by(row);
        const list = groups.get(key);
        if (list) list.push(row); else groups.set(key, [row]);
    }
    const whole = sumOf(rows);
    return [...groups].map(([key, list]) => {
        const total = sumOf(list);
        return { key, total, count: list.length, share: whole ? total / whole : 0, rows: list };
    }).sort((a, b) => b.total - a.total || a.key.localeCompare(b.key));
};

/** Newest day first. */
export const byDay = (rows: ExpenseRow[]) =>
    groupExpenses(rows, r => dayKey(r.date)).sort((a, b) => b.key.localeCompare(a.key));
/** Oldest month first. */
export const byMonth = (rows: ExpenseRow[]) =>
    groupExpenses(rows, r => r.date.slice(0, 7)).sort((a, b) => a.key.localeCompare(b.key));

/* ---------------------------------------------------------------- repeating */

export type Frequency = RecurringExpense['frequency'];
export const FREQUENCIES: { id: Frequency; label: string; name: string; perMonth: number }[] = [
    { id: 'daily', label: 'Every day', name: 'Daily', perMonth: 365 / 12 },
    { id: 'weekly', label: 'Every week', name: 'Weekly', perMonth: 52 / 12 },
    { id: 'monthly', label: 'Every month', name: 'Monthly', perMonth: 1 },
    { id: 'quarterly', label: 'Every 3 months', name: 'Quarterly', perMonth: 1 / 3 },
    { id: 'yearly', label: 'Every year', name: 'Yearly', perMonth: 1 / 12 },
];
export const frequencyLabel = (id: string) => FREQUENCIES.find(f => f.id === id)?.label ?? id;
export const frequencyName = (id: string) => FREQUENCIES.find(f => f.id === id)?.name ?? id;

/** What the active ones come to in an average month, whatever each repeats on. */
export const monthlyCost = (list: Pick<RecurringExpense, 'amount' | 'frequency' | 'status'>[]): number =>
    Math.round(list.filter(e => e.status === 'active').reduce((n, e) =>
        n + (Number(e.amount) || 0) * (FREQUENCIES.find(f => f.id === e.frequency)?.perMonth ?? 1), 0) * 100) / 100;
