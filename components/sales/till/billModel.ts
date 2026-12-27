import type { CartItem, OpenTab } from '@/types';

/** The bill a cart came off, with what was on it when it reached this till. */
export interface ActiveBill {
    id: string;
    label: string;
    lines?: Record<string, number>;
}

/** Which line of the cart this is. A product rung up here has one line; off a bill it has one per price. */
export const lineIdOf = (item: Pick<CartItem, 'productId' | 'price' | 'listPrice'>): string =>
    typeof item.listPrice === 'number' ? item.productId : `${item.productId}@${item.price}`;

const tally = <T extends { quantity: number }>(items: T[], keyOf: (item: T) => string) => {
    const out: Record<string, number> = {};
    for (const item of items) {
        const key = keyOf(item);
        out[key] = (out[key] || 0) + Number(item.quantity);
    }
    return out;
};

/** How many of each thing, at each price, are on a bill. */
export const billLines = (tab: Pick<OpenTab, 'items'>): Record<string, number> =>
    tally(tab.items || [], i => `${i.productId || ''}@${Number(i.price)}`);

export const activeBillOf = (tab: OpenTab): ActiveBill => ({ id: tab.id, label: tab.label, lines: billLines(tab) });

export const sameLines = (a: Record<string, number>, b: Record<string, number>): boolean =>
    [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => Math.abs((a[k] || 0) - (b[k] || 0)) < 1e-6);

/**
 * What a cart holds that is not on its bill yet, or null when something that is
 * on the bill has been taken out of the cart.
 */
export const newForBill = (bill: ActiveBill, cart: CartItem[]): { productId: string; quantity: number }[] | null => {
    const had: Record<string, number> = {};
    for (const [key, quantity] of Object.entries(bill.lines || {})) {
        const productId = key.slice(0, key.lastIndexOf('@'));
        had[productId] = (had[productId] || 0) + quantity;
    }
    const has = tally(cart, i => i.productId);
    if (Object.entries(had).some(([id, q]) => (has[id] || 0) < q - 1e-6)) return null;
    return Object.entries(has)
        .map(([productId, q]) => ({ productId, quantity: Math.round((q - (had[productId] || 0)) * 1000) / 1000 }))
        .filter(l => l.quantity > 0);
};
