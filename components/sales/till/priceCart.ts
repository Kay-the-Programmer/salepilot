import type { CartItem, Product, SellPack } from '@/types';
import { cleanPacks, priceLine } from '@/utils/wholesalePricing';

/**
 * The cart at the prices this customer gets for these quantities.
 *
 * Only lines rung up here are priced again. A line off an open bill or a table
 * order has no `listPrice`: its price was agreed when it was ordered.
 */
export const priceCart = (cart: CartItem[], products: Product[], enabled: boolean, buyer: boolean): CartItem[] => {
    let changed = false;
    const next = cart.map(line => {
        if (typeof line.listPrice !== 'number') return line;
        const product = enabled ? products.find(p => p.id === line.productId) : undefined;
        const p = priceLine(line.listPrice, product ?? {}, line.quantity, buyer);
        if (line.price === p.unitPrice && (line.soldAs ?? null) === p.soldAs && (line.priceReason ?? null) === p.reason) return line;
        changed = true;
        return { ...line, price: p.unitPrice, soldAs: p.soldAs, priceReason: p.reason };
    });
    return changed ? next : cart;
};

/** The product and pack a scanned or typed code belongs to, if it is on a pack. */
export const packForCode = (products: Product[], code: string): { product: Product; pack: SellPack } | null => {
    const wanted = code.trim().toLowerCase();
    if (!wanted) return null;
    for (const product of products) {
        if (product.status !== 'active' || !product.sellPacks?.length) continue;
        const pack = cleanPacks(product.sellPacks).find(k => k.barcode?.toLowerCase() === wanted);
        if (pack) return { product, pack };
    }
    return null;
};
