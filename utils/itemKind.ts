/**
 * What an item IS, and what follows from it — the client's copy of the rules
 * in s-back/src/services/itemKind.ts. The server enforces them; this copy is
 * what lets each screen show only what applies and say why.
 *
 *   stock          counted goods sold as they are (a beer, a bar of soap).
 *   made_to_order  made when ordered (a dish, a cocktail, a haircut). Never
 *                  counted, never bought; its cost is an optional plate-cost
 *                  ESTIMATE for margins, never posted to the books.
 *   ingredient     kitchen stock (flour, chicken, oil). Counted and bought,
 *                  never sold; what a count finds missing was cooked, and
 *                  goes to Kitchen Cost.
 *   room           a room night. The Rooms app's; sold only via a booking.
 *
 * "On the menu" is not a kind: a bottled beer on the bar menu is stock.
 */
import type { Product } from '../types';

export type ItemKind = 'stock' | 'made_to_order' | 'ingredient' | 'room';

type KindLike = Pick<Product, 'trackStock' | 'isRoomNight'> & { itemKind?: ItemKind | string | null };

/** The kind of a product, falling back to the older flags for a cached row. */
export const kindOf = (p: KindLike | null | undefined): ItemKind => {
    const k = p?.itemKind;
    if (k === 'stock' || k === 'made_to_order' || k === 'ingredient' || k === 'room') return k;
    if (p?.isRoomNight) return 'room';
    return p?.trackStock === false ? 'made_to_order' : 'stock';
};

/** Holds a stock count (stock items and ingredients). */
export const isCounted = (p: KindLike) => { const k = kindOf(p); return k === 'stock' || k === 'ingredient'; };
/** May be rung up at the till on its own (not ingredients, not room nights). */
export const sellsAtTill = (p: KindLike) => { const k = kindOf(p); return k === 'stock' || k === 'made_to_order'; };
/** May appear on a purchase order. */
export const isPurchasable = (p: KindLike) => isCounted(p);
/** Created and edited in Inventory / Menu (rooms belong to the Rooms app). */
export const isCatalogEditable = (p: KindLike) => kindOf(p) !== 'room';

export const KIND_LABEL: Record<ItemKind, string> = {
    stock: 'Stock item',
    made_to_order: 'Made to order',
    ingredient: 'Ingredient',
    room: 'Room',
};

/** One line under each choice in the product form. */
export const KIND_HINT: Record<ItemKind, string> = {
    stock: 'Counted and sold as it is — drinks, packaged goods. Bought on purchase orders.',
    made_to_order: 'Made when ordered — a dish, a cocktail, a service. Nothing to count; mark it sold out when it runs out.',
    ingredient: 'Kitchen stock — counted and bought, never sold. What a stock count finds used goes to Kitchen Cost.',
    room: 'A night in a room. Managed in the Rooms app.',
};

/** The kinds an owner can pick in the product form. */
export const PICKABLE_KINDS: ItemKind[] = ['stock', 'made_to_order', 'ingredient'];
