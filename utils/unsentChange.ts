import { formatCurrency } from './currency';
import type { SyncQueueItem } from '../services/dbService';
import type { StoreSettings } from '../types';

/** What a queued request is, in shop words. Same names and order as the Windows till's list. */
const KINDS: [RegExp, string][] = [
    [/notification|push/, 'Alert'],
    [/feedback/, 'Feedback'],
    [/return/, 'Return'],
    [/payment/, 'Payment'],
    [/stock-take/, 'Stock take'],
    [/sales-documents/, 'Quote or invoice'],
    [/purchase-orders/, 'Purchase order'],
    [/transfer/, 'Stock transfer'],
    [/stock|inventory/, 'Stock change'],
    [/sales/, 'Sale'],
    [/expense/, 'Expense'],
    [/customer/, 'Customer'],
    [/supplier/, 'Supplier'],
    [/categor/, 'Category'],
    [/product/, 'Product'],
    [/setting/, 'Settings'],
    [/user/, 'Staff member'],
];
/** Things a person keeps a list of, so adding, changing and deleting read differently. */
const RECORDS = new Set(['Customer', 'Supplier', 'Category', 'Product', 'Staff member']);

/** The queued body as an object, whether it was sent as JSON or as a form. */
const bodyOf = (item: SyncQueueItem): Record<string, any> => {
    const body = item.options?.body;
    if (body?._form && Array.isArray(body.entries)) {
        return Object.fromEntries(body.entries.filter((e: any) => e.t !== 'blob').map((e: any) => [e.k, e.v]));
    }
    try {
        const parsed = typeof body === 'string' ? JSON.parse(body) : body;
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch { return {}; }
};

export interface UnsentChange {
    /** "Sale", "New product", "Customer deleted". */
    title: string;
    /** Enough to recognise it by: the amount, the name, how many items. May be empty. */
    detail: string;
}

/**
 * One queued change, described so the person who made it knows which one it is.
 * Anything unrecognised is shown as the request itself: support can still read it.
 */
export const describeUnsentChange = (
    item: Pick<SyncQueueItem, 'endpoint' | 'options'>,
    settings?: StoreSettings | null,
    /** Names the product a stock or product change is about; the request only has its id. */
    productName: (id: string) => string | undefined = () => undefined,
): UnsentChange => {
    const method = String(item.options?.method || 'POST').toUpperCase();
    const path = item.endpoint.split('?')[0].toLowerCase();
    const body = bodyOf(item as SyncQueueItem);
    const kind = KINDS.find(([match]) => match.test(path))?.[1];

    let title = kind ?? `${method} ${path}`;
    if (kind && RECORDS.has(kind)) {
        title = method === 'POST' && !/\/[^/]+\/./.test(path) ? `New ${kind.toLowerCase()}`
            : `${kind} ${method === 'DELETE' ? 'deleted' : 'changed'}`;
    }

    const money = body.total ?? body.refundAmount ?? body.amount;
    const items = Array.isArray(body.cart) ? body.cart.reduce((n: number, l: any) => n + (Number(l?.quantity) || 0), 0) : 0;
    const id = item.endpoint.match(/\/products\/([^/?]+)/)?.[1];
    const detail = [
        money != null && Number.isFinite(Number(money)) && formatCurrency(money, settings),
        items > 0 && `${Number(items.toFixed(3))} item${items === 1 ? '' : 's'}`,
        body.name || (id && productName(decodeURIComponent(id))) || body.customerName || body.description,
        body.newQuantity != null && `now ${body.newQuantity}`,
    ].filter(Boolean).join(' · ');

    return { title, detail };
};
