/**
 * Shared date formatting helpers.
 *
 * Centralises the date-formatting logic that was previously re-implemented as
 * local `formatDate` functions across many pages/components. Each helper is
 * null/invalid-safe and returns a caller-chosen fallback so it can drop into
 * existing call sites unchanged.
 */

const toDate = (input?: string | number | Date | null): Date | null => {
    if (input === null || input === undefined || input === '') return null;
    const d = input instanceof Date ? input : new Date(input);
    return isNaN(d.getTime()) ? null : d;
};

/**
 * A calendar day as `YYYY-MM-DD`, in the viewer's own timezone.
 *
 * The tempting one-liner — `new Date().toISOString().slice(0, 10)` — is wrong,
 * and wrong in a way that only shows up early in the morning. `toISOString`
 * reports UTC, so anywhere ahead of it (Zambia is UTC+2) that expression
 * returns *yesterday* until 2am: a form defaulting to "today" opens on the
 * wrong day and the expense is filed against it.
 *
 * It is worse for a constructed date. `new Date(y, m, 1)` is local midnight on
 * the 1st, which in UTC is the 30th or 31st at 22:00 — so a "this month" range
 * built that way starts in the previous month.
 *
 * Reading the local components avoids both. Use this anywhere a date feeds an
 * `<input type="date">` or a date-only query parameter.
 */
export const toDateInputValue = (input?: string | number | Date | null): string => {
    const d = toDate(input) ?? new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Short date, e.g. "Jun 23, 2026". */
export const formatDate = (input?: string | number | Date | null, fallback = '—'): string => {
    const d = toDate(input);
    return d ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : fallback;
};

/** A `YYYY-MM-DD` calendar day as "19 Dec 2026". Read at noon, so no timezone can move it. */
export const niceDate = (day: string): string =>
    new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Long date, e.g. "June 23, 2026". */
export const formatLongDate = (input?: string | number | Date | null, fallback = '—'): string => {
    const d = toDate(input);
    return d ? d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : fallback;
};

/** Date + time, e.g. "Jun 23, 2026, 2:30 PM". */
export const formatDateTime = (input?: string | number | Date | null, fallback = '—'): string => {
    const d = toDate(input);
    return d ? d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : fallback;
};

/**
 * Relative time for recent activity ("5m ago" / "3h ago" / "2d ago"), falling
 * back to a short date older than a week (year omitted when it's the current year).
 */
export const formatRelativeDate = (input?: string | number | Date | null, fallback = '—'): string => {
    const date = toDate(input);
    if (!date) return fallback;

    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    });
};

/**
 * Document date — day, month name, year, e.g. "23 June 2026".
 *
 * Used on quotations, invoices, proformas, delivery notes, statements and the
 * PDFs built from them. Deliberately not locale-dependent: a document can be
 * printed in one place and read in another, and "06/23/2026" vs "23/06/2026"
 * is the kind of ambiguity that gets an invoice paid on the wrong day. Spelling
 * the month out removes it.
 */
export const formatDocumentDate = (input?: string | number | Date | null, fallback = '—'): string => {
    const d = toDate(input);
    return d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : fallback;
};

/**
 * Elapsed time in words — "just now", "5 mins ago", "3 hours ago", "2 days
 * ago", "4 months ago", "2 years ago".
 *
 * There were four of these: this file's `formatRelativeDate` (the short
 * "5m ago" form, used in dense lists), `crmModel.timeAgo`, and byte-identical
 * copies pasted into the Audit and Notifications pages. The two pages stopped
 * counting after a week and printed a bare `toLocaleDateString()` instead,
 * so one list said "3 months ago" and the next said "21/08/2026" for the same
 * age of entry.
 *
 * A time in the future — a clock a little ahead, a stamp written optimistically
 * — reads as "just now" rather than a negative count.
 *
 * `formatRelativeDate` stays: it is the compact form, and a table column is
 * not the place for "4 months ago". This is the spelled-out one.
 */
export const formatTimeAgo = (input?: string | number | Date | null, fallback = ''): string => {
    const date = toDate(input);
    if (!date) return fallback;

    const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;

    const diff = Date.now() - date.getTime();
    if (diff < 60_000) return 'just now';

    const mins = Math.floor(diff / 60_000);
    if (mins < 60) return plural(mins, 'min');

    const hours = Math.floor(mins / 60);
    if (hours < 24) return plural(hours, 'hour');

    const days = Math.floor(hours / 24);
    if (days < 30) return plural(days, 'day');

    const months = Math.floor(days / 30);
    if (months < 12) return plural(months, 'month');

    return plural(Math.floor(months / 12), 'year');
};

/**
 * Whole days from now until a date — negative once it has passed, null when
 * there is no date or it cannot be read.
 *
 * Rounded up, so a subscription expiring in six hours reads "1 day left"
 * rather than "0": the shop still has today.
 */
export const daysUntil = (input?: string | number | Date | null): number | null => {
    const date = toDate(input);
    if (!date) return null;
    return Math.ceil((date.getTime() - Date.now()) / 86_400_000);
};
