import { Product, StoreSettings } from '../../types';
import { thresholdFor } from '../purchase-orders/poModel';
import { kindOf } from '../../utils/itemKind';

/**
 * Single source of truth for a product's stock health.
 *
 * Shared by every inventory list renderer — the desktop list/grid
 * (`ProductList`) and the mobile shell (`InventoryMobileShell`) — so the
 * "out / low / in stock" thresholds and labels never drift between them.
 */

export type StockKey = 'unpriced' | 'out' | 'low' | 'ok' | 'made';

export interface StockStatus {
    key: StockKey;
    label: 'Needs price' | 'Out of stock' | 'Low stock' | 'In stock' | 'Made to order' | 'Sold out';
}

/**
 * A list filter: a stock state, or "only ingredients" (a kind, which still
 * has its own low/out states underneath).
 */
export type InventoryFilter = 'all' | Exclude<StockKey, 'ok'> | 'ingredient';

export const matchesInventoryFilter = (
    product: Product, filter: InventoryFilter, storeSettings: StoreSettings | null | undefined,
): boolean => {
    if (filter === 'all') return true;
    if (filter === 'ingredient') return kindOf(product) === 'ingredient';
    return stockStatus(product, storeSettings).key === filter;
};

/** Coerce a possibly-string stock/number field to a finite number. */
export const asNumber = (val: unknown): number => {
    const n = typeof val === 'number' ? val : parseFloat(val as string);
    return Number.isFinite(n) ? n : 0;
};

/** A product recorded for later: no selling price, so it can't reach the till. */
export const isUnpriced = (product: Product): boolean => !(asNumber(product.price) > 0);

/** Derive a product's stock status from its stock vs. its reorder point. */
export const stockStatus = (
    product: Product,
    storeSettings: StoreSettings | null | undefined,
): StockStatus => {
    const stock = asNumber(product.stock);
    // THE reorder rule (purchase-orders/poModel ↔ s-back services/reorder):
    // the product's own point if set above 0, else the shop's threshold, else 5.
    // This used `reorderPoint ?? lowStockThreshold ?? 0`, so a product with no
    // point in a shop with no threshold was never "low", and the list
    // disagreed with the Running-low figure above it.
    const reorder = thresholdFor(product, storeSettings);
    // Ranked above the stock states on purpose: an unpriced product is kept off
    // the POS whatever its stock level, so that is the fact worth surfacing.
    if (isUnpriced(product) && kindOf(product) !== 'ingredient') return { key: 'unpriced', label: 'Needs price' };
    // A made-to-order item has no shelf to count: say what it is, rather than
    // a reassuring "In stock" with a count of zero beside it. Its only
    // "run out" is the kitchen's sold-out switch.
    const kind = kindOf(product);
    if (kind === 'made_to_order' || kind === 'room') {
        return product.soldOut ? { key: 'out', label: 'Sold out' } : { key: 'made', label: 'Made to order' };
    }
    if (stock <= 0) return { key: 'out', label: 'Out of stock' };
    if (stock <= reorder) return { key: 'low', label: 'Low stock' };
    return { key: 'ok', label: 'In stock' };
};
